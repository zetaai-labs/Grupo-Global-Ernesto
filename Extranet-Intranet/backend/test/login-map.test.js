import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import { isPublicIp, recordLogin } from '../src/services/loginEvents.service.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

// Answers like ipinfo.io would, for two made-up addresses.
const PLACES = {
  '203.0.113.10': { ip: '203.0.113.10', city: 'Madrid', region: 'Madrid', country: 'ES', loc: '40.4168,-3.7038', org: 'AS3352 Telefonica', privacy: { vpn: false, proxy: false, tor: false, hosting: false } },
  '198.51.100.20': { ip: '198.51.100.20', city: 'Amsterdam', region: 'North Holland', country: 'NL', loc: '52.3740,4.8897', org: 'AS9009 M247', privacy: { vpn: true, proxy: false, tor: false, hosting: true } },
}

describe('Login map', () => {
  const realFetch = globalThis.fetch
  const realToken = process.env.IPINFO_TOKEN
  const stamp = Date.now()
  const email = `map-${stamp}@example.test`
  let userId
  let admin

  before(async () => {
    admin = await loginAs('admin@gmail.com')
    userId = (await query(
      `INSERT INTO users (name, email, password_hash, role_id, region_id, status, org_id)
       SELECT 'Map Tester', $1, password_hash, role_id, region_id, 'active', org_id FROM users WHERE email = 'customer@gmail.com' RETURNING id`,
      [email],
    )).rows[0].id
  })
  after(async () => {
    globalThis.fetch = realFetch
    if (realToken === undefined) delete process.env.IPINFO_TOKEN
    else process.env.IPINFO_TOKEN = realToken
    await query("UPDATE users SET status = 'deleted' WHERE id = $1", [userId])
  })

  it('tells public addresses from private ones', () => {
    assert.equal(isPublicIp('8.8.8.8'), true)
    assert.equal(isPublicIp('::ffff:127.0.0.1'), false)
    assert.equal(isPublicIp('10.29.140.218'), false)
    assert.equal(isPublicIp('192.168.1.4'), false)
    assert.equal(isPublicIp('not an ip'), false)
  })

  it('records every sign-in, without slowing it down when no lookup service is set', async () => {
    delete process.env.IPINFO_TOKEN
    const res = await request(app).post('/api/auth/login').send({ email, password: process.env.SEED_USER_PASSWORD || 'Demo@12345' })
    assert.equal(res.status, 200)
    const { rows } = await query('SELECT method, ip, country_code FROM login_events WHERE user_id = $1', [userId])
    assert.equal(rows.length, 1)
    assert.equal(rows[0].method, 'password')
    assert.ok(rows[0].ip, 'the IP address is kept')
    assert.equal(rows[0].country_code, null, 'no location without a lookup service')

    // The Super Administrator is told who signed in, with their role and place.
    let notice = { rowCount: 0 }
    for (let i = 0; i < 20 && !notice.rowCount; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100))
      notice = await query("SELECT n.body FROM notifications n JOIN users u ON u.id = n.user_id JOIN roles r ON r.id = u.role_id WHERE r.name = 'admin' AND n.title = 'Sign-in' AND n.body = 'Map Tester (Client company) signed in from unknown location.' AND n.created_at >= to_timestamp($1 / 1000.0)", [stamp])
    }
    assert.ok(notice.rowCount >= 1, 'the Super Administrator gets a sign-in notification')
  })

  it('places sign-ins on the map and flags a VPN from a new country', async () => {
    process.env.IPINFO_TOKEN = 'test-token'
    globalThis.fetch = async (url) => {
      const ip = decodeURIComponent(String(url).split('/')[3].split('?')[0])
      assert.match(String(url), /token=test-token/)
      return { ok: true, json: async () => PLACES[ip] }
    }
    const user = { id: userId, name: 'Map Tester' }
    const home = await recordLogin(user, { ip: '203.0.113.10', get: () => null }, 'password')
    assert.deepEqual(await home.done, [], 'the first known country is not unusual')
    const repeats = await query("SELECT 1 FROM notifications WHERE title = 'Sign-in' AND body LIKE 'Map Tester (%' AND created_at >= to_timestamp($1 / 1000.0)", [stamp])
    const perAdmin = (await query("SELECT count(*)::int n FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'admin' AND u.status = 'active'")).rows[0].n
    assert.equal(repeats.rowCount, perAdmin, 'signing in again within 2 hours sends no second notification')

    const away = await recordLogin(user, { ip: '198.51.100.20', get: () => null }, 'authenticator')
    assert.deepEqual(await away.done, ['VPN', 'NEW_COUNTRY'])

    const { rows } = await query('SELECT city, country_code, latitude, is_vpn, flags FROM login_events WHERE user_id = $1 AND ip = $2', [userId, '198.51.100.20'])
    assert.equal(rows[0].city, 'Amsterdam')
    assert.equal(rows[0].country_code, 'NL')
    assert.equal(Number(rows[0].latitude), 52.374)
    assert.equal(rows[0].is_vpn, true)

    const alert = await query("SELECT body FROM notifications WHERE title = 'Unusual sign-in' AND body LIKE 'Map Tester signed in from Amsterdam, NL%'")
    assert.ok(alert.rowCount >= 1, 'the administrators are alerted')
  })

  it('shows the map to administrators only, with an "unusual only" filter', async () => {
    const all = await request(app).get('/api/security/logins?days=7').set(auth(admin))
    assert.equal(all.status, 200)
    assert.equal(all.body.data.lookup, true)
    const mine = all.body.data.logins.filter((login) => login.user_id === userId)
    assert.equal(mine.length, 3)

    const flagged = await request(app).get('/api/security/logins?days=7&flagged=true').set(auth(admin))
    assert.ok(flagged.body.data.logins.every((login) => login.flags.length > 0))
    assert.ok(flagged.body.data.logins.some((login) => login.user_id === userId))

    const staff = await loginAs('employee@gmail.com')
    const refused = await request(app).get('/api/security/logins').set(auth(staff))
    assert.equal(refused.status, 403)
    const badFilter = await request(app).get('/api/security/logins?days=9999').set(auth(admin))
    assert.equal(badFilter.status, 400)
  })

  it('never breaks signing in when the lookup service fails', async () => {
    globalThis.fetch = async () => { throw new Error('network down') }
    const result = await recordLogin({ id: userId, name: 'Map Tester' }, { ip: '203.0.113.10', get: () => null }, 'password')
    assert.ok(Array.isArray(await result.done))
  })
})
