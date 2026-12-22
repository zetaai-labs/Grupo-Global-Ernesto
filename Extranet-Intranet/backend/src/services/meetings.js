import { randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { config } from '../config/env.js'
import { query } from '../config/database.js'
import { SYSTEM_ADMIN_ROLES } from '../config/roles.js'
import { canJoinRoom } from '../controllers/calendar.controller.js'

/**
 * Live state of video meetings, kept in memory while a meeting runs (one backend instance):
 * who the organiser let in after "Ask to join", and who was removed. Nothing here is stored:
 * in-call chat, reactions and captions disappear when the meeting ends.
 */

export const OPEN_ROOMS = ['intranet-meeting', 'extranet-meeting']
export const REACTIONS = ['👍', '❤️', '😂', '😮', '👏', '🎉', '🤔', '🙏']
export const CHAT_MAX = 500
export const CAPTION_MAX = 300

const rooms = new Map() // room -> { admitted: Set<userId>, removed: Set<userId>, startedAt }

function state(room) {
  if (!rooms.has(room)) rooms.set(room, { admitted: new Set(), removed: new Set(), startedAt: new Date().toISOString() })
  return rooms.get(room)
}

export function startedAt(room) {
  return state(room).startedAt
}

/** Invited (calendar, event ticket or open room) or let in by an organiser, and not removed. */
export async function canJoinMeeting(user, room) {
  const live = rooms.get(room)
  if (live?.removed.has(user.sub)) return false
  if (user.guest) return user.room === room && Boolean(live?.admitted.has(user.sub))
  if (live?.admitted.has(user.sub)) return true
  return canJoinRoom(user, room)
}

// ----- Guests: people without an account who open a meeting link -----
const GUEST_PURPOSE = 'meeting_guest'
const GUEST_HOURS = 4

/** A scheduled meeting that has not finished more than two hours ago (guests can only ask to join these). */
export async function guestMeeting(room) {
  const { rows } = await query(
    `SELECT title, starts_at, ends_at FROM calendar_events
     WHERE video_room = $1 AND COALESCE(ends_at, starts_at + interval '4 hours') > now() - interval '2 hours'
     ORDER BY starts_at DESC LIMIT 1`,
    [room],
  )
  return rows[0] || null
}

/** A pass for one meeting room: it only lets the guest ask to join; an organiser decides. */
export function issueGuestPass(room, name) {
  return jwt.sign({ purpose: GUEST_PURPOSE, room, name, gid: randomUUID() }, config.jwtSecret, { expiresIn: `${GUEST_HOURS}h` })
}

/** The guest behind a pass, or null for anything else (expired, tampered, or a normal session token). */
export function readGuestPass(token) {
  try {
    const claims = jwt.verify(String(token || ''), config.jwtSecret)
    if (claims.purpose !== GUEST_PURPOSE || !claims.gid || !claims.room) return null
    return { guest: true, sub: `guest:${claims.gid}`, uuid: `guest-${claims.gid}`, role: 'guest', name: claims.name, room: claims.room }
  } catch {
    return null
  }
}

/** "Ask to join" exists for scheduled meetings only; the open rooms follow the portal rules. */
export function canKnock(room) {
  return !OPEN_ROOMS.includes(room)
}

export function admit(room, userId) {
  const live = state(room)
  live.removed.delete(userId)
  live.admitted.add(userId)
}

export function removeFromMeeting(room, userId) {
  const live = state(room)
  live.admitted.delete(userId)
  live.removed.add(userId)
}

/** Called when the last person leaves (or the organiser ends the meeting for everyone). */
export function forgetMeeting(room) {
  rooms.delete(room)
}

/** Organisers: system administrators and whoever scheduled the meeting in the Calendar. */
export async function isMeetingHost(user, room) {
  if (user.guest) return false
  if (SYSTEM_ADMIN_ROLES.includes(user.role)) return true
  if (OPEN_ROOMS.includes(room)) return false
  const { rowCount } = await query('SELECT 1 FROM calendar_events WHERE video_room = $1 AND created_by = $2', [room, user.sub])
  return rowCount > 0
}

/** Cleans what a participant reports about their own microphone, camera, hand and captions. */
export function cleanState(input = {}, current = {}, { canRecord = false } = {}) {
  const next = { ...current }
  for (const key of ['muted', 'cameraOff', 'sharing', 'captions']) {
    if (typeof input[key] === 'boolean') next[key] = input[key]
  }
  // Only staff may record; everyone in the call sees who is recording.
  next.recording = canRecord && typeof input.recording === 'boolean' ? input.recording : Boolean(canRecord && current.recording)
  return next
}

export function cleanText(value, max) {
  const text = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  return text ? text.slice(0, max) : ''
}
