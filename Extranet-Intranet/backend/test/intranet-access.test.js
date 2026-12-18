import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

describe('Intranet access requests', () => {
  const stamp = Date.now()
  const memberEmail = `intranet-ask-${stamp}@example.test`
  const otherEmail = `intranet-ask-2-${stamp}@example.test`
  let memberId
  let otherId
  let member
  let other
  let admin
  let hr
  let employee

  before(async () => {
    // Copies of the seeded partner, so the shared seed accounts keep their roles.
    const copy = (email) => query(
      `INSERT INTO users (name, email, password_hash, role_id, region_id, status, org_id)
       SELECT $1, $2, password_hash, role_id, region_id, 'active', org_id FROM users WHERE email = 'partner@gmail.com' RETURNING id`,
      ['Access Tester', email],
    )
    memberId = (await copy(memberEmail)).rows[0].id
    otherId = (await copy(otherEmail)).rows[0].id
    ;[member, other, admin, hr, employee] = await Promise.all([
      loginAs(memberEmail), loginAs(otherEmail), loginAs('admin@gmail.com'), loginAs('hr@gmail.com'), loginAs('employee@gmail.com'),
    ])
  })
  after(async () => {
    await query('DELETE FROM intranet_access_requests WHERE user_id = ANY($1::int[])', [[memberId, otherId]])
    await query("UPDATE users SET status = 'deleted' WHERE id = ANY($1::int[])", [[memberId, otherId]])
  })

  it('a member cannot open the Intranet before approval', async () => {
    const folders = await request(app).get('/api/folders').set(auth(member))
    assert.equal(folders.status, 403)
  })

  it('a member asks once; asking again returns the same request', async () => {
    const first = await request(app).post('/api/intranet-access').set(auth(member)).send({ reason: 'I work in the Madrid office' })
    assert.equal(first.status, 201)
    assert.equal(first.body.data.status, 'PENDING')
    const again = await request(app).post('/api/intranet-access').set(auth(member)).send({})
    assert.equal(again.status, 200)
    assert.equal(again.body.data.id, first.body.data.id)
    const mine = await request(app).get('/api/intranet-access/mine').set(auth(member))
    assert.equal(mine.body.data.reason, 'I work in the Madrid office')

    const note = await query("SELECT link FROM notifications WHERE title = 'Access Tester asks for Intranet access' AND user_id = (SELECT id FROM users WHERE email = 'admin@gmail.com')")
    assert.ok(note.rowCount >= 1, 'the administrator is notified')
    assert.equal(note.rows[0].link, '/intranet/user-management')
  })

  it('staff cannot ask, and members cannot see or decide requests', async () => {
    const staff = await request(app).post('/api/intranet-access').set(auth(employee)).send({})
    assert.equal(staff.status, 409)
    assert.equal((await request(app).get('/api/intranet-access').set(auth(member))).status, 403)
    assert.equal((await request(app).get('/api/intranet-access').set(auth(employee))).status, 403)
  })

  it('HR may only give employee or manager', async () => {
    const list = await request(app).get('/api/intranet-access').set(auth(hr))
    assert.equal(list.status, 200)
    assert.deepEqual(list.body.roles, ['employee', 'manager'])
    const pending = list.body.data.find((row) => row.user_id === memberId)
    const denied = await request(app).post(`/api/intranet-access/${pending.id}/approve`).set(auth(hr)).send({ role: 'finance' })
    assert.equal(denied.status, 400)
    const admin_ = await request(app).post(`/api/intranet-access/${pending.id}/approve`).set(auth(hr)).send({ role: 'admin' })
    assert.equal(admin_.status, 400)
  })

  it('the administrator approves: the role changes and the Intranet opens at once', async () => {
    const list = await request(app).get('/api/intranet-access').set(auth(admin))
    const pending = list.body.data.find((row) => row.user_id === memberId)
    const approved = await request(app).post(`/api/intranet-access/${pending.id}/approve`).set(auth(admin)).send({ role: 'employee' })
    assert.equal(approved.status, 200)

    const me = await request(app).get('/api/auth/me').set(auth(member))
    assert.equal(me.body.data.role, 'employee')
    const folders = await request(app).get('/api/folders').set(auth(member))
    assert.equal(folders.status, 200, 'the same session now opens the Intranet')

    const twice = await request(app).post(`/api/intranet-access/${pending.id}/approve`).set(auth(admin)).send({ role: 'employee' })
    assert.equal(twice.status, 404, 'a decided request cannot be decided again')
    const told = await query("SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'Intranet access approved'", [memberId])
    assert.equal(told.rowCount, 1)
    const logged = await query("SELECT 1 FROM audit_logs WHERE action = 'INTRANET_ACCESS_APPROVED' AND entity_id = $1", [String(memberId)])
    assert.equal(logged.rowCount, 1)
  })

  it('a declined member keeps the Extranet role and is told', async () => {
    const asked = await request(app).post('/api/intranet-access').set(auth(other)).send({})
    const declined = await request(app).post(`/api/intranet-access/${asked.body.data.id}/reject`).set(auth(admin)).send({})
    assert.equal(declined.status, 200)
    const role = await query('SELECT r.name FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1', [otherId])
    assert.equal(role.rows[0].name, 'partner')
    const mine = await request(app).get('/api/intranet-access/mine').set(auth(other))
    assert.equal(mine.body.data.status, 'REJECTED')
    const told = await query("SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'Intranet access declined'", [otherId])
    assert.equal(told.rowCount, 1)
  })
})
