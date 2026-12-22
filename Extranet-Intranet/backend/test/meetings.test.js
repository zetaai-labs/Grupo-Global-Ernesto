import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import {
  admit, canJoinMeeting, canKnock, cleanState, cleanText, forgetMeeting, isMeetingHost, removeFromMeeting,
} from '../src/services/meetings.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

describe('Video meetings: ask to join, organisers and in-call extras', () => {
  it('lets an organiser admit someone who was not invited, and keeps removed people out', async () => {
    const manager = await loginAs('manager@gmail.com')
    const customer = await loginAs('customer@gmail.com')
    const supplier = await loginAs('supplier@gmail.com')
    const created = await request(app)
      .post('/api/content/calendar/events')
      .set(auth(manager))
      .send({ title: `Meeting ${Date.now()}`, starts_at: new Date(Date.now() + 3600000).toISOString(), online: true, attendee_ids: [customer.user.id] })
    assert.equal(created.status, 201)
    const { id, video_room: room } = created.body.data
    const guest = { sub: supplier.user.id, role: 'supplier' }

    try {
      assert.equal(canKnock(room), true, 'scheduled meetings accept "Ask to join"')
      assert.equal(canKnock('intranet-meeting'), false, 'open rooms follow the portal rules')

      assert.equal(await isMeetingHost({ sub: manager.user.id, role: 'manager' }, room), true, 'whoever scheduled it organises it')
      assert.equal(await isMeetingHost({ sub: customer.user.id, role: 'client' }, room), false)
      assert.equal(await isMeetingHost({ sub: 1, role: 'tech_admin' }, room), true, 'system administrators can always organise')

      const before = await request(app).post('/api/video/session').set(auth(supplier)).send({ room })
      assert.equal(before.status, 403, 'not invited')

      admit(room, supplier.user.id)
      assert.equal(await canJoinMeeting(guest, room), true)
      const admitted = await request(app).post('/api/video/session').set(auth(supplier)).send({ room })
      assert.equal(admitted.status, 200, 'admitted by an organiser')

      removeFromMeeting(room, supplier.user.id)
      assert.equal(await canJoinMeeting(guest, room), false)
      const removed = await request(app).post('/api/video/session').set(auth(supplier)).send({ room })
      assert.equal(removed.status, 403, 'removed people cannot come back on their own')

      removeFromMeeting(room, customer.user.id)
      assert.equal(await canJoinMeeting({ sub: customer.user.id, role: 'client' }, room), false, 'even invited people stay out once removed')
      forgetMeeting(room)
      assert.equal(await canJoinMeeting({ sub: customer.user.id, role: 'client' }, room), true, 'a new meeting in the same room starts clean')
    } finally {
      forgetMeeting(room)
      await query('DELETE FROM calendar_events WHERE id = $1', [id])
    }
  })

  it('keeps only real on/off values and short text from participants', () => {
    assert.deepEqual(
      cleanState({ muted: true, cameraOff: 'yes', sharing: false, captions: true, host: true }, { muted: false, cameraOff: false }),
      { muted: true, cameraOff: false, sharing: false, captions: true, recording: false },
    )
    // Only staff can mark themselves as recording.
    assert.equal(cleanState({ recording: true }, {}).recording, false)
    assert.equal(cleanState({ recording: true }, {}, { canRecord: true }).recording, true)
    assert.equal(cleanState({ muted: true }, { recording: true }, { canRecord: true }).recording, true)
    assert.equal(cleanText('  hello \n  everyone  ', 500), 'hello everyone')
    assert.equal(cleanText('x'.repeat(900), 500).length, 500)
    assert.equal(cleanText(42, 500), '')
  })
})
