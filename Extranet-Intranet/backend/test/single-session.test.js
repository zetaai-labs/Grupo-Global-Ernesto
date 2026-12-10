import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import { app } from './helpers.js'
import { config } from '../src/config/env.js'
import { query } from '../src/config/database.js'

// One active session per account (client meeting, 8 Dec 2026). A dedicated account, because other
// test files run in parallel with the shared seeded accounts.
const email = 'single-session-test@example.test'
const password = 'Single-Session-2026'
const signIn = () => request(app).post('/api/auth/login').send({ email, password })
const me = (token) => request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`)

describe('one active session per account', () => {
  before(async () => {
    await query(
      `INSERT INTO users (name, email, password_hash, role_id, status)
       SELECT 'Single Session Test', $1, $2, id, 'active' FROM roles WHERE name = 'employee'
       ON CONFLICT (email) DO UPDATE SET status = 'active', password_hash = EXCLUDED.password_hash`,
      [email, await bcrypt.hash(password, 4)],
    )
  })

  after(() => {
    config.security.singleSession = false
  })

  it('signs the first device out when the account signs in on a second one', async () => {
    config.security.singleSession = true
    const first = (await signIn()).body.data
    assert.equal((await me(first.token)).status, 200)

    const second = (await signIn()).body.data
    assert.equal((await me(second.token)).status, 200, 'the new device works')

    const old = await me(first.token)
    assert.equal(old.status, 401, 'the old device is signed out')
    assert.equal(old.body.code, 'SESSION_REPLACED')
  })

  it('keeps a generic message when the session ended for another reason', async () => {
    config.security.singleSession = true
    const session = (await signIn()).body.data
    await request(app).post('/api/auth/logout-everywhere').set('Authorization', `Bearer ${session.token}`)
    const ended = await me(session.token)
    assert.equal(ended.status, 401)
    assert.notEqual(ended.body.code, 'SESSION_REPLACED')
  })

  it('allows several sessions when SINGLE_SESSION=false', async () => {
    config.security.singleSession = false
    const first = (await signIn()).body.data
    const second = (await signIn()).body.data
    assert.equal((await me(first.token)).status, 200)
    assert.equal((await me(second.token)).status, 200)
  })
})
