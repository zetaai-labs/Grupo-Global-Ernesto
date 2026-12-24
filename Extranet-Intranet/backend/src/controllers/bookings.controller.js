import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { config } from '../config/env.js'
import { query, withTransaction } from '../config/database.js'
import { STAFF_ROLES } from '../config/roles.js'
import { writeAudit } from '../services/audit.js'
import { notify } from '../services/notification.service.js'
import { deliverByEmail } from '../services/accountLinks.service.js'
import { freeSlots, todayIn, addDays } from '../services/bookingSlots.js'
import {
  googleCalendarConfigured, consentUrl, readState, completeConnection, connectionFor, disconnect,
  busyTimes, addEvent, removeEvent,
} from '../services/googleCalendar.service.js'

/**
 * Agenda and interview booking (client request, 23 Dec 2026): one place to organise interviews, business
 * meetings and appointments with the directors, booking only the times they are free.
 * - The Super Administrator and HR choose the directors and their working hours.
 * - Each director connects their own Google Calendar; their busy times are read automatically.
 * - Any staff member sees the free times and books one. The director is notified, the booking goes into
 *   the platform calendar (with a video meeting) and into their Google Calendar.
 */

export const BOOKING_MANAGERS = ['admin', 'hr']
const KINDS = ['interview', 'business', 'appointment']
const KIND_TEXT = { interview: 'Interview', business: 'Business meeting', appointment: 'Appointment' }
const MAX_DAYS_AHEAD = 90
const fail = (res, status, message) => res.status(status).json({ message })
const isManager = (user) => BOOKING_MANAGERS.includes(user?.role)
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

function validZone(zone) {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone }).format(new Date())
    return true
  } catch {
    return false
  }
}

const hostSettings = z.object({
  title: z.string().trim().max(120).nullable().optional(),
  active: z.boolean().optional(),
  timezone: z.string().trim().max(64).refine(validZone, 'Unknown time zone.').optional(),
  work_days: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
  day_start: z.string().regex(TIME).optional(),
  day_end: z.string().regex(TIME).optional(),
  slot_minutes: z.union([z.literal(15), z.literal(30), z.literal(45), z.literal(60), z.literal(90), z.literal(120)]).optional(),
})

const bookingSchema = z.object({
  host_user_id: z.coerce.number().int().positive(),
  starts_at: z.string().refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid start time.'),
  kind: z.enum(KINDS),
  title: z.string().trim().min(1).max(200),
  notes: z.string().trim().max(2000).optional().nullable(),
  guest_name: z.string().trim().max(150).optional().nullable(),
  guest_email: z.string().trim().email().max(255).optional().nullable().or(z.literal('')),
  online: z.boolean().optional(),
})

const HOST_SELECT = `
  SELECT h.user_id, u.name, r.name AS role, h.title, h.active, h.timezone, h.work_days, h.day_start::text AS day_start,
         h.day_end::text AS day_end, h.slot_minutes, g.google_email IS NOT NULL AS google_connected, g.last_error AS google_error
  FROM booking_hosts h
  JOIN users u ON u.id = h.user_id
  JOIN roles r ON r.id = u.role_id
  LEFT JOIN google_calendar_links g ON g.user_id = h.user_id`

const shortTime = (value) => String(value || '').slice(0, 5)
const shapeHost = (row) => ({ ...row, day_start: shortTime(row.day_start), day_end: shortTime(row.day_end), work_days: (row.work_days || []).map(Number) })

async function hostRow(userId, { activeOnly = true } = {}) {
  const { rows } = await query(`${HOST_SELECT} WHERE h.user_id = $1 AND u.status = 'active'${activeOnly ? ' AND h.active' : ''}`, [userId])
  return rows[0] ? shapeHost(rows[0]) : null
}

// ---------------------------------------------------------------- directors
export async function listHosts(req, res) {
  const { rows } = await query(
    `${HOST_SELECT} WHERE u.status = 'active'${isManager(req.user) ? '' : ' AND h.active'} ORDER BY h.active DESC, u.name`,
  )
  return res.json({ data: rows.map(shapeHost), can_manage: isManager(req.user), google_available: googleCalendarConfigured() })
}

