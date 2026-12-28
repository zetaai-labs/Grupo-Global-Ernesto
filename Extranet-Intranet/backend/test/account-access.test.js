import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import { admit, forgetMeeting, readGuestPass } from '../src/services/meetings.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })
const tokenOf = (link) => new URL(link).searchParams.get('token')

// Its own employee account: shared seeded accounts are used by other test files at the same time.
async function newEmployee() {
  const role = await query("SELECT id FROM roles WHERE name = 'employee'")
  const email = `access-${Date.now()}-${Math.random().toString(16).slice(2, 8)}@example.com`
  const { rows } = await query(
    "INSERT INTO users (name, email, password_hash, role_id, status) VALUES ('Access Test', $1, '!pending', $2, 'active') RETURNING id",
    [email, role.rows[0].id],
  )
  return { id: rows[0].id, email }
}

describe('Account access: set-password links always reach the person', () => {
  // The accounts made here are closed afterwards, so they do not fill people lists (assignees, invitees).
  after(async () => {
    await query("UPDATE users SET status = 'suspended' WHERE name = 'Access Test' AND email LIKE 'access-%@example.com'")
  })

  it('gives the administrator the link to pass on when email is not available, and only the newest link works', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = { user: await newEmployee() }

    const first = await request(app).post(`/api/users/${employee.user.id}/setup-link`).set(auth(admin))
    assert.equal(first.status, 200)
    assert.equal(first.body.data.emailed, false, 'no email service in tests')
    assert.match(first.body.data.link, /\/reset-password\?token=[0-9a-f]{48}$/)

    const second = await request(app).post(`/api/users/${employee.user.id}/setup-link`).set(auth(admin))
    const oldTry = await request(app).post('/api/auth/password-reset/confirm')
      .send({ token: tokenOf(first.body.data.link), new_password: 'Another@12345' })
    assert.equal(oldTry.status, 400, 'an earlier link stops working once a new one is sent')

    const used = await request(app).post('/api/auth/password-reset/confirm')
      .send({ token: tokenOf(second.body.data.link), new_password: 'FirstLogin#2026' })
    assert.equal(used.status, 200)
    const login = await request(app).post('/api/auth/login').send({ email: employee.user.email, password: 'FirstLogin#2026' })
    assert.equal(login.status, 200, 'the person can sign in with the password they chose')

    const audit = await query(
      "SELECT 1 FROM audit_logs WHERE action = 'ACCOUNT_LINK_SHOWN_TO_ADMIN' AND entity_id = $1::text AND user_id = $2",
      [employee.user.id, admin.user.id],
    )
    assert.ok(audit.rowCount >= 2, 'every link shown to an administrator is audited')
  })

  it('follows the same limits as suspending an account', async () => {
    const hr = await loginAs('hr@gmail.com')
    const techAdmin = await loginAs('techadmin@gmail.com')
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const fresh = await newEmployee()

    assert.equal((await request(app).post(`/api/users/${fresh.id}/setup-link`).set(auth(hr))).status, 200, 'HR handles employees')
    assert.equal((await request(app).post(`/api/users/${techAdmin.user.id}/setup-link`).set(auth(hr))).status, 403)
    assert.equal((await request(app).post(`/api/users/${admin.user.id}/setup-link`).set(auth(techAdmin))).status, 403)
    assert.equal((await request(app).post(`/api/users/${hr.user.id}/setup-link`).set(auth(hr))).status, 400, 'not for your own account')
    assert.equal((await request(app).post(`/api/users/${admin.user.id}/setup-link`).set(auth(employee))).status, 403)
  })

  it('tells people honestly when password reset by email is not available', async () => {
    const previous = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      for (const email of ['employee@gmail.com', 'nobody-here@example.com']) {
        const response = await request(app).post('/api/auth/password-reset/request').send({ email })
        assert.equal(response.status, 200)
        assert.equal(response.body.email_unavailable, true, 'same answer for every address')
        assert.match(response.body.message, /administrator/)
        assert.equal(response.body.token, undefined)
      }
    } finally {
      process.env.NODE_ENV = previous
    }
  })
})

describe('Meeting links: guests join without an account', () => {
  it('lets a guest ask to join a scheduled meeting and get in once admitted', async () => {
    const manager = await loginAs('manager@gmail.com')
    const created = await request(app)
      .post('/api/content/calendar/events')
      .set(auth(manager))
      .send({ title: `Guest meeting ${Date.now()}`, starts_at: new Date(Date.now() + 3600000).toISOString(), online: true })
    assert.equal(created.status, 201)
    const { id, video_room: room } = created.body.data

    try {
      const info = await request(app).get(`/api/public/meetings/${room}`)
      assert.equal(info.status, 200)
      assert.match(info.body.data.title, /^Guest meeting/)

      assert.equal((await request(app).post(`/api/public/meetings/${room}/guest`).send({ name: 'A' })).status, 400)
      const pass = await request(app).post(`/api/public/meetings/${room}/guest`).send({ name: 'Lucía Pérez' })
      assert.equal(pass.status, 200)
      const guestAuth = { Authorization: `Bearer ${pass.body.data.token}` }

      const waiting = await request(app).post('/api/public/meetings/session').set(guestAuth)
      assert.equal(waiting.status, 403, 'waits until an organiser admits them')

      admit(room, readGuestPass(pass.body.data.token).sub)
      const inside = await request(app).post('/api/public/meetings/session').set(guestAuth)
      assert.equal(inside.status, 200)

      assert.equal((await request(app).get('/api/auth/me').set(guestAuth)).status, 401, 'a meeting pass is not a sign-in')
      assert.equal((await request(app).get('/api/public/meetings/not-a-real-room')).status, 404)
      assert.equal((await request(app).post('/api/public/meetings/session').set({ Authorization: 'Bearer nonsense' })).status, 403)
    } finally {
      forgetMeeting(room)
      await query('DELETE FROM calendar_events WHERE id = $1', [id])
    }
  })
})
