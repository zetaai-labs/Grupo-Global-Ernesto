import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import { config } from '../src/config/env.js'
import { zonedInstant, freeSlots, todayIn, addDays, isoWeekday } from '../src/services/bookingSlots.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

/** The first Monday at least two days from today (Madrid), so every slot that day is bookable. */
function nextMonday() {
  let date = addDays(todayIn('Europe/Madrid'), 2)
  while (isoWeekday(date) !== 1) date = addDays(date, 1)
  return date
}

describe('Booking free times', () => {
  it('turns Madrid working hours into the right moments, summer and winter', () => {
    assert.equal(zonedInstant('2026-12-28', 9 * 60, 'Europe/Madrid').toISOString(), '2026-12-28T08:00:00.000Z')
    assert.equal(zonedInstant('2027-07-05', 9 * 60, 'Europe/Madrid').toISOString(), '2027-07-05T07:00:00.000Z')
    assert.equal(zonedInstant('2027-07-05', 10 * 60, 'Asia/Kolkata').toISOString(), '2027-07-05T04:30:00.000Z')
  })

  it('offers only working days and leaves out busy times', () => {
    const host = { timezone: 'Europe/Madrid', work_days: [1, 2, 3, 4, 5], day_start: '09:00', day_end: '12:00', slot_minutes: 60 }
    const busy = [{ start: new Date('2027-01-04T09:30:00Z'), end: new Date('2027-01-04T10:00:00Z') }] // 10:30–11:00 Madrid
    const days = freeSlots(host, { fromDate: '2027-01-02', days: 3, busy, now: new Date('2026-12-01T00:00:00Z') })
    assert.deepEqual(days.map((day) => day.slots.length), [0, 0, 2]) // Saturday, Sunday, Monday minus one hour
    assert.deepEqual(days[2].slots.map((slot) => slot.start), ['2027-01-04T08:00:00.000Z', '2027-01-04T10:00:00.000Z'])
  })
})

