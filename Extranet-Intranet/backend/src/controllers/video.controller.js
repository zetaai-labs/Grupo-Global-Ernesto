import { z } from 'zod'
import { canJoinMeeting, guestMeeting, issueGuestPass, readGuestPass } from '../services/meetings.js'
import { writeAudit } from '../services/audit.js'
import { livekitConfigured, issueRoomToken } from '../integrations/video/livekit.js'

const roomSchema = z.object({ room: z.string().trim().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/) })

/** Returns an SFU session when configured, or tells the client to use WebRTC mesh. */
export async function createVideoSession(req, res) {
  const parsed = roomSchema.safeParse(req.body || {})
  if (!parsed.success) return res.status(400).json({ message: 'Invalid meeting room.' })
  const { room } = parsed.data

  if (!(await canJoinMeeting(req.user, room))) {
    return res.status(403).json({ message: 'You are not invited to this meeting.' })
  }
  if (!livekitConfigured()) return res.json({ data: { mode: 'mesh' } })

  const session = issueRoomToken({ room, identity: req.user.uuid, name: req.user.name })
  await writeAudit(req.user.sub, 'VIDEO_SFU_TOKEN_ISSUED', 'video_rooms', room)
  return res.json({ data: { mode: 'sfu', ...session } })
}

// ----- Guests (no account) who open a meeting link -----
const guestSchema = z.object({ name: z.string().trim().min(2).max(60) })
const NOT_FOUND = 'This meeting link is not valid, or the meeting has ended.'

function roomParam(req) {
  const parsed = roomSchema.safeParse({ room: req.params.room })
  return parsed.success ? parsed.data.room : null
}

/** What a guest sees before asking to join: the meeting's title and time. */
export async function guestMeetingInfo(req, res) {
  const room = roomParam(req)
  const meeting = room && await guestMeeting(room)
  if (!meeting) return res.status(404).json({ message: NOT_FOUND })
  return res.json({ data: { room, title: meeting.title, starts_at: meeting.starts_at, ends_at: meeting.ends_at } })
}

/** A pass that only lets the guest ask to join this one meeting; an organiser lets them in. */
export async function createGuestPass(req, res) {
  const room = roomParam(req)
  const parsed = guestSchema.safeParse(req.body || {})
  if (!parsed.success) return res.status(400).json({ message: 'Enter your name (2 to 60 characters).' })
  if (!room || !(await guestMeeting(room))) return res.status(404).json({ message: NOT_FOUND })
  return res.json({ data: { token: issueGuestPass(room, parsed.data.name), name: parsed.data.name, room } })
}

/** Media session for a guest an organiser has admitted (LiveKit when configured, otherwise mesh). */
export async function createGuestSession(req, res) {
  const header = String(req.headers.authorization || '')
  const guest = readGuestPass(header.startsWith('Bearer ') ? header.slice(7) : '')
  // 403, not 401: a guest has no account session to end.
  if (!guest) return res.status(403).json({ message: 'Your meeting pass has expired. Open the meeting link again.' })
  if (!(await canJoinMeeting(guest, guest.room))) return res.status(403).json({ message: 'Wait until an organiser lets you in.' })
  if (!livekitConfigured()) return res.json({ data: { mode: 'mesh' } })
  return res.json({ data: { mode: 'sfu', ...issueRoomToken({ room: guest.room, identity: guest.uuid, name: guest.name }) } })
}