/** Staff who can be made a director (for the Super Administrator and HR). */
export async function hostCandidates(req, res) {
  if (!isManager(req.user)) return fail(res, 403, 'Only the Super Administrator or HR can choose the directors.')
  const { rows } = await query(
    `SELECT u.id, u.name, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.status = 'active' AND r.name = ANY($1::text[])
       AND NOT EXISTS (SELECT 1 FROM booking_hosts h WHERE h.user_id = u.id AND h.active)
     ORDER BY u.name`,
    [STAFF_ROLES],
  )
  return res.json({ data: rows })
}

export async function addHost(req, res) {
  if (!isManager(req.user)) return fail(res, 403, 'Only the Super Administrator or HR can choose the directors.')
  const userId = Number(req.body?.user_id)
  const settings = hostSettings.safeParse(req.body || {})
  if (!Number.isInteger(userId) || !settings.success) return fail(res, 400, 'Choose a person.')
  const { rows: people } = await query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1 AND u.status = 'active' AND r.name = ANY($2::text[])`,
    [userId, STAFF_ROLES],
  )
  if (!people[0]) return fail(res, 400, 'Only active staff members can be booked.')
  await query(
    `INSERT INTO booking_hosts (host_id, user_id, title, created_by) VALUES (gen_random_uuid(), $1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE SET active = true, title = COALESCE(EXCLUDED.title, booking_hosts.title), updated_at = now()`,
    [userId, settings.data.title || null, req.user.sub],
  )
  await writeAudit(req.user.sub, 'BOOKING_HOST_ADDED', 'booking_hosts', String(userId), { title: settings.data.title || null })
  await notify([userId], {
    type: 'calendar',
    title: 'You can now be booked',
    body: 'Colleagues can book interviews and meetings with you. Connect your Google Calendar so your busy times are respected.',
    link: '/intranet/bookings',
  })
  return res.status(201).json({ data: await hostRow(userId, { activeOnly: false }) })
}

/** Working hours and title. The Super Administrator, HR or the director themself. */
export async function updateHost(req, res) {
  const userId = Number(req.params.userId)
  if (!Number.isInteger(userId)) return fail(res, 404, 'Director not found.')
  if (!isManager(req.user) && userId !== Number(req.user.sub)) return fail(res, 403, 'You can only change your own working hours.')
  const parsed = hostSettings.safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message || 'Check the working hours.')
  const changes = parsed.data
  if (!isManager(req.user)) delete changes.active // a director cannot take themself off the list
  const current = await hostRow(userId, { activeOnly: false })
  if (!current) return fail(res, 404, 'Director not found.')
  const start = changes.day_start || current.day_start
  const end = changes.day_end || current.day_end
  if (end <= start) return fail(res, 400, 'The day must end after it starts.')

  await query(
    `UPDATE booking_hosts SET title = $2, active = $3, timezone = $4, work_days = $5, day_start = $6, day_end = $7,
            slot_minutes = $8, updated_at = now()
     WHERE user_id = $1`,
    [userId, changes.title !== undefined ? changes.title || null : current.title, changes.active ?? current.active,
      changes.timezone || current.timezone, [...new Set(changes.work_days || current.work_days)].sort(), start, end,
      changes.slot_minutes || current.slot_minutes],
  )
  await writeAudit(req.user.sub, 'BOOKING_HOST_UPDATED', 'booking_hosts', String(userId), changes)
  return res.json({ data: await hostRow(userId, { activeOnly: false }) })
}

// ---------------------------------------------------------------- free times
/** Everything that makes the director busy between two times, and whether Google answered. */
async function busyFor(userId, from, to) {
  const platform = await query(
    `SELECT starts_at AS start, ends_at AS "end" FROM bookings
       WHERE host_user_id = $1 AND status = 'confirmed' AND starts_at < $3 AND ends_at > $2
     UNION ALL
     SELECT e.starts_at, COALESCE(e.ends_at, e.starts_at + interval '30 minutes') FROM calendar_events e
       WHERE e.starts_at < $3 AND COALESCE(e.ends_at, e.starts_at + interval '30 minutes') > $2
         AND (e.created_by = $1 OR EXISTS (
           SELECT 1 FROM event_attendees a WHERE a.event_id = e.id AND a.user_id = $1 AND a.response IS DISTINCT FROM 'declined'))`,
    [userId, from, to],
  )
  const google = await busyTimes(userId, from, to)
  return {
    busy: [...platform.rows.map((row) => ({ start: new Date(row.start), end: new Date(row.end) })), ...(google || [])],
    google: google !== null,
  }
}

function googleState(host, synced) {
  if (!host.google_connected) return 'not_connected'
  if (synced) return 'synced'
  if (host.google_error === 'DISCONNECTED') return 'disconnected'
  if (host.google_error === 'API_OFF') return 'api_off'
  return 'unavailable'
}

export async function availability(req, res) {
  const host = await hostRow(Number(req.params.userId))
  if (!host) return fail(res, 404, 'Director not found.')
  const today = todayIn(host.timezone)
  const from = DATE.test(String(req.query.from || '')) && req.query.from > today ? String(req.query.from) : today
  if (from > addDays(today, MAX_DAYS_AHEAD)) return fail(res, 400, `Bookings open up to ${MAX_DAYS_AHEAD} days ahead.`)
  const days = Math.min(14, Math.max(1, Number(req.query.days) || 7))
  // A day either side, so time-zone edges are covered.
  const windowStart = new Date(`${addDays(from, -1)}T00:00:00Z`)
  const windowEnd = new Date(`${addDays(from, days + 1)}T00:00:00Z`)
  const { busy, google } = await busyFor(host.user_id, windowStart, windowEnd)
  const fresh = google ? host : await hostRow(host.user_id) // the Google check may have just recorded an error
  return res.json({
    data: {
      host,
      timezone: host.timezone,
      from,
      google: googleState(fresh, google),
      days: freeSlots(host, { fromDate: from, days, busy }),
    },
  })
}

// ---------------------------------------------------------------- bookings
const BOOKING_SELECT = `
  SELECT b.booking_id, b.kind, b.title, b.notes, b.guest_name, b.guest_email, b.starts_at, b.ends_at, b.status,
         b.video_room, b.created_at, b.host_user_id, hu.name AS host_name, b.booked_by, bu.name AS booked_by_name,
         b.google_event_id IS NOT NULL AS in_google
  FROM bookings b
  JOIN users hu ON hu.id = b.host_user_id
  LEFT JOIN users bu ON bu.id = b.booked_by`

export async function listBookings(req, res) {
  const all = isManager(req.user) && req.query.scope === 'all'
  const { rows } = await query(
    `${BOOKING_SELECT}
     WHERE b.ends_at > now() - interval '30 days' ${all ? '' : 'AND (b.booked_by = $1 OR b.host_user_id = $1)'}
     ORDER BY b.status = 'cancelled', b.starts_at
     LIMIT 300`,
    all ? [] : [req.user.sub],
  )
  return res.json({ data: rows })
}

const madridTime = (date, zone = 'Europe/Madrid') => new Date(date).toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: zone })

function guestEmail({ booking, hostName, zone, cancelled = false }) {
  const when = madridTime(booking.starts_at, zone)
  const link = booking.video_room ? `${config.frontendOrigin}/meet/${booking.video_room}` : null
  if (cancelled) {
    return {
      subject: `Cancelada / Cancelled: ${booking.title}`,
      text: `Hola ${booking.guest_name || ''},\n\nLa cita "${booking.title}" con ${hostName} del ${when} (hora de ${zone}) ha sido cancelada.\n\nHello ${booking.guest_name || ''},\n\nThe appointment "${booking.title}" with ${hostName} on ${when} (${zone} time) has been cancelled.\n\nGrupo Global`,
    }
  }
  return {
    subject: `Cita confirmada / Appointment confirmed: ${booking.title}`,
    text: `Hola ${booking.guest_name || ''},\n\nSu cita con ${hostName} está confirmada:\n${booking.title}\n${when} (hora de ${zone})\n${link ? `Videorreunión: ${link}\n` : ''}\nHello ${booking.guest_name || ''},\n\nYour appointment with ${hostName} is confirmed:\n${booking.title}\n${when} (${zone} time)\n${link ? `Video meeting: ${link}\n` : ''}\nGrupo Global`,
  }
}

export async function createBooking(req, res) {
  const parsed = bookingSchema.safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message || 'Check the booking details.')
  const data = parsed.data
  const host = await hostRow(data.host_user_id)
  if (!host) return fail(res, 404, 'Director not found.')

  // The time must be one of the director's free times right now.
  const start = new Date(data.starts_at)
  const date = todayIn(host.timezone, start)
  const { busy } = await busyFor(host.user_id, new Date(start.getTime() - 86400000), new Date(start.getTime() + 2 * 86400000))
  const free = freeSlots(host, { fromDate: date, days: 1, busy })[0].slots
  const slot = free.find((item) => item.start === start.toISOString())
  if (!slot) return fail(res, 409, 'This time is no longer free. Choose another time.')
  const end = new Date(slot.end)
  const room = data.online === false ? null : `gg-${randomBytes(6).toString('hex')}`
  const description = [KIND_TEXT[data.kind], data.guest_name && `Guest: ${data.guest_name}`, data.notes].filter(Boolean).join(' · ')

  let booking
  try {
    booking = await withTransaction(async (client) => {
      // One booking at a time per director, so two people cannot take the same time.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`booking-host-${host.user_id}`])
      const clash = await client.query(
        "SELECT 1 FROM bookings WHERE host_user_id = $1 AND status = 'confirmed' AND starts_at < $3 AND ends_at > $2",
        [host.user_id, start, end],
      )
      if (clash.rowCount) {
        const error = new Error('taken')
        error.code = 'TAKEN'
        throw error
      }
      const event = await client.query(
        `INSERT INTO calendar_events (title, description, starts_at, ends_at, region, created_by, video_room)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [data.title, description || null, start, end, req.user.region || 'GLOBAL', req.user.sub, room],
      )
      if (host.user_id !== Number(req.user.sub)) {
        await client.query("INSERT INTO event_attendees (event_id, user_id, response) VALUES ($1, $2, 'accepted')", [event.rows[0].id, host.user_id])
      }
      const { rows } = await client.query(
        `INSERT INTO bookings (booking_id, host_user_id, booked_by, kind, title, notes, guest_name, guest_email, starts_at, ends_at,
                               calendar_event_id, video_room)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING booking_id, kind, title, notes, guest_name, guest_email, starts_at, ends_at, status, video_room`,
        [host.user_id, req.user.sub, data.kind, data.title, data.notes || null, data.guest_name || null, data.guest_email || null,
          start, end, event.rows[0].id, room],
      )
      return rows[0]
    })
  } catch (error) {
    if (error.code === 'TAKEN') return fail(res, 409, 'This time is no longer free. Choose another time.')
    throw error
  }

  const link = room ? `${config.frontendOrigin}/intranet/video-conferencing?room=${room}` : ''
  const googleId = await addEvent(host.user_id, {
    title: `${data.title} (${KIND_TEXT[data.kind]})`,
    description: [description, `Booked by ${req.user.name} in Grupo Global.`, link && `Video meeting: ${link}`].filter(Boolean).join('\n'),
    start,
    end,
  })
  if (googleId) await query('UPDATE bookings SET google_event_id = $2 WHERE booking_id = $1', [booking.booking_id, googleId])

  await writeAudit(req.user.sub, 'BOOKING_CREATED', 'bookings', booking.booking_id, {
    host: host.user_id, kind: data.kind, starts_at: start.toISOString(), guest: Boolean(data.guest_email),
  })
  if (host.user_id !== Number(req.user.sub)) {
    await notify([host.user_id], {
      type: room ? 'meeting' : 'calendar',
      title: `New booking: ${data.title}`,
      body: `${req.user.name} · ${madridTime(start, host.timezone)} (${KIND_TEXT[data.kind]})`,
      link: '/intranet/bookings',
    })
  }
  let emailed = false
  if (data.guest_email) {
    const message = guestEmail({ booking, hostName: host.name, zone: host.timezone })
    emailed = (await deliverByEmail({ to: data.guest_email, ...message })).emailed
  }
  return res.status(201).json({ data: { ...booking, host_name: host.name, in_google: Boolean(googleId), guest_emailed: emailed } })
}