describe('Agenda and interview booking', () => {
  const realFetch = globalThis.fetch
  const realKey = config.storage.encryptionKey
  const realEnv = { ...process.env }
  let admin, hr, manager, employee, partner, managerId
  const date = nextMonday()
  const bookingIds = []

  before(async () => {
    admin = await loginAs('admin@gmail.com')
    hr = await loginAs('hr@gmail.com')
    manager = await loginAs('manager@gmail.com')
    employee = await loginAs('employee@gmail.com')
    partner = await loginAs('partner@gmail.com')
    managerId = (await query("SELECT id FROM users WHERE email = 'manager@gmail.com'")).rows[0].id
  })

  after(async () => {
    globalThis.fetch = realFetch
    config.storage.encryptionKey = realKey
    for (const name of ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'OAUTH_PUBLIC_URL', 'GOOGLE_TOKEN_URL', 'GOOGLE_CALENDAR_API']) {
      if (realEnv[name] === undefined) delete process.env[name]
      else process.env[name] = realEnv[name]
    }
    if (bookingIds.length) {
      const { rows } = await query('SELECT calendar_event_id FROM bookings WHERE booking_id = ANY($1::uuid[])', [bookingIds])
      await query('DELETE FROM bookings WHERE booking_id = ANY($1::uuid[])', [bookingIds])
      await query('DELETE FROM calendar_events WHERE id = ANY($1::int[])', [rows.map((row) => row.calendar_event_id).filter(Boolean)])
    }
    await query('DELETE FROM google_calendar_links WHERE user_id = $1', [managerId])
    await query('DELETE FROM booking_hosts WHERE user_id = $1', [managerId])
  })

  it('lets the Super Admin and HR choose the directors, and directors set their hours', async () => {
    assert.equal((await request(app).post('/api/bookings/hosts').set(auth(employee)).send({ user_id: managerId })).status, 403)
    assert.equal((await request(app).get('/api/bookings/hosts').set(auth(partner))).status, 403)

    const added = await request(app).post('/api/bookings/hosts').set(auth(hr)).send({ user_id: managerId, title: 'Director of Operations' })
    assert.equal(added.status, 201)
    assert.equal(added.body.data.title, 'Director of Operations')
    const told = await query("SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'You can now be booked'", [managerId])
    assert.ok(told.rowCount >= 1)

    // The director changes their own hours; another staff member cannot.
    assert.equal((await request(app).patch(`/api/bookings/hosts/${managerId}`).set(auth(employee)).send({ day_start: '08:00' })).status, 403)
    const own = await request(app).patch(`/api/bookings/hosts/${managerId}`).set(auth(manager))
      .send({ day_start: '09:00', day_end: '12:00', slot_minutes: 60, active: false })
    assert.equal(own.status, 200)
    assert.equal(own.body.data.slot_minutes, 60)
    assert.equal(own.body.data.active, true, 'a director cannot take themself off the list')
    assert.equal((await request(app).patch(`/api/bookings/hosts/${managerId}`).set(auth(manager)).send({ day_start: '13:00', day_end: '12:00' })).status, 400)

    const list = await request(app).get('/api/bookings/hosts').set(auth(employee))
    assert.ok(list.body.data.some((host) => host.user_id === managerId && host.day_end === '12:00'))
    assert.equal(list.body.can_manage, false)
  })

  it('shows free times, books one, refuses a double booking and cancels', async () => {
    const free = await request(app).get(`/api/bookings/hosts/${managerId}/availability?from=${date}&days=1`).set(auth(employee))
    assert.equal(free.status, 200)
    assert.equal(free.body.data.google, 'not_connected')
    const slots = free.body.data.days[0].slots
    assert.equal(slots.length, 3) // 9–10, 10–11, 11–12 Madrid
    assert.equal(slots[0].start, zonedInstant(date, 9 * 60, 'Europe/Madrid').toISOString())

    const booked = await request(app).post('/api/bookings').set(auth(employee))
      .send({ host_user_id: managerId, starts_at: slots[0].start, kind: 'interview', title: 'Interview: sales candidate', guest_name: 'Ana' })
    assert.equal(booked.status, 201)
    bookingIds.push(booked.body.data.booking_id)
    assert.ok(booked.body.data.video_room)
    assert.equal(booked.body.data.in_google, false)

    // It is in the platform calendar with the director invited, and the director is told.
    const event = await query(
      `SELECT e.id, a.response FROM bookings b JOIN calendar_events e ON e.id = b.calendar_event_id
       JOIN event_attendees a ON a.event_id = e.id AND a.user_id = $2 WHERE b.booking_id = $1`,
      [booked.body.data.booking_id, managerId],
    )
    assert.equal(event.rows[0].response, 'accepted')
    assert.ok((await query("SELECT 1 FROM notifications WHERE user_id = $1 AND title = 'New booking: Interview: sales candidate'", [managerId])).rowCount)

    // The same time cannot be booked twice, and it is no longer offered.
    const again = await request(app).post('/api/bookings').set(auth(hr))
      .send({ host_user_id: managerId, starts_at: slots[0].start, kind: 'business', title: 'Clash' })
    assert.equal(again.status, 409)
    const after = await request(app).get(`/api/bookings/hosts/${managerId}/availability?from=${date}&days=1`).set(auth(employee))
    assert.equal(after.body.data.days[0].slots.length, 2)

    // Outside working hours: refused.
    const late = zonedInstant(date, 18 * 60, 'Europe/Madrid').toISOString()
    assert.equal((await request(app).post('/api/bookings').set(auth(employee)).send({ host_user_id: managerId, starts_at: late, kind: 'appointment', title: 'Late' })).status, 409)

    // Both sides see it; someone else cannot cancel it.
    const mine = await request(app).get('/api/bookings').set(auth(manager))
    assert.ok(mine.body.data.some((row) => row.booking_id === booked.body.data.booking_id && row.booked_by_name))
    const techAdmin = await loginAs('finance@gmail.com')
    assert.equal((await request(app).post(`/api/bookings/${booked.body.data.booking_id}/cancel`).set(auth(techAdmin))).status, 403)
    const cancelled = await request(app).post(`/api/bookings/${booked.body.data.booking_id}/cancel`).set(auth(employee))
    assert.equal(cancelled.status, 200)
    assert.equal((await query('SELECT 1 FROM calendar_events WHERE id = $1', [event.rows[0].id])).rowCount, 0)
    const reopened = await request(app).get(`/api/bookings/hosts/${managerId}/availability?from=${date}&days=1`).set(auth(employee))
    assert.equal(reopened.body.data.days[0].slots.length, 3)
  })

  it('connects a director\'s Google Calendar, respects their busy times and adds bookings to it', async () => {
    Object.assign(process.env, {
      GOOGLE_CLIENT_ID: 'test-client', GOOGLE_CLIENT_SECRET: 'test-secret', OAUTH_PUBLIC_URL: 'https://platform.example.test',
      GOOGLE_TOKEN_URL: 'https://google.example.test/token', GOOGLE_CALENDAR_API: 'https://google.example.test/calendar/v3',
    })
    config.storage.encryptionKey = realKey || randomBytes(32).toString('base64')
    const calls = []
    const busyStart = zonedInstant(date, 10 * 60, 'Europe/Madrid')
    const idToken = `x.${Buffer.from(JSON.stringify({ email: 'director@example.test' })).toString('base64url')}.y`
    globalThis.fetch = async (url, options = {}) => {
      const target = String(url)
      calls.push({ url: target, method: options.method || 'GET', body: options.body ? String(options.body) : '' })
      const json = (status, body) => ({ ok: status < 300, status, json: async () => body })
      if (target === 'https://google.example.test/token') {
        return json(200, {
          access_token: 'access-1', refresh_token: 'refresh-secret-1', expires_in: 3600, id_token: idToken,
          scope: 'openid email https://www.googleapis.com/auth/calendar.freebusy https://www.googleapis.com/auth/calendar.events',
        })
      }
      if (target.endsWith('/freeBusy')) {
        return json(200, { calendars: { primary: { busy: [{ start: busyStart.toISOString(), end: new Date(busyStart.getTime() + 3600000).toISOString() }] } } })
      }
      if (target.endsWith('/calendars/primary/events') && options.method === 'POST') return json(200, { id: 'google-event-1' })
      if (target.includes('/calendars/primary/events/')) return json(204, {})
      return json(404, {})
    }

    const status = await request(app).get('/api/bookings/google').set(auth(manager))
    assert.equal(status.body.data.available, true)
    assert.equal(status.body.data.connected, false)
    const connect = await request(app).get('/api/bookings/google/connect').set(auth(manager))
    assert.equal(connect.status, 200)
    const consent = new URL(connect.body.data.url)
    assert.equal(consent.searchParams.get('redirect_uri'), 'https://platform.example.test/api/bookings/google/callback')
    assert.match(consent.searchParams.get('scope'), /calendar\.freebusy/)
    const state = consent.searchParams.get('state')

    // A forged or altered state is refused.
    const forged = await request(app).get(`/api/bookings/google/callback?state=${state}x&code=abc`)
    assert.match(forged.headers.location, /google=expired$/)

    const back = await request(app).get(`/api/bookings/google/callback?state=${encodeURIComponent(state)}&code=abc`)
    assert.equal(back.status, 302)
    assert.match(back.headers.location, /\/intranet\/bookings\?google=connected$/)
    const stored = await query('SELECT google_email, refresh_token FROM google_calendar_links WHERE user_id = $1', [managerId])
    assert.equal(stored.rows[0].google_email, 'director@example.test')
    assert.match(stored.rows[0].refresh_token, /^enc:v1:/)
    assert.ok(!stored.rows[0].refresh_token.includes('refresh-secret-1'), 'the Google token is stored encrypted')

    // The Google busy hour (10–11 Madrid) is no longer offered.
    const free = await request(app).get(`/api/bookings/hosts/${managerId}/availability?from=${date}&days=1`).set(auth(employee))
    assert.equal(free.body.data.google, 'synced')
    assert.deepEqual(free.body.data.days[0].slots.map((slot) => slot.start), [
      zonedInstant(date, 9 * 60, 'Europe/Madrid').toISOString(), zonedInstant(date, 11 * 60, 'Europe/Madrid').toISOString(),
    ])
    assert.equal((await request(app).post('/api/bookings').set(auth(employee))
      .send({ host_user_id: managerId, starts_at: busyStart.toISOString(), kind: 'business', title: 'Busy in Google' })).status, 409)

    // A booking goes into the director's Google Calendar, and leaves it when cancelled.
    const booked = await request(app).post('/api/bookings').set(auth(employee))
      .send({ host_user_id: managerId, starts_at: free.body.data.days[0].slots[1].start, kind: 'business', title: 'Partner meeting' })
    assert.equal(booked.status, 201)
    bookingIds.push(booked.body.data.booking_id)
    assert.equal(booked.body.data.in_google, true)
    const created = calls.find((call) => call.url.endsWith('/calendars/primary/events') && call.method === 'POST')
    assert.match(created.body, /Partner meeting/)
    await request(app).post(`/api/bookings/${booked.body.data.booking_id}/cancel`).set(auth(manager))
    assert.ok(calls.some((call) => call.url.endsWith('/events/google-event-1') && call.method === 'DELETE'))

    // Disconnecting removes the stored tokens.
    assert.equal((await request(app).delete('/api/bookings/google').set(auth(manager))).status, 200)
    assert.equal((await query('SELECT 1 FROM google_calendar_links WHERE user_id = $1', [managerId])).rowCount, 0)
    const audit = await query("SELECT action FROM audit_logs WHERE action LIKE 'GOOGLE_CALENDAR_%' AND user_id = $1", [managerId])
    assert.deepEqual([...new Set(audit.rows.map((row) => row.action))].sort(), ['GOOGLE_CALENDAR_CONNECTED', 'GOOGLE_CALENDAR_DISCONNECTED'])
    void admin
  })
})
