import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'

// Grupo Global Gatsbie: entry only through the platform, approved by the Super Admin, every entry recorded.
const EMAIL = 'gasbit-member@example.test'
const PASSWORD = 'Gatsbie-Member-2026'
const auth = (session) => ({ Authorization: `Bearer ${session.token}` })
let member
let admin
let memberId

describe('Grupo Global Gatsbie access', () => {
  before(async () => {
    memberId = (await query(
      `INSERT INTO users (name, email, password_hash, role_id, status)
       SELECT 'Gatsbie Member', $1, $2, id, 'active' FROM roles WHERE name = 'partner'
       ON CONFLICT (email) DO UPDATE SET status = 'active', password_hash = EXCLUDED.password_hash RETURNING id`,
      [EMAIL, await bcrypt.hash(PASSWORD, 4)],
    )).rows[0].id
    await query('DELETE FROM gasbit_access WHERE user_id = $1', [memberId])
    member = (await request(app).post('/api/auth/login').send({ email: EMAIL, password: PASSWORD })).body.data
    admin = await loginAs('admin@gmail.com')
  })

  after(async () => {
    await query('DELETE FROM gasbit_visits WHERE user_id = $1', [memberId])
    await query('DELETE FROM users WHERE id = $1', [memberId])
    await query("DELETE FROM notifications WHERE title LIKE 'Gatsbie access request: Gatsbie Member%'")
  })

  it('keeps a member out until the Super Admin approves, and records every entry', async () => {
    assert.equal((await request(app).get('/api/gasbit/me').set(auth(member))).body.data.status, 'NONE')
    const refused = await request(app).post('/api/gasbit/open').set(auth(member))
    assert.equal(refused.status, 403)
    assert.equal(refused.body.data, undefined, 'no link without approval')

    assert.equal((await request(app).post('/api/gasbit/request').set(auth(member)).send({ reason: '' })).status, 400)
    assert.equal((await request(app).post('/api/gasbit/request').set(auth(member)).send({ reason: 'Looking for fintech investors in LATAM' })).status, 201)
    assert.equal((await request(app).post('/api/gasbit/request').set(auth(member)).send({ reason: 'Again please' })).status, 409)
    assert.equal((await request(app).get('/api/gasbit/me').set(auth(member))).body.data.status, 'PENDING')

    const alerts = await request(app).get('/api/notifications').set(auth(admin))
    assert.ok(alerts.body.data.some((n) => n.title === 'Gatsbie access request: Gatsbie Member'))

    // Only the Super Admin decides.
    assert.equal((await request(app).get('/api/gasbit/admin').set(auth(member))).status, 403)
    assert.equal((await request(app).patch(`/api/gasbit/admin/${memberId}`).set(auth(member)).send({ status: 'APPROVED' })).status, 403)
    assert.equal((await request(app).patch(`/api/gasbit/admin/${memberId}`).set(auth(admin)).send({ status: 'DENIED' })).status, 400, 'a refusal needs a reason')

    assert.equal((await request(app).patch(`/api/gasbit/admin/${memberId}`).set(auth(admin)).send({ status: 'APPROVED' })).status, 200)
    const opened = await request(app).post('/api/gasbit/open').set(auth(member))
    assert.equal(opened.status, 200)
    assert.equal(opened.body.data.url, 'https://gatsbie.net/auth?ref=pe370dfe5')
    await request(app).post('/api/gasbit/open').set(auth(member))

    const list = (await request(app).get('/api/gasbit/admin').set(auth(admin))).body.data
    const row = list.people.find((p) => p.email === EMAIL)
    assert.equal(row.status, 'APPROVED')
    assert.equal(row.visits, 2)
    assert.ok(list.visits.some((v) => v.email === EMAIL))

    const mine = (await request(app).get('/api/notifications').set(auth(member))).body.data
    assert.ok(mine.some((n) => n.title === 'Your Gatsbie access is approved' && n.link === '/extranet/gatsbie'))

    // Taking access away closes the door again.
    assert.equal((await request(app).patch(`/api/gasbit/admin/${memberId}`).set(auth(admin)).send({ status: 'REVOKED', note: 'Left the network' })).status, 200)
    assert.equal((await request(app).post('/api/gasbit/open').set(auth(member))).status, 403)
    const audit = await query("SELECT action FROM audit_logs WHERE user_id = $1 AND action LIKE 'GASBIT_%'", [memberId])
    for (const action of ['GASBIT_ACCESS_REQUESTED', 'GASBIT_ENTERED', 'GASBIT_ENTRY_REFUSED']) assert.ok(audit.rows.some((r) => r.action === action), action)
  })

  it('lets the Super Admin enter directly', async () => {
    assert.equal((await request(app).get('/api/gasbit/me').set(auth(admin))).body.data.status, 'APPROVED')
    assert.equal((await request(app).post('/api/gasbit/open').set(auth(admin))).status, 200)
  })
})
