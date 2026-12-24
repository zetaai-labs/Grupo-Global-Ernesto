import jwt from 'jsonwebtoken'
import { config } from '../config/env.js'
import { query } from '../config/database.js'
import { setIo } from './io.js'
import { originSecretValid } from '../middleware/cloudflare.js'
import { openMessage } from '../services/chatCrypto.service.js'
import { consentRequired } from '../services/consentRule.js'
import { randomUUID } from 'node:crypto'
import {
  CAPTION_MAX, CHAT_MAX, REACTIONS, admit, canJoinMeeting, canKnock, cleanState, cleanText, forgetMeeting,
  isMeetingHost, readGuestPass, removeFromMeeting, startedAt,
} from '../services/meetings.js'
import { writeAudit } from '../services/audit.js'
import { isStaff } from '../config/roles.js'

const MAX_PARTICIPANTS = 8

async function isMember(conversationId, userId) {
  const { rowCount } = await query(
    'SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2',
    [conversationId, userId],
  )
  return rowCount > 0
}

export function registerSockets(io) {
  setIo(io)

  // Reject sockets without a valid session JWT (purpose-scoped tokens such as MFA challenges are refused).
  io.use(async (socket, next) => {
    try {
      if (!originSecretValid(socket.handshake.headers['x-origin-secret'])) return next(new Error('Unauthorized'))
      // Meeting guests (no account): their pass only works for asking to join one meeting.
      const guest = readGuestPass(socket.handshake.auth?.token)
      if (guest) {
        socket.user = guest
        socket.data.name = guest.name
        socket.data.uuid = guest.uuid
        return next()
      }
      const claims = jwt.verify(socket.handshake.auth?.token, config.jwtSecret)
      if (claims.purpose || claims.mfa_setup) return next(new Error("Unauthorized"))

      const { rows } = await query(
        `SELECT u.id, u.uuid, u.name, u.status, u.session_version, u.privacy_version, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1`,
        [claims.sub],
      )
      if (!rows[0] || rows[0].status !== 'active' || (claims.sv ?? 0) !== rows[0].session_version) return next(new Error('Unauthorized'))
      // Same rule as the API: no live chat or calls before the privacy policy is accepted.
      if (consentRequired(rows[0].role, rows[0].privacy_version)) return next(new Error('Unauthorized'))

      socket.user = { ...claims, name: rows[0].name, role: rows[0].role }
      socket.data.name = rows[0].name
      socket.data.uuid = rows[0].uuid
      return next()
    } catch {
      return next(new Error('Unauthorized'))
    }
  })

  io.on('connection', (socket) => {
    const guest = Boolean(socket.user.guest)
    // Personal room: notifications and invitations are pushed here (members only).
    if (!guest) socket.join(`user:${socket.user.sub}`)

    // Live Sync Status: clients ping, server answers with its clock.
    socket.on('sync:ping', (ack) => {
      if (typeof ack === 'function') ack({ ok: true, serverTime: new Date().toISOString() })
    })

    socket.on('chat:join', async (conversationId) => {
      if (guest) return
      try {
        if (await isMember(conversationId, socket.user.sub)) {
          socket.join(`conversation:${conversationId}`)
        }
      } catch {
        // Ignore malformed ids.
      }
    })

    // Messages are persisted through the REST API; the socket only relays the stored row,
    // so clients cannot spoof sender names or inject messages into other conversations.
    socket.on('chat:message', async (payload) => {
      if (guest) return
      try {
        const { rows } = await query(
          `SELECT id, conversation_id, user_id, sender_name, body, created_at
           FROM messages WHERE id = $1 AND user_id = $2`,
          [payload?.id, socket.user.sub],
        )
        const message = rows[0]
        if (!message) return
        if (!(await isMember(message.conversation_id, socket.user.sub))) return
        io.to(`conversation:${message.conversation_id}`).emit('chat:message', { ...message, body: openMessage(message.body) })
      } catch {
        // Ignore malformed payloads.
      }
    })

    // ----- Video meetings (the server relays WebRTC signalling and the in-call extras) -----
    const room = () => socket.data.videoRoom
    const peerOf = (id) => {
      const target = id && io.sockets.sockets.get(id)
      return target && room() && target.data.videoRoom === room() ? target : null
    }
    const roster = async (name) => (await io.in(`video:${name}`).fetchSockets()).map((peer) => ({
      id: peer.id, uuid: peer.data.uuid, name: peer.data.name || 'Participant', host: Boolean(peer.data.host),
      ...peer.data.meet,
    }))
    const sendRoster = async (name) => {
      if (name) io.to(`video:${name}`).emit('meet:roster', await roster(name))
    }
    const requireHost = (handler) => async (payload) => {
      try {
        if (room() && socket.data.host) await handler(payload || {})
      } catch {
        // Ignore malformed requests.
      }
    }

    const leaveVideo = async () => {
      const name = room()
      if (socket.data.knocking) {
        io.to(`video:${socket.data.knocking}`).emit('meet:knock-done', { id: socket.id })
        socket.data.knocking = null
      }
      if (!name) return
      socket.to(`video:${name}`).emit('video:peer-left', { id: socket.id })
      socket.leave(`video:${name}`)
      socket.data.videoRoom = null
      socket.data.host = false
      const left = await io.in(`video:${name}`).fetchSockets()
      if (!left.length) forgetMeeting(name)
      else await sendRoster(name)
    }

    // payload: the room name, or { room, sfu, state } (sfu: media goes through LiveKit, no mesh limit).
    socket.on('video:join', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      try {
        const options = typeof payload === 'string' ? { room: payload } : payload || {}
        const name = String(options.room || '').slice(0, 64)
        if (!name || !(await canJoinMeeting(socket.user, name))) {
          return reply({ ok: false, invited: false, knock: Boolean(name) && canKnock(name), message: 'You are not invited to this meeting.' })
        }
        const existing = await io.in(`video:${name}`).fetchSockets()
        if (!options.sfu && existing.length >= MAX_PARTICIPANTS) {
          return reply({ ok: false, message: `This meeting is full (${MAX_PARTICIPANTS} participants).` })
        }
        await leaveVideo()
        socket.data.knocking = null
        socket.data.videoRoom = name
        socket.data.host = await isMeetingHost(socket.user, name)
        socket.data.meet = { ...cleanState({ ...options.state, recording: false }, { muted: false, cameraOff: false, sharing: false, captions: false }), hand: null }
        socket.join(`video:${name}`)
        socket.to(`video:${name}`).emit('video:peer-joined', { id: socket.id, name: socket.user.name })
        await sendRoster(name)
        // An organiser arriving sees who is already waiting to be let in.
        if (socket.data.host) {
          for (const waiting of (await io.fetchSockets()).filter((peer) => peer.data.knocking === name)) {
            socket.emit('meet:knock', { id: waiting.id, name: waiting.data.name || 'Guest', guest: Boolean(waiting.data.guest) })
          }
        }
        return reply({
          ok: true, host: socket.data.host, startedAt: startedAt(name),
          peers: existing.map((peer) => ({ id: peer.id, name: peer.data?.name || 'Participant' })),
        })
      } catch {
        return reply({ ok: false, message: 'Could not join the meeting.' })
      }
    })

    // Relay offer/answer/ICE only between participants of the same room.
    socket.on('video:signal', ({ to, data } = {}) => {
      peerOf(to)?.emit('video:signal', { from: socket.id, name: socket.user.name, data })
    })

    socket.on('video:leave', leaveVideo)
    socket.on('disconnect', leaveVideo)

    // Microphone / camera / screen / captions state, shown to everyone in the people list.
    socket.on('meet:state', async (input) => {
      if (!room()) return
      socket.data.meet = { ...cleanState(input, socket.data.meet, { canRecord: isStaff(socket.user.role) }), hand: socket.data.meet?.hand ?? null }
      await sendRoster(room())
    })

    socket.on('meet:hand', async ({ up } = {}) => {
      if (!room()) return
      socket.data.meet = { ...socket.data.meet, hand: up ? Date.now() : null }
      await sendRoster(room())
    })

    // Chat and reactions are relayed, never stored: they end with the meeting.
    socket.on('meet:chat', ({ text } = {}) => {
      const body = cleanText(text, CHAT_MAX)
      if (!room() || !body) return
      io.to(`video:${room()}`).emit('meet:chat', { id: randomUUID(), from: socket.id, name: socket.user.name, text: body, at: new Date().toISOString() })
    })

    socket.on('meet:react', ({ emoji } = {}) => {
      if (!room() || !REACTIONS.includes(emoji)) return
      io.to(`video:${room()}`).emit('meet:react', { id: randomUUID(), from: socket.id, name: socket.user.name, emoji })
    })

    // Captions are made in the speaker's browser (on-device speech recognition) and relayed as text.
    socket.on('meet:caption', ({ text, final } = {}) => {
      const line = cleanText(text, CAPTION_MAX)
      if (!room() || !line) return
      socket.to(`video:${room()}`).emit('meet:caption', { from: socket.id, name: socket.user.name, text: line, final: Boolean(final) })
    })

    // ----- Organiser controls -----
    socket.on('meet:mute', requireHost(({ target }) => {
      peerOf(target)?.emit('meet:muted-by-host', { by: socket.user.name })
    }))

    socket.on('meet:lower-hand', requireHost(async ({ target }) => {
      const peer = peerOf(target)
      if (!peer) return
      peer.data.meet = { ...peer.data.meet, hand: null }
      await sendRoster(room())
    }))

    socket.on('meet:remove', requireHost(async ({ target }) => {
      const peer = peerOf(target)
      if (!peer || peer.id === socket.id) return
      const name = room()
      removeFromMeeting(name, peer.user.sub)
      peer.emit('meet:removed', { by: socket.user.name })
      peer.to(`video:${name}`).emit('video:peer-left', { id: peer.id })
      peer.leave(`video:${name}`)
      peer.data.videoRoom = null
      peer.data.host = false
      await sendRoster(name)
    }))

    socket.on('meet:end', requireHost(async () => {
      const name = room()
      socket.to(`video:${name}`).emit('meet:ended', { by: socket.user.name })
      for (const peer of await io.in(`video:${name}`).fetchSockets()) {
        peer.leave(`video:${name}`)
        peer.data.videoRoom = null
        peer.data.host = false
      }
      forgetMeeting(name)
    }))

    // ----- Ask to join: people not on the invitation wait until an organiser answers -----
    socket.on('meet:knock', async (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {}
      try {
        const name = String(payload?.room || '').slice(0, 64)
        if (!name || !canKnock(name) || (guest && name !== socket.user.room)) return reply({ ok: false, message: 'You are not invited to this meeting.' })
        if (await canJoinMeeting(socket.user, name)) return reply({ ok: true, admitted: true })
        socket.data.knocking = name
        socket.data.guest = guest
        // Nobody to answer yet: the request waits and reaches the first organiser who joins.
        const hosts = (await io.in(`video:${name}`).fetchSockets()).filter((peer) => peer.data.host)
        hosts.forEach((host) => host.emit('meet:knock', { id: socket.id, name: socket.user.name, guest }))
        return reply({ ok: true, waiting: true, organiserPresent: hosts.length > 0 })
      } catch {
        return reply({ ok: false, message: 'Could not ask to join.' })
      }
    })

    socket.on('meet:answer', requireHost(async ({ target, admit: letIn }) => {
      const visitor = target && io.sockets.sockets.get(target)
      const name = room()
      if (!visitor || visitor.data.knocking !== name) return
      visitor.data.knocking = null
      if (letIn) {
        admit(name, visitor.user.sub)
        visitor.emit('meet:admitted', { room: name })
        await writeAudit(socket.user.sub, visitor.user.guest ? 'MEETING_GUEST_ADMITTED' : 'MEETING_MEMBER_ADMITTED', 'video_rooms', name, { name: visitor.user.name })
      } else {
        visitor.emit('meet:denied', { room: name })
      }
      io.to(`video:${name}`).emit('meet:knock-done', { id: visitor.id })
    }))
  })
}
