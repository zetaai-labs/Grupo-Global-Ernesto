import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

describe('Company chat room with Grupo Global', () => {
  it('gives an already verified company its room, reaches staff in the Intranet and stays private', async () => {
    const investor = await loginAs('investor@gmail.com')
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const orgId = investor.user.org_id
    const { rows: [org] } = await query('SELECT legal_name FROM organizations WHERE org_id = $1', [orgId])
    await query('DELETE FROM conversations WHERE org_id = $1', [orgId])
    try {
      // Staff opening chat never creates company rooms.
      await request(app).get('/api/chat/conversations?portal=intranet').set(auth(employee))
      assert.equal((await query('SELECT 1 FROM conversations WHERE org_id = $1', [orgId])).rowCount, 0)

      // The company's first visit creates its room, once.
      const first = await request(app).get('/api/chat/conversations?portal=extranet').set(auth(investor))
      assert.equal(first.status, 200)
      const room = first.body.data.find((item) => item.name === `${org.legal_name} · Grupo Global`)
      assert.ok(room)
      await request(app).get('/api/chat/conversations?portal=extranet').set(auth(investor))
      assert.equal((await query('SELECT 1 FROM conversations WHERE org_id = $1', [orgId])).rowCount, 1)

      // No approver on record: the administrators join, and see the room in the Intranet chat.
      const staffRooms = await request(app).get('/api/chat/conversations?portal=intranet').set(auth(admin))
      assert.ok(staffRooms.body.data.some((item) => item.id === room.id))

      // A message reaches the administrator with a link to the Intranet chat.
      const text = `Hello from the investor ${Date.now()}`
      const sent = await request(app).post(`/api/chat/conversations/${room.id}/messages`).set(auth(investor)).send({ body: text })
      assert.equal(sent.status, 201)
      const { rows: notes } = await query(
        "SELECT link FROM notifications WHERE user_id = $1 AND type = 'chat' ORDER BY created_at DESC LIMIT 1", [admin.user.id],
      )
      assert.equal(notes[0]?.link, '/intranet/chat')

      // Staff who are not in the room cannot read it.
      const outsider = await request(app).get(`/api/chat/conversations/${room.id}/messages`).set(auth(employee))
      assert.equal(outsider.status, 403)
    } finally {
      await query('DELETE FROM conversations WHERE org_id = $1', [orgId])
    }
  })
})