export async function cancelBooking(req, res) {
  if (!z.string().uuid().safeParse(req.params.id).success) return fail(res, 404, 'Booking not found.')
  const { rows } = await query(`${BOOKING_SELECT} WHERE b.booking_id = $1`, [req.params.id])
  const booking = rows[0]
  if (!booking) return fail(res, 404, 'Booking not found.')
  const me = Number(req.user.sub)
  if (!isManager(req.user) && booking.booked_by !== me && booking.host_user_id !== me) {
    return fail(res, 403, 'Only the person who booked, the director, HR or the Super Administrator can cancel.')
  }
  if (booking.status === 'cancelled') return fail(res, 409, 'This booking is already cancelled.')

  const { rows: done } = await query(
    `UPDATE bookings SET status = 'cancelled', cancelled_by = $2, cancelled_at = now()
     WHERE booking_id = $1 AND status = 'confirmed' RETURNING calendar_event_id, google_event_id`,
    [booking.booking_id, me],
  )
  if (!done[0]) return fail(res, 409, 'This booking is already cancelled.')
  if (done[0].calendar_event_id) await query('DELETE FROM calendar_events WHERE id = $1', [done[0].calendar_event_id])
  await removeEvent(booking.host_user_id, done[0].google_event_id)
  await writeAudit(req.user.sub, 'BOOKING_CANCELLED', 'bookings', booking.booking_id, { host: booking.host_user_id })

  const tell = [booking.host_user_id, booking.booked_by].filter((id) => id && id !== me)
  if (tell.length) {
    await notify([...new Set(tell)], {
      type: 'calendar',
      title: `Booking cancelled: ${booking.title}`,
      body: `${req.user.name} · ${madridTime(booking.starts_at)} (Madrid time)`,
      link: '/intranet/bookings',
    })
  }
  if (booking.guest_email) {
    const host = await hostRow(booking.host_user_id, { activeOnly: false })
    await deliverByEmail({ to: booking.guest_email, ...guestEmail({ booking, hostName: booking.host_name, zone: host?.timezone || 'Europe/Madrid', cancelled: true }) })
  }
  return res.json({ message: 'Booking cancelled.' })
}

