import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })
// A few bytes are enough: the server stores the file and never decodes it.
const fakeVideo = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x86, 0x81, 0x01])

describe('Meeting recordings', () => {
  it('lets staff save and watch recordings, keeps members out, and lets only the Super Admin delete', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const manager = await loginAs('manager@gmail.com')
    const partner = await loginAs('partner@gmail.com')
    let id

    try {
      const started = new Date(Date.now() - 90_000).toISOString()
      const saved = await request(app).post('/api/meeting-recordings').set(auth(employee))
        .field('room', 'team-standup').field('title', 'Team stand-up')
        .field('started_at', started).field('ended_at', new Date().toISOString())
        .field('participants', JSON.stringify(['Employee', 'Manager', 'Employee']))
        .attach('file', fakeVideo, { filename: 'meeting.webm', contentType: 'video/webm' })
      assert.equal(saved.status, 201)
      id = saved.body.data.recording_id
      assert.equal(saved.body.data.title, 'Team stand-up')
      assert.deepEqual(saved.body.data.participants, ['Employee', 'Manager'])
      assert.ok(saved.body.data.duration_seconds >= 89)

      // Not a video: refused.
      const wrong = await request(app).post('/api/meeting-recordings').set(auth(employee))
        .field('room', 'x').field('started_at', started).field('ended_at', new Date().toISOString())
        .attach('file', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' })
      assert.equal(wrong.status, 400)

      // Every staff member sees it; members do not.
      const list = await request(app).get('/api/meeting-recordings').set(auth(manager))
      assert.equal(list.status, 200)
      assert.ok(list.body.data.some((row) => row.recording_id === id && row.recorded_by_name))
      assert.equal((await request(app).get('/api/meeting-recordings').set(auth(partner))).status, 403)

      // Watching goes through a signed link that the video player can open.
      const link = await request(app).get(`/api/meeting-recordings/${id}/link`).set(auth(manager))
      assert.equal(link.status, 200)
      const played = await request(app).get(`/api${link.body.data.url}`)
        .buffer(true).parse((res, done) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => done(null, Buffer.concat(chunks))) })
      assert.equal(played.status, 200)
      assert.match(played.headers['content-type'], /video\/webm/)
      assert.equal(Buffer.compare(Buffer.from(played.body), fakeVideo), 0)
      assert.equal((await request(app).get(`/api${link.body.data.url}x`)).status, 403)

      const viewed = await query("SELECT 1 FROM audit_logs WHERE action = 'MEETING_RECORDING_VIEWED' AND entity_id = $1", [id])
      assert.equal(viewed.rowCount, 1)

      // Only the Super Admin deletes.
      assert.equal((await request(app).delete(`/api/meeting-recordings/${id}`).set(auth(employee))).status, 403)
      assert.equal((await request(app).delete(`/api/meeting-recordings/${id}`).set(auth(admin))).status, 200)
      assert.equal((await request(app).get(`/api${link.body.data.url}`)).status, 404)
      id = null
    } finally {
      if (id) await query('DELETE FROM meeting_recordings WHERE recording_id = $1', [id])
    }
  })
})
