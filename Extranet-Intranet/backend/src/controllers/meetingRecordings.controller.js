import { createHmac, timingSafeEqual } from 'node:crypto'
import { z } from 'zod'
import { config } from '../config/env.js'
import { query } from '../config/database.js'
import { writeAudit } from '../services/audit.js'
import { sendStoredFile, removeStoredFiles } from '../services/storage.service.js'

/**
 * Meeting recordings (client request, 22 Dec 2026).
 * Any staff member can record a meeting and every staff member (India and Spain) can watch it.
 * Only the Super Administrator deletes a recording. Saving, watching and deleting are audited.
 * A <video> tag cannot send the login header, so watching uses a short-lived signed link.
 */

const uuid = z.string().uuid()
const fail = (res, status, message) => res.status(status).json({ message })

const uploadSchema = z.object({
  room: z.string().trim().min(1).max(64),
  title: z.string().trim().max(200).optional(),
  started_at: z.coerce.date(),
  ended_at: z.coerce.date(),
  participants: z.string().max(20000).optional(),
})

function cleanParticipants(raw) {
  try {
    const list = JSON.parse(raw || '[]')
    if (!Array.isArray(list)) return []
    return [...new Set(list.map((name) => String(name || '').replace(/\s+/g, ' ').trim().slice(0, 120)).filter(Boolean))].slice(0, 50)
  } catch {
    return []
  }
}

// ---------------------------------------------------------------- playback links
const linkKey = () => createHmac('sha256', config.jwtSecret).update('gg-meeting-recording-v1').digest()

export function signPlaybackToken(recordingId, userId, ttlSeconds = 3 * 3600) {
  const payload = Buffer.from(JSON.stringify({ r: recordingId, u: userId, e: Math.floor(Date.now() / 1000) + ttlSeconds })).toString('base64url')
  return `${payload}.${createHmac('sha256', linkKey()).update(payload).digest('base64url')}`
}

export function verifyPlaybackToken(token) {
  if (typeof token !== 'string' || token.length > 400) return null
  const [payload, mac] = token.split('.')
  if (!payload || !mac) return null
  const expected = createHmac('sha256', linkKey()).update(payload).digest()
  const given = Buffer.from(mac, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (!data.e || data.e < Date.now() / 1000 || !uuid.safeParse(data.r).success) return null
    return { recordingId: data.r, userId: data.u }
  } catch {
    return null
  }
}

// ---------------------------------------------------------------- handlers
export async function listRecordings(_req, res) {
  const { rows } = await query(
    `SELECT m.recording_id, m.room, m.title, m.started_at, m.ended_at, m.duration_seconds, m.participants,
            m.mime, m.size_bytes, m.created_at, u.name AS recorded_by_name
       FROM meeting_recordings m LEFT JOIN users u ON u.id = m.recorded_by
      ORDER BY m.created_at DESC LIMIT 500`,
  )
  return res.json({ data: rows })
}

export async function uploadRecording(req, res) {
  if (!req.file) return fail(res, 400, 'Choose a recording to upload.')
  const parsed = uploadSchema.safeParse(req.body || {})
  if (!parsed.success || parsed.data.ended_at < parsed.data.started_at) {
    await removeStoredFiles([req.file.filename])
    return fail(res, 400, 'The recording details are not valid.')
  }
  const { room, started_at: startedAt, ended_at: endedAt } = parsed.data
  const title = parsed.data.title || `Meeting ${room}`
  const duration = Math.max(0, Math.round((endedAt - startedAt) / 1000))
  const participants = cleanParticipants(parsed.data.participants)
  const mime = /mp4/i.test(req.file.mimetype) ? 'video/mp4' : 'video/webm'
  const { rows } = await query(
    `INSERT INTO meeting_recordings (recording_id, room, title, recorded_by, started_at, ended_at, duration_seconds,
                                     participants, original_name, stored_name, mime, size_bytes)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING recording_id, room, title, started_at, ended_at, duration_seconds, participants, mime, size_bytes, created_at`,
    [room, title, req.user.sub, startedAt, endedAt, duration, JSON.stringify(participants),
      String(req.file.originalname || 'recording').slice(0, 255), req.file.filename, mime, req.file.size || 0],
  )
  await writeAudit(req.user.sub, 'MEETING_RECORDING_SAVED', 'meeting_recordings', rows[0].recording_id, { room, title, duration_seconds: duration })
  return res.status(201).json({ data: { ...rows[0], recorded_by_name: req.user.name } })
}

/** A short-lived link the video player can open. Each open is audited. */
export async function playbackLink(req, res) {
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid recording.')
  const { rows } = await query('SELECT recording_id, title, room FROM meeting_recordings WHERE recording_id = $1', [req.params.id])
  if (!rows[0]) return fail(res, 404, 'Recording not found.')
  await writeAudit(req.user.sub, 'MEETING_RECORDING_VIEWED', 'meeting_recordings', rows[0].recording_id, { title: rows[0].title, room: rows[0].room })
  return res.json({ data: { url: `/meeting-recordings/play/${signPlaybackToken(rows[0].recording_id, req.user.sub)}` } })
}

/** Streams the video for a signed link (no login header needed). */
export async function playRecording(req, res) {
  const claims = verifyPlaybackToken(req.params.token)
  if (!claims) return fail(res, 403, 'This link has expired. Open the recording again.')
  const { rows } = await query('SELECT stored_name, original_name, mime FROM meeting_recordings WHERE recording_id = $1', [claims.recordingId])
  if (!rows[0]) return fail(res, 404, 'Recording not found.')
  res.setHeader('Cache-Control', 'private, no-store')
  const sent = await sendStoredFile(res, rows[0].stored_name, rows[0].original_name, rows[0].mime, { inline: true })
  if (!sent) return fail(res, 404, 'The video file is missing from storage.')
  return undefined
}

export async function deleteRecording(req, res) {
  if (req.user.role !== 'admin') return fail(res, 403, 'Only the Super Administrator can delete a recording.')
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid recording.')
  const { rows } = await query('DELETE FROM meeting_recordings WHERE recording_id = $1 RETURNING title, room, stored_name', [req.params.id])
  if (!rows[0]) return fail(res, 404, 'Recording not found.')
  await removeStoredFiles([rows[0].stored_name])
  await writeAudit(req.user.sub, 'MEETING_RECORDING_DELETED', 'meeting_recordings', req.params.id, { title: rows[0].title, room: rows[0].room })
  return res.json({ message: 'Recording deleted.' })
}