// ---------------------------------------------------------------- my Google Calendar
export async function googleStatus(req, res) {
  const link = await connectionFor(req.user.sub)
  return res.json({
    data: {
      available: googleCalendarConfigured(),
      connected: Boolean(link),
      email: link?.google_email || null,
      last_sync_at: link?.last_sync_at || null,
      error: link?.last_error || null,
    },
  })
}

export async function googleConnect(req, res) {
  if (!googleCalendarConfigured()) return fail(res, 503, 'Google Calendar is not set up on this server yet.')
  return res.json({ data: { url: consentUrl(Number(req.user.sub), req.user.email) } })
}

export async function googleDisconnect(req, res) {
  const removed = await disconnect(req.user.sub)
  if (removed) await writeAudit(req.user.sub, 'GOOGLE_CALENDAR_DISCONNECTED', 'google_calendar_links', String(req.user.sub))
  return res.json({ message: 'Google Calendar disconnected.' })
}

/** Google sends the director back here after they allow (or refuse) access. No login header: the signed state says who. */
export async function googleCallback(req, res) {
  const back = (result) => res.redirect(`${config.frontendOrigin}/intranet/bookings?google=${result}`)
  const state = readState(req.query.state)
  if (!state) return back('expired')
  if (req.query.error || !req.query.code) return back('refused')
  const { rows } = await query("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1 AND u.status = 'active' AND r.name = ANY($2::text[])", [state.userId, STAFF_ROLES])
  if (!rows[0]) return back('refused')
  try {
    const { email } = await completeConnection(state.userId, String(req.query.code).slice(0, 2000))
    await writeAudit(state.userId, 'GOOGLE_CALENDAR_CONNECTED', 'google_calendar_links', String(state.userId), { google_email: email })
    return back('connected')
  } catch (error) {
    return back(error.code === 'scope_missing' ? 'scope' : 'failed')
  }
}
