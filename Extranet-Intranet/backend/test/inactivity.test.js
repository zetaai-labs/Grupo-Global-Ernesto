import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { config } from '../src/config/env.js'
import { query } from '../src/config/database.js'
import { checkInactiveAccounts } from '../src/services/inactivity.service.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })
const DAY = 24 * 60 * 60 * 1000

describe('Inactive accounts', () => {
  const stamp = Date.now()
  const memberEmail = `idle-member-${stamp}@example.test`
  const staffEmail = `idle-staff-${stamp}@example.test`
  let memberId
  let staffId
  let admin
  const original = { ...config.inactivity }

  // A person whose last activity was `days` ago (plus 5 minutes, so the day is clearly reached: the
  // database clock sets the time and the check reads Node's clock, which can be a fraction of a
  // millisecond behind on fast CI machines).
  const idleFor = (id, days) => query('UPDATE users SET last_active_at = now() - make_interval(days => $2, mins => 5) WHERE id = $1', [id, days])
  const state = async (id) => (await query('SELECT status, suspended_reason, inactivity_notice FROM users WHERE id = $1', [id])).rows[0]

  before(async () => {
    config.inactivity = { suspendDays: 10, reminderDays: [3, 7] }
    admin = await loginAs('admin@gmail.com')
    const copy = (email, from) => query(
      `INSERT INTO users (name, email, password_hash, role_id, region_id, status, org_id)
       SELECT $1, $2, password_hash, role_id, region_id, 'active', org_id FROM users WHERE email = $3 RETURNING id`,
      ['Idle Tester', email, from],
    )
    memberId = (await copy(memberEmail, 'customer@gmail.com')).rows[0].id
    staffId = (await copy(staffEmail, 'employee@gmail.com')).rows[0].id
  })
  after(async () => {
    config.inactivity = original
    await query("UPDATE users SET status = 'deleted' WHERE id = ANY($1::int[])", [[memberId, staffId]])
  })

  it('does nothing while it is switched off', async () => {
    config.inactivity = { suspendDays: 0, reminderDays: [3, 7] }
    await idleFor(memberId, 30)
    assert.deepEqual(await checkInactiveAccounts(), { reminded: 0, suspended: 0 })
    assert.equal((await state(memberId)).status, 'active')
    config.inactivity = { suspendDays: 10, reminderDays: [3, 7] }
  })

  it('reminds an outside member on day 3 and day 7, once each', async () => {
    await idleFor(memberId, 3)
    await checkInactiveAccounts()
    assert.equal((await state(memberId)).inactivity_notice, 1)
    await checkInactiveAccounts()
    assert.equal((await state(memberId)).inactivity_notice, 1, 'the same reminder is not sent twice')
    const notes = await query("SELECT title FROM notifications WHERE user_id = $1 AND title LIKE 'Your account will be suspended%'", [memberId])
    assert.equal(notes.rowCount, 1)

    await idleFor(memberId, 7)
    await checkInactiveAccounts()
    assert.equal((await state(memberId)).inactivity_notice, 2)
  })

  it('suspends the member on day 10, never deletes, and leaves staff alone', async () => {
    await idleFor(memberId, 10)
    await idleFor(staffId, 40)
    const result = await checkInactiveAccounts()
    assert.ok(result.suspended >= 1)
    assert.deepEqual(await state(memberId), { status: 'suspended', suspended_reason: 'INACTIVITY', inactivity_notice: 2 })
    assert.equal((await state(staffId)).status, 'active', 'staff are never suspended for inactivity')

    const login = await request(app).post('/api/auth/login').send({ email: memberEmail, password: config.seedUserPassword })
    assert.notEqual(login.status, 200, 'a suspended account cannot sign in')
    const logged = await query("SELECT 1 FROM audit_logs WHERE action = 'USER_AUTO_SUSPENDED' AND entity_id = $1", [String(memberId)])
    assert.equal(logged.rowCount, 1)

    const list = await request(app).get('/api/users').set(auth(admin))
    const row = list.body.data.find((user) => user.id === memberId)
    assert.equal(row.suspended_reason, 'INACTIVITY')
  })

  it('lets an administrator reactivate the account and starts the count again', async () => {
    const res = await request(app).patch(`/api/users/${memberId}/status`).set(auth(admin)).send({ status: 'active' })
    assert.equal(res.status, 200, res.body.message)
    assert.deepEqual(await state(memberId), { status: 'active', suspended_reason: null, inactivity_notice: 0 })
    await checkInactiveAccounts()
    assert.equal((await state(memberId)).status, 'active', 'not suspended again straight away')
  })

  it('counts using the platform as activity', async () => {
    await idleFor(memberId, 8)
    const session = await loginAs(memberEmail)
    await request(app).get('/api/auth/me').set(auth(session))
    const row = (await query('SELECT last_active_at, inactivity_notice FROM users WHERE id = $1', [memberId])).rows[0]
    assert.ok(Date.now() - new Date(row.last_active_at).getTime() < DAY, 'the clock restarted')
    assert.equal(row.inactivity_notice, 0)
  })
})
