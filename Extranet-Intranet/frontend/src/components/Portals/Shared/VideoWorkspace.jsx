import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { io } from 'socket.io-client'
import {
  Captions, CaptionsOff, CircleDot, EllipsisVertical, Hand, Info, Maximize, MessageSquare, Mic, MicOff, PhoneOff,
  PictureInPicture2, ScreenShare, ScreenShareOff, Settings, Smile, Users, Video, VideoOff,
} from 'lucide-react'
import api from '../../../api/client'
import { getToken, getUser } from '../../../api/auth'
import { SOCKET_URL } from '../../../api/socket'
import { useLanguage, useT } from '../../../i18n'
import { translateServer } from '../../../i18n/serverMessages'
import MeetingTile from './meeting/MeetingTile'
import MeetingPanel, { DeviceSettings } from './meeting/MeetingPanel'
import { captionSupport, installCaptions, useCaptions, useElapsed } from './meeting/hooks'
import { recordingSupported, useMeetingRecorder } from './meeting/useMeetingRecorder'
import { backgroundTurnedOffAfterCrash, saveBackground, savedBackground, streamWithBackground, withBackground } from './meeting/virtualBackground'
import './VideoWorkspace.css'
import { noticeClass, ok } from '../../../utils/notice'

// STUN works on open networks; corporate/NAT networks need a TURN relay (VITE_TURN_*).
const ICE_SERVERS = [
  { urls: import.meta.env.VITE_STUN_URL || 'stun:stun.l.google.com:19302' },
  ...(import.meta.env.VITE_TURN_URL
    ? [{
        urls: import.meta.env.VITE_TURN_URL.split(',').map((url) => url.trim()),
        username: import.meta.env.VITE_TURN_USERNAME,
        credential: import.meta.env.VITE_TURN_CREDENTIAL,
      }]
    : []),
]
const REACTIONS = ['👍', '❤️', '😂', '😮', '👏', '🎉', '🤔', '🙏']
const STAFF_ROLES = ['admin', 'tech_admin', 'hr', 'finance', 'manager', 'employee']
const END_MESSAGES = {
  left: 'You left the meeting.',
  removed: 'An organiser removed you from the meeting.',
  ended: 'The organiser ended the meeting for everyone.',
  denied: 'An organiser declined your request to join.',
}

function mediaConstraints(selected, noiseReduction) {
  return {
    audio: { deviceId: selected.audioinput ? { exact: selected.audioinput } : undefined, echoCancellation: true, noiseSuppression: noiseReduction },
    video: { deviceId: selected.videoinput ? { exact: selected.videoinput } : undefined, width: { ideal: 1280 }, height: { ideal: 720 } },
  }
}

/** Camera and microphone if possible, otherwise whichever one works, otherwise nothing. */
async function openMedia(selected, noiseReduction) {
  const { audio, video } = mediaConstraints(selected, noiseReduction)
  for (const request of [{ audio, video }, { audio }, { video }]) {
    try {
      return await navigator.mediaDevices.getUserMedia(request)
    } catch {
      // Try the next combination.
    }
  }
  return null
}

/** Round control button with an optional counter (people waiting, unread messages). */
function RoundButton({ label, onClick, icon, off = false, active = false, danger = false, badge = 0, disabled = false }) {
  return (
    <button type="button" className={['meet-round', off && 'meet-round--off', active && 'meet-round--active', danger && 'meet-round--danger'].filter(Boolean).join(' ')}
      onClick={onClick} title={label} aria-label={label} aria-pressed={active || undefined} disabled={disabled}>
      {icon}
      {badge > 0 && <span className="meet-round-badge">{badge > 99 ? '99+' : badge}</span>}
    </button>
  )
}

function gridClass(count) {
  if (count <= 1) return 'meet-grid--1'
  if (count === 2) return 'meet-grid--2'
  if (count <= 4) return 'meet-grid--4'
  if (count <= 6) return 'meet-grid--6'
  if (count <= 9) return 'meet-grid--9'
  return 'meet-grid--many'
}

/**
 * Group video meeting: a preview screen before joining, then the call with chat, people list,
 * raised hands, reactions, captions, screen sharing and organiser controls. Media goes through
 * the LiveKit SFU when the server provides a session, otherwise WebRTC mesh for up to 8 people.
 * The room comes from ?room= (calendar meeting links) or defaults to the portal's open room.
 */
/** The video tiles of the call: me first, then everyone else (also used by the recorder). */
function buildTiles({ mode, screenStream, localStream, camOn, micOn, myName, mine, peers, roster }) {
  const personFor = (tileId) => (mode === 'sfu'
    ? roster.find((person) => person.uuid === tileId.split(':')[0])
    : roster.find((person) => person.id === tileId)) || {}
  return [
    {
      id: 'me', name: myName, local: true, person: mine, muted: !micOn,
      stream: mode === 'mesh' && screenStream ? screenStream : localStream,
      cameraOff: !camOn && !(mode === 'mesh' && screenStream), screen: Boolean(mode === 'mesh' && screenStream),
    },
    ...(mode === 'sfu' && screenStream ? [{ id: 'me:screen', name: myName, local: true, person: {}, stream: screenStream, screen: true }] : []),
    ...peers.map((peer) => {
      const person = personFor(peer.id)
      const screen = peer.id.endsWith(':screen') || (mode === 'mesh' && Boolean(person.sharing))
      const own = !peer.id.endsWith(':screen')
      return {
        id: peer.id, name: person.name || peer.name, stream: peer.stream, screen,
        person: own ? person : {}, muted: own && Boolean(person.muted), cameraOff: own && !screen && Boolean(person.cameraOff),
      }
    }),
  ]
}

function VideoWorkspace({ portal = 'intranet', guestRoom = '' }) {
  // Guest mode: someone without an account opened a meeting link (/meet/<room>).
  const guestMode = Boolean(guestRoom)
  const t = useT()
  const language = useLanguage()
  const [searchParams] = useSearchParams()
  const defaultRoom = portal === 'intranet' ? 'intranet-meeting' : 'extranet-meeting'
  const room = guestRoom || searchParams.get('room') || defaultRoom
  const [authToken, setAuthToken] = useState(() => (guestMode ? '' : getToken()))
  const [guestName, setGuestName] = useState('')
  const [meetingInfo, setMeetingInfo] = useState(null) // guests: title and time of the meeting
  const myName = guestMode ? guestName.trim() || t('Guest') : getUser()?.name || t('You')
  const meetingLink = `${window.location.origin}/meet/${encodeURIComponent(room)}`

  const [stage, setStage] = useState('lobby') // lobby | waiting | call | left | removed | ended | denied
  const [localStream, setLocalStream] = useState(null)
  const [screenStream, setScreenStream] = useState(null)
  const [micOn, setMicOn] = useState(true)
  const [camOn, setCamOn] = useState(true)
  const [devices, setDevices] = useState([])
  const [selected, setSelected] = useState({ audioinput: '', videoinput: '', audiooutput: '' })
  const [noiseReduction, setNoiseReduction] = useState(true)
  // Grupo Global corporate background by default, for everyone (staff and interview guests).
  const [background, setBackground] = useState(savedBackground)
  const backgroundRef = useRef(background)
  const [mediaError, setMediaError] = useState('')
  const [notInvited, setNotInvited] = useState(null) // null | { knock }
  const [busy, setBusy] = useState(false)
  const [showDevices, setShowDevices] = useState(false)

  const [peers, setPeers] = useState([]) // media tiles: [{ id, name, stream }]
  const [mode, setMode] = useState('mesh')
  const [roster, setRoster] = useState([]) // people list from the server
  const [me, setMe] = useState('')
  const [host, setHost] = useState(false)
  const [startedAt, setStartedAt] = useState(null)
  const [panel, setPanel] = useState(null)
  const [messages, setMessages] = useState([])
  const [unread, setUnread] = useState(0)
  const [knocks, setKnocks] = useState([])
  const [reactions, setReactions] = useState([])
  const [captionsOn, setCaptionsOn] = useState(false)
  const [canCaption, setCanCaption] = useState(false)
  const [captions, setCaptions] = useState({}) // speaker -> { name, text, at }
  const [pinned, setPinned] = useState(null)
  const [menu, setMenu] = useState(null) // 'reactions' | 'more' | 'leave'
  const [notice, setNotice] = useState(() => (backgroundTurnedOffAfterCrash()
    ? 'The meeting page closed unexpectedly last time, so the virtual background was turned off on this device. You can turn it back on in Settings.'
    : ''))

  const socketRef = useRef(null)
  const streamRef = useRef(null)
  const screenRef = useRef(null)
  const peersRef = useRef(new Map()) // socketId -> { pc, name }
  const sfuRef = useRef(null) // { room, Track, streams, publications }
  const modeRef = useRef('mesh')
  const stageRef = useRef('lobby')
  const panelRef = useRef(null)
  const actionsRef = useRef({ t: (text) => text })
  const callRef = useRef(null)
  const stageElRef = useRef(null)
  const lastCaptionRef = useRef(0)
  const elapsed = useElapsed(stage === 'call' ? startedAt : null)

  const go = useCallback((next) => {
    stageRef.current = next
    setStage(next)
  }, [])

  // ----- Camera and microphone -----
  const refreshDevices = useCallback(async () => {
    try {
      setDevices(await navigator.mediaDevices.enumerateDevices())
    } catch {
      setDevices([])
    }
  }, [])

  const stopLocalMedia = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    setLocalStream(null)
  }, [])

  // The preview starts on the lobby screen, as soon as the page opens.
  useEffect(() => {
    if (stage !== 'lobby' || streamRef.current) return undefined
    let cancelled = false
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('This browser cannot use a camera or microphone.')
        return
      }
      const camera = await openMedia({}, true)
      const stream = camera && streamWithBackground(camera, backgroundRef.current)
      if (cancelled) {
        stream?.getTracks().forEach((track) => track.stop())
        return
      }
      if (!stream) {
        setMediaError('Camera or microphone access was denied. You can still join and follow the meeting.')
        setMicOn(false)
        setCamOn(false)
        return
      }
      setMediaError('')
      streamRef.current = stream
      setLocalStream(stream)
      if (!stream.getAudioTracks().length) setMicOn(false)
      if (!stream.getVideoTracks().length) setCamOn(false)
      await refreshDevices()
    }
    start()
    return () => {
      cancelled = true
    }
  }, [stage, refreshDevices])

  useEffect(() => () => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    screenRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  const sendState = (patch) => {
    if (stageRef.current === 'call') socketRef.current?.emit('meet:state', patch)
  }

  const setMic = (on) => {
    const publication = sfuRef.current?.publications.audio
    if (publication) (on ? publication.unmute() : publication.mute())
    streamRef.current?.getAudioTracks().forEach((track) => { track.enabled = on })
    setMicOn(on)
    sendState({ muted: !on })
  }

  const toggleMic = () => {
    if (!streamRef.current?.getAudioTracks().length) return setNotice('No microphone is available.')
    return setMic(!micOn)
  }

  const toggleCamera = () => {
    if (!streamRef.current?.getVideoTracks().length) return setNotice('No camera is available.')
    const next = !camOn
    const publication = sfuRef.current?.publications.video
    if (publication) (next ? publication.unmute() : publication.mute())
    streamRef.current.getVideoTracks().forEach((track) => { track.enabled = next })
    setCamOn(next)
    sendState({ cameraOff: !next })
    return undefined
  }

  /** Swaps the microphone or camera for a different device, for everyone in the call. */
  const changeDevice = async (kind, deviceId, backgroundMode = backgroundRef.current) => {
    setSelected((current) => ({ ...current, [kind]: deviceId }))
    if (kind === 'audiooutput') return
    const audio = kind === 'audioinput'
    let fresh
    try {
      const { audio: audioRequest, video: videoRequest } = mediaConstraints({ [kind]: deviceId }, noiseReduction)
      fresh = await navigator.mediaDevices.getUserMedia(audio ? { audio: audioRequest } : { video: videoRequest })
    } catch {
      setNotice('That device could not be used.')
      return
    }
    const track = audio ? fresh.getAudioTracks()[0] : withBackground(fresh.getVideoTracks()[0], backgroundMode)
    track.enabled = audio ? micOn : camOn
    const stream = streamRef.current || new MediaStream()
    const old = audio ? stream.getAudioTracks()[0] : stream.getVideoTracks()[0]
    if (old) {
      stream.removeTrack(old)
      old.stop()
    }
    stream.addTrack(track)
    streamRef.current = stream
    setLocalStream(new MediaStream(stream.getTracks()))
    if (audio || !screenRef.current) {
      peersRef.current.forEach(({ pc }) => pc.getSenders().find((sender) => sender.track?.kind === track.kind)?.replaceTrack(track))
    }
    const publication = sfuRef.current?.publications[audio ? 'audio' : 'video']
    try {
      await publication?.track?.replaceTrack(track)
    } catch {
      setNotice('That device could not be used.')
    }
  }

  /** Grupo Global image, blurred room or the plain camera; the camera restarts with the new choice. */
  const changeBackground = async (mode) => {
    setBackground(mode)
    backgroundRef.current = mode
    saveBackground(mode)
    if (streamRef.current?.getVideoTracks().length) await changeDevice('videoinput', selected.videoinput, mode)
  }

  const changeNoiseReduction = (on) => {
    setNoiseReduction(on)
    streamRef.current?.getAudioTracks().forEach((track) => track.applyConstraints({ noiseSuppression: on }).catch(() => {}))
  }

  // ----- WebRTC mesh -----
  const upsertPeer = useCallback((id, patch) => {
    setPeers((current) => {
      const found = current.find((peer) => peer.id === id)
      return found
        ? current.map((peer) => (peer.id === id ? { ...peer, ...patch } : peer))
        : [...current, { id, name: 'Participant', stream: null, ...patch }]
    })
  }, [])

  const removePeer = useCallback((id) => {
    peersRef.current.get(id)?.pc.close()
    peersRef.current.delete(id)
    setPeers((current) => current.filter((peer) => peer.id !== id))
  }, [])

  const connectionFor = useCallback((id, name) => {
    const existing = peersRef.current.get(id)
    if (existing) return existing.pc
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS })
    peersRef.current.set(id, { pc, name })
    upsertPeer(id, { name: name || 'Participant' })
    const stream = streamRef.current
    stream?.getAudioTracks().forEach((track) => pc.addTrack(track, stream))
    const video = screenRef.current?.getVideoTracks()[0] || stream?.getVideoTracks()[0]
    if (video) pc.addTrack(video, stream || screenRef.current)
    pc.onicecandidate = (event) => {
      if (event.candidate) socketRef.current?.emit('video:signal', { to: id, data: { type: 'ice', candidate: event.candidate } })
    }
    pc.ontrack = (event) => upsertPeer(id, { stream: event.streams[0] })
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState)) removePeer(id)
    }
    return pc
  }, [removePeer, upsertPeer])

  /** Ends this browser's part of the call and shows the end screen (`next`). */
  const finishCall = useCallback((next) => {
    const sfu = sfuRef.current
    sfuRef.current = null
    sfu?.room.disconnect()
    peersRef.current.forEach(({ pc }) => pc.close())
    peersRef.current.clear()
    screenRef.current?.getTracks().forEach((track) => track.stop())
    screenRef.current = null
    setScreenStream(null)
    stopLocalMedia()
    setPeers([])
    setRoster([])
    setKnocks([])
    setMessages([])
    setUnread(0)
    setCaptions({})
    setReactions([])
    setPinned(null)
    setPanel(null)
    panelRef.current = null
    setMenu(null)
    setHost(false)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    go(next)
  }, [go, setMenu, stopLocalMedia])

  // ----- Socket: signalling and the in-call extras -----
  useEffect(() => {
    const token = authToken
    if (!token) return undefined
    const socket = io(SOCKET_URL, { auth: { token } })
    socket.on('connect', () => actionsRef.current.onConnect?.())
    socketRef.current = socket
    const peerMap = peersRef.current
    socket.on('connect_error', () => {
      setBusy(false)
      setNotice('Meeting server unavailable.')
    })

    // Existing participants wait; the newcomer sends them offers (mesh only).
    socket.on('video:peer-joined', ({ id, name }) => {
      if (modeRef.current === 'mesh') upsertPeer(id, { name })
    })
    socket.on('video:peer-left', ({ id }) => {
      if (modeRef.current === 'mesh') removePeer(id)
      setCaptions((current) => Object.fromEntries(Object.entries(current).filter(([key]) => key !== id)))
    })
    socket.on('video:signal', async ({ from, name, data }) => {
      if (modeRef.current !== 'mesh') return
      try {
        if (data.type === 'offer') {
          const pc = connectionFor(from, name)
          await pc.setRemoteDescription(data.sdp)
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          socket.emit('video:signal', { to: from, data: { type: 'answer', sdp: answer } })
        } else if (data.type === 'answer') {
          await peersRef.current.get(from)?.pc.setRemoteDescription(data.sdp)
        } else if (data.type === 'ice') {
          await peersRef.current.get(from)?.pc.addIceCandidate(data.candidate)
        }
      } catch {
        setNotice('A participant could not be connected. Calls across office networks may need a TURN server.')
      }
    })

    socket.on('meet:roster', (list) => setRoster(Array.isArray(list) ? list : []))
    socket.on('meet:chat', (message) => {
      setMessages((current) => [...current.slice(-199), message])
      if (panelRef.current !== 'chat') setUnread((count) => count + 1)
    })
    socket.on('meet:react', (reaction) => {
      setReactions((current) => [...current.slice(-11), reaction])
      setTimeout(() => setReactions((current) => current.filter((item) => item.id !== reaction.id)), 4000)
    })
    socket.on('meet:caption', ({ from, name, text }) => {
      setCaptions((current) => ({ ...current, [from]: { name, text, at: Date.now() } }))
    })
    socket.on('meet:muted-by-host', ({ by }) => {
      actionsRef.current.muteSelf?.()
      setNotice(actionsRef.current.t('{name} muted your microphone.', { name: by }))
    })
    socket.on('meet:removed', () => finishCall('removed'))
    socket.on('meet:ended', () => finishCall('ended'))
    socket.on('meet:knock', (knock) => {
      setKnocks((current) => [...current.filter((item) => item.id !== knock.id), knock])
      setNotice(actionsRef.current.t('{name} is asking to join.', { name: knock.name }))
    })
    socket.on('meet:knock-done', ({ id }) => setKnocks((current) => current.filter((item) => item.id !== id)))
    socket.on('meet:admitted', () => actionsRef.current.join?.())
    socket.on('meet:denied', () => finishCall('denied'))

    // Leaving the page closes the connections quietly (the screen is gone, so no end screen).
    return () => {
      socket.emit('video:leave')
      const sfu = sfuRef.current
      sfuRef.current = null
      sfu?.room.disconnect()
      peerMap.forEach(({ pc }) => pc.close())
      peerMap.clear()
      socket.disconnect()
      socketRef.current = null
    }
  }, [authToken, connectionFor, finishCall, removePeer, upsertPeer])

  // Guests: the meeting's title and time, or a clear message when the link is not valid.
  useEffect(() => {
    if (!guestMode) return
    api.get(`/public/meetings/${encodeURIComponent(room)}`)
      .then((response) => setMeetingInfo(response.data.data))
      .catch((error) => setMeetingInfo({ invalid: true, message: error.response?.data?.message || 'This meeting link is not valid, or the meeting has ended.' }))
  }, [guestMode, room])

  // ----- Joining -----
  const joinSfu = async (session, stream) => {
    const { Room, RoomEvent, Track } = await import('livekit-client')
    const lkRoom = new Room({ adaptiveStream: true, dynacast: true })
    const sfu = { room: lkRoom, Track, streams: new Map(), publications: {} }
    sfuRef.current = sfu

    const tile = (id, name, tracks) => {
      if (!tracks.length) {
        sfu.streams.delete(id)
        return null
      }
      const media = sfu.streams.get(id) || new MediaStream()
      sfu.streams.set(id, media)
      media.getTracks().filter((track) => !tracks.includes(track)).forEach((track) => media.removeTrack(track))
      tracks.filter((track) => !media.getTracks().includes(track)).forEach((track) => media.addTrack(track))
      return { id, name, stream: media }
    }
    const refresh = () => {
      if (sfuRef.current !== sfu) return
      const next = []
      lkRoom.remoteParticipants.forEach((participant) => {
        const published = [...participant.trackPublications.values()].filter((item) => item.isSubscribed && item.track)
        const of = (screen) => published
          .filter((item) => [Track.Source.ScreenShare, Track.Source.ScreenShareAudio].includes(item.source) === screen)
          .map((item) => item.track.mediaStreamTrack)
        const name = participant.name || 'Participant'
        next.push(tile(participant.identity, name, of(false)) || { id: participant.identity, name, stream: null })
        const screen = tile(`${participant.identity}:screen`, name, of(true))
        if (screen) next.push(screen)
      })
      setPeers(next)
    }
    for (const event of [RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed]) {
      lkRoom.on(event, refresh)
    }
    lkRoom.on(RoomEvent.Reconnecting, () => setNotice('Connection lost. Reconnecting…'))
    lkRoom.on(RoomEvent.Reconnected, () => setNotice(ok('Reconnected.')))
    lkRoom.on(RoomEvent.Disconnected, () => {
      if (sfuRef.current !== sfu) return
      socketRef.current?.emit('video:leave')
      finishCall('left')
      setNotice('You were disconnected from the meeting.')
    })

    await lkRoom.connect(session.url, session.token)
    const [audio] = stream.getAudioTracks()
    const [video] = stream.getVideoTracks()
    if (audio) sfu.publications.audio = await lkRoom.localParticipant.publishTrack(audio, { source: Track.Source.Microphone })
    if (video) sfu.publications.video = await lkRoom.localParticipant.publishTrack(video, { source: Track.Source.Camera })
    if (audio && !micOn) await sfu.publications.audio.mute()
    if (video && !camOn) await sfu.publications.video.mute()
    refresh()
  }

  const join = async () => {
    setBusy(true)
    setNotice('')
    setNotInvited(null)
    let session = { mode: 'mesh' }
    try {
      session = guestMode
        ? (await api.post('/public/meetings/session', {}, { headers: { Authorization: `Bearer ${authToken}` } })).data.data
        : (await api.post('/video/session', { room })).data.data
    } catch (error) {
      if (error.response?.status === 403) {
        setBusy(false)
        if (guestMode) setNotice(error.response.data?.message || 'Wait until an organiser lets you in.')
        else setNotInvited({ knock: room !== defaultRoom })
        if (stageRef.current === 'waiting') go('lobby')
        return
      }
    }
    if (!streamRef.current) {
      const camera = await openMedia(selected, noiseReduction)
      const stream = camera && streamWithBackground(camera, backgroundRef.current)
      if (stream) {
        stream.getAudioTracks().forEach((track) => { track.enabled = micOn })
        stream.getVideoTracks().forEach((track) => { track.enabled = camOn })
        streamRef.current = stream
        setLocalStream(stream)
      }
    }
    const stream = streamRef.current || new MediaStream()
    const sfu = session.mode === 'sfu'
    if (sfu) {
      try {
        await joinSfu(session, stream)
      } catch {
        // No silent fallback: mesh users would end up in a separate call from SFU users.
        sfuRef.current?.room.disconnect()
        sfuRef.current = null
        setBusy(false)
        setNotice('The meeting server could not be reached. Please try again.')
        return
      }
    }
    modeRef.current = sfu ? 'sfu' : 'mesh'
    setMode(modeRef.current)
    const state = { muted: !micOn || !stream.getAudioTracks().length, cameraOff: !camOn || !stream.getVideoTracks().length, captions: captionsOn }
    socketRef.current?.emit('video:join', { room, sfu, state }, async (reply) => {
      setBusy(false)
      if (!reply?.ok) {
        sfuRef.current?.room.disconnect()
        sfuRef.current = null
        if (reply?.invited === false) {
          setNotInvited({ knock: Boolean(reply.knock) })
          if (stageRef.current === 'waiting') go('lobby')
        } else {
          setNotice(reply?.message || 'Could not join the meeting.')
        }
        return
      }
      setMe(socketRef.current?.id || '')
      setHost(Boolean(reply.host))
      setStartedAt(reply.startedAt)
      go('call')
      setNotice(reply.peers.length ? t('Joined — {count} other participant(s) in the room.', { count: reply.peers.length }) : 'Joined — waiting for others to join.')
      captionSupport(language).then((support) => setCanCaption(support === 'available'))
      if (modeRef.current !== 'mesh') return
      for (const peer of reply.peers) {
        const pc = connectionFor(peer.id, peer.name)
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        socketRef.current?.emit('video:signal', { to: peer.id, data: { type: 'offer', sdp: offer } })
      }
    })
  }

  const sendKnock = () => {
    socketRef.current?.emit('meet:knock', { room }, (reply) => {
      setBusy(false)
      if (reply?.admitted) return join()
      if (!reply?.ok) return setNotice(reply?.message || 'Could not ask to join.')
      setNotice(reply.organiserPresent ? '' : 'The organiser has not joined yet. Your request will reach them as soon as they do.')
      return go('waiting')
    })
  }

  const askToJoin = async () => {
    setBusy(true)
    setNotice('')
    if (!guestMode || authToken) return sendKnock()
    // Guests first get a pass for this meeting; the request goes out once connected.
    try {
      const pass = (await api.post(`/public/meetings/${encodeURIComponent(room)}/guest`, { name: guestName })).data.data
      actionsRef.current.knockOnConnect = true
      setAuthToken(pass.token)
    } catch (error) {
      setBusy(false)
      setNotice(error.response?.data?.message || 'Could not ask to join.')
    }
    return undefined
  }

  const cancelAsk = () => {
    socketRef.current?.emit('video:leave')
    go('lobby')
  }

  const leave = () => {
    socketRef.current?.emit('video:leave')
    finishCall('left')
  }

  const endForEveryone = () => {
    if (!window.confirm(t('End the meeting for everyone?'))) return
    socketRef.current?.emit('meet:end')
    finishCall('left')
  }

  const rejoin = () => {
    setNotice('')
    setNotInvited(null)
    go('lobby')
  }

  // ----- Screen sharing -----
  const replaceVideoTrack = (track) => {
    peersRef.current.forEach(({ pc }) => {
      const sender = pc.getSenders().find((item) => item.track?.kind === 'video')
      sender?.replaceTrack(track)
    })
  }

  const stopSharing = () => {
    const sfu = sfuRef.current
    if (sfu?.publications.screen?.track) {
      sfu.room.localParticipant.unpublishTrack(sfu.publications.screen.track)
      sfu.publications.screen = null
    }
    screenRef.current?.getTracks().forEach((track) => track.stop())
    screenRef.current = null
    setScreenStream(null)
    replaceVideoTrack(streamRef.current?.getVideoTracks()[0] || null)
    sendState({ sharing: false })
  }

  const toggleShare = async () => {
    if (screenRef.current) return stopSharing()
    if (!navigator.mediaDevices?.getDisplayMedia) return setNotice('This browser cannot share the screen.')
    if (modeRef.current === 'mesh' && !streamRef.current?.getVideoTracks().length && peersRef.current.size) {
      return setNotice('Turn on a camera before presenting in this meeting.')
    }
    try {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: true })
      screenRef.current = screen
      setScreenStream(screen)
      const [track] = screen.getVideoTracks()
      track.onended = stopSharing
      const sfu = sfuRef.current
      if (sfu) sfu.publications.screen = await sfu.room.localParticipant.publishTrack(track, { source: sfu.Track.Source.ScreenShare })
      else replaceVideoTrack(track)
      sendState({ sharing: true })
    } catch {
      setNotice('Screen sharing was cancelled.')
    }
    return undefined
  }

  // ----- Hands, reactions, chat, captions -----
  const mine = roster.find((person) => person.id === me) || {}
  const toggleHand = () => socketRef.current?.emit('meet:hand', { up: !mine.hand })
  const lowerHand = (id) => (id === me ? socketRef.current?.emit('meet:hand', { up: false }) : socketRef.current?.emit('meet:lower-hand', { target: id }))
  const react = (emoji) => {
    socketRef.current?.emit('meet:react', { emoji })
    setMenu(null)
  }
  const sendChat = (text) => socketRef.current?.emit('meet:chat', { text })

  const toggleCaptions = async () => {
    const next = !captionsOn
    setCaptionsOn(next)
    sendState({ captions: next })
    if (!next) return setCaptions({})
    const support = await captionSupport(language)
    if (support === 'downloadable') {
      setNotice('Preparing captions for your language…')
      const ready = await installCaptions(language)
      setCanCaption(ready)
      setNotice(ready ? '' : 'Your speech cannot be captioned in this browser. You will still see captions from others.')
    } else if (support === 'unavailable') {
      setCanCaption(false)
      setNotice('Your speech cannot be captioned in this browser. You will still see captions from others.')
    } else {
      setCanCaption(true)
    }
    return undefined
  }

  // I transcribe my own speech while my microphone is on and someone (me included) wants captions.
  const captionsWanted = captionsOn || roster.some((person) => person.id !== me && person.captions)
  useCaptions({
    active: stage === 'call' && micOn && canCaption && captionsWanted,
    language,
    onText: (text, final) => {
      if (captionsOn) setCaptions((current) => ({ ...current, me: { name: t('You'), text, at: Date.now() } }))
      const now = Date.now()
      if (!final && now - lastCaptionRef.current < 300) return
      lastCaptionRef.current = now
      socketRef.current?.emit('meet:caption', { text, final })
    },
  })

  // Captions fade out a few seconds after the person stops talking.
  useEffect(() => {
    if (!captionsOn) return undefined
    const timer = setInterval(() => {
      const cutoff = Date.now() - 5000
      setCaptions((current) => {
        const kept = Object.entries(current).filter(([, line]) => line.at > cutoff)
        return kept.length === Object.keys(current).length ? current : Object.fromEntries(kept)
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [captionsOn])

  // ----- Recording: staff only; everyone in the call sees the red "Recording" sign -----
  const recordSourcesRef = useRef({ tiles: [], audio: [] })
  const recordMetaRef = useRef({ room })
  const participantsRef = useRef(new Set())
  const recorder = useMeetingRecorder(recordSourcesRef, recordMetaRef)
  const { recording, stop: stopRecording, result: recordResult } = recorder
  const canRecord = !guestMode && STAFF_ROLES.includes(getUser()?.role) && recordingSupported()
  useEffect(() => {
    recordSourcesRef.current = {
      tiles: buildTiles({ mode, screenStream, localStream, camOn, micOn, myName, mine, peers, roster }),
      audio: [streamRef.current, ...peers.map((peer) => peer.stream)].filter(Boolean),
    }
    if (recording) roster.forEach((person) => participantsRef.current.add(person.name))
    recordMetaRef.current = {
      room,
      title: room !== defaultRoom ? `${t('Scheduled meeting')} · ${room}` : portal === 'intranet' ? t('Internal Meeting Room') : t('Partner Meeting Room'),
      participants: [...participantsRef.current],
    }
  })
  // Leaving the call stops the recording and saves it.
  useEffect(() => {
    if (stage !== 'call' && recording) stopRecording()
  }, [stage, recording, stopRecording])
  useEffect(() => {
    if (recordResult) setNotice(recordResult.ok ? ok(recordResult.message) : recordResult.message)
  }, [recordResult])
  const toggleRecording = async () => {
    setMenu(null)
    if (recording) {
      stopRecording()
      sendState({ recording: false })
      return
    }
    if (!window.confirm(t('Start recording? Everyone in the meeting will see that it is being recorded, and all staff can watch it in Meeting recordings.'))) return
    participantsRef.current = new Set(roster.map((person) => person.name))
    if (await recorder.start()) sendState({ recording: true })
    else setNotice('This browser cannot record meetings. Use Chrome, Edge or Firefox on a computer.')
  }
  const recordingNames = roster.filter((person) => person.recording).map((person) => (person.id === me ? t('You') : person.name))

  // ----- Organiser controls -----
  const answerKnock = (id, letIn) => {
    socketRef.current?.emit('meet:answer', { target: id, admit: letIn })
    setNotice('')
  }
  const muteOther = (id) => socketRef.current?.emit('meet:mute', { target: id })
  const removeOther = (person) => {
    if (window.confirm(t('Remove {name} from the meeting?', { name: person.name }))) socketRef.current?.emit('meet:remove', { target: person.id })
  }

  // ----- View -----
  const openPanel = (name) => {
    const next = panel === name ? null : name
    setPanel(next)
    panelRef.current = next
    if (next === 'chat') setUnread(0)
  }

  const toggleFullscreen = () => {
    setMenu(null)
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
    else callRef.current?.requestFullscreen?.().catch(() => setNotice('Full screen is not available here.'))
  }

  const pictureInPicture = async () => {
    setMenu(null)
    const area = stageElRef.current
    const video = area?.querySelector('.meet-tile--big:not(.meet-tile--mirror) video:not(.meet-tile-hidden)')
      || area?.querySelector('.meet-tile--speaking:not(.meet-tile--mirror) video:not(.meet-tile-hidden)')
      || area?.querySelector('.meet-tile:not(.meet-tile--mirror) video:not(.meet-tile-hidden)')
    try {
      if (!video?.requestPictureInPicture) throw new Error('unsupported')
      await video.requestPictureInPicture()
    } catch {
      setNotice('Picture-in-picture needs another person with their camera on, in a browser that supports it.')
    }
  }

  const copyLink = async () => {
    const url = meetingLink
    try {
      await navigator.clipboard.writeText(url)
      setNotice(ok('Meeting link copied. Anyone with the link can ask to join; an organiser lets them in.'))
    } catch {
      setNotice(ok(url))
    }
  }

  // Ctrl/⌘ + D: microphone, Ctrl/⌘ + E: camera (while in the call).
  useEffect(() => {
    actionsRef.current = {
      ...actionsRef.current, t, join, muteSelf: () => setMic(false), toggleMic, toggleCamera,
      onConnect: () => {
        if (!actionsRef.current.knockOnConnect) return
        actionsRef.current.knockOnConnect = false
        sendKnock()
      },
    }
  })
  useEffect(() => {
    if (stage !== 'call') return undefined
    const onKey = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return
      const key = event.key.toLowerCase()
      if (key === 'd') {
        event.preventDefault()
        actionsRef.current.toggleMic?.()
      } else if (key === 'e') {
        event.preventDefault()
        actionsRef.current.toggleCamera?.()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [stage])

  const title = room !== defaultRoom ? t('Scheduled meeting') : portal === 'intranet' ? t('Internal Meeting Room') : t('Partner Meeting Room')
  const hasMic = Boolean(localStream?.getAudioTracks().length)
  const hasCamera = Boolean(localStream?.getVideoTracks().length)

  const header = guestMode ? (
    <header className="communication-header">
      <div>
        <span className="communication-eyebrow">{t('Grupo Global')}</span>
        <h1>{meetingInfo?.title || t('Video meeting')}</h1>
        {meetingInfo?.starts_at && <p>{new Date(meetingInfo.starts_at).toLocaleString([], { dateStyle: 'full', timeStyle: 'short' })}</p>}
      </div>
      <span className="communication-status">{stage === 'call' ? `● ${t('In meeting')} · ${roster.length || 1}` : t('○ Not connected')}</span>
    </header>
  ) : (
    <header className="communication-header">
      <div>
        <span className="communication-eyebrow">{t('COMMUNICATION')}</span>
        <h1>{portal === 'intranet' ? t('Video Conferencing') : t('Video Meetings')}</h1>
        <p>{t('Secure group meetings.')}{' '}{t('Schedule one from the Calendar to invite colleagues, clients or suppliers.')}</p>
      </div>
      <span className="communication-status">{stage === 'call' ? `● ${t('In meeting')} · ${roster.length || 1}` : t('○ Not connected')}</span>
    </header>
  )
  const noticeLine = (notice || recorder.saving) && (
    <>
      {notice && <div className={noticeClass(notice)} role="status">{translateServer(notice)}</div>}
      {recorder.saving && <div className="cloud-notice is-ok" role="status">{t('Saving the recording… {percent}%', { percent: recorder.progress })}</div>}
    </>
  )

  // ----- Guests with a wrong or old link -----
  if (guestMode && meetingInfo?.invalid) {
    return (
      <div className="communication-page">
        {header}
        <div className="meet-ended">
          <h2>{translateServer(meetingInfo.message)}</h2>
          <p>{t('Ask the organiser for a new link.')}</p>
          <a className="meet-secondary" href={`/login?next=${encodeURIComponent(`/meet/${room}`)}`}>{t('Sign in')}</a>
        </div>
      </div>
    )
  }

  // ----- Before joining -----
  if (stage === 'lobby' || stage === 'waiting') {
    return (
      <div className="communication-page">
        {header}
        {noticeLine}
        <div className="meet-lobby">
          <div className="meet-lobby-preview">
            <MeetingTile stream={localStream} name={myName} local muted={!micOn} cameraOff={!camOn} />
            <div className="meet-lobby-toggles">
              <RoundButton label={micOn ? t('Turn off microphone') : t('Turn on microphone')} onClick={toggleMic} icon={micOn ? <Mic size={20} /> : <MicOff size={20} />} off={!micOn} disabled={!hasMic} />
              <RoundButton label={camOn ? t('Turn off camera') : t('Turn on camera')} onClick={toggleCamera} icon={camOn ? <Video size={20} /> : <VideoOff size={20} />} off={!camOn} disabled={!hasCamera} />
              <RoundButton label={t('Settings')} onClick={() => setShowDevices((open) => !open)} icon={<Settings size={20} />} active={showDevices} />
            </div>
          </div>
          <div className="meet-lobby-side">
            <h2>{stage === 'waiting' ? t('Asking to join…') : t('Ready to join?')}</h2>
            <p className="meet-lobby-room">{guestMode ? meetingInfo?.title || t('Video meeting') : `${title} · ${room}`}</p>
            {mediaError && <p className="meet-lobby-warning">{translateServer(mediaError)}</p>}
            {stage === 'waiting' ? (
              <>
                <p>{t('You will join the call when an organiser lets you in.')}</p>
                <button type="button" className="meet-secondary" onClick={cancelAsk}>{t('Cancel')}</button>
              </>
            ) : guestMode ? (
              <form className="meet-guest-form" onSubmit={(event) => { event.preventDefault(); askToJoin() }}>
                <label className="meet-field">{t('Your name')}
                  <input value={guestName} onChange={(event) => setGuestName(event.target.value)} maxLength={60} required minLength={2} autoComplete="name" placeholder={t('Name shown to the others')} />
                </label>
                <button type="submit" className="meet-primary" disabled={busy || guestName.trim().length < 2}>{busy ? t('Asking to join…') : t('Ask to join')}</button>
                <p className="meet-guest-signin">
                  {t('Have an account?')}{' '}
                  <a href={`/login?next=${encodeURIComponent(`/meet/${room}`)}`}>{t('Sign in')}</a>
                </p>
              </form>
            ) : notInvited ? (
              <>
                <p>{t('You are not on the invitation for this meeting.')}</p>
                {notInvited.knock && <button type="button" className="meet-primary" onClick={askToJoin} disabled={busy}>{t('Ask to join')}</button>}
              </>
            ) : (
              <button type="button" className="meet-primary" onClick={join} disabled={busy}>{busy ? t('Joining…') : t('Join now')}</button>
            )}
            {stage !== 'waiting' && !guestMode && <button type="button" className="meet-secondary" onClick={copyLink}>{t('Copy meeting link')}</button>}
            {showDevices && (
              <DeviceSettings devices={devices} selected={selected} onChange={changeDevice} noiseReduction={noiseReduction} onNoiseReduction={changeNoiseReduction}
                background={background} onBackground={changeBackground} />
            )}
          </div>
        </div>
      </div>
    )
  }

  // ----- After the call -----
  if (stage !== 'call') {
    return (
      <div className="communication-page">
        {header}
        {noticeLine}
        <div className="meet-ended">
          <h2>{t(END_MESSAGES[stage])}</h2>
          <div className="meet-ended-actions">
            {stage !== 'denied' && <button type="button" className="meet-primary" onClick={rejoin}>{t('Rejoin')}</button>}
            {stage === 'denied' && <button type="button" className="meet-secondary" onClick={rejoin}>{t('Back')}</button>}
          </div>
        </div>
      </div>
    )
  }

  // ----- In the call -----
  const tiles = buildTiles({ mode, screenStream, localStream, camOn, micOn, myName, mine, peers, roster })
  const spotlight = tiles.some((tile) => tile.id === pinned) ? pinned : tiles.find((tile) => tile.screen && !tile.local)?.id
  const hostActionsFor = (tile) => {
    if (!host || tile.local || !tile.person.id) return null
    return [
      ...(tile.person.muted ? [] : [[t('Mute'), () => muteOther(tile.person.id)]]),
      [t('Remove from meeting'), () => removeOther(tile.person)],
    ]
  }
  const renderTile = (tile, big = false) => (
    <MeetingTile key={tile.id} {...tile} big={big} pinned={pinned === tile.id} speakerId={selected.audiooutput}
      onPin={() => setPinned((current) => (current === tile.id ? null : tile.id))} hostActions={hostActionsFor(tile)} />
  )
  const captionLines = captionsOn ? Object.entries(captions).slice(-2) : []

  return (
    <div className="communication-page">
      {header}
      {noticeLine}
      <div className="meet-call" ref={callRef}>
        <div className="meet-main">
          <div className="meet-stage" ref={stageElRef}>
            {spotlight ? (
              <div className="meet-spotlight">
                <div className="meet-spotlight-main">{renderTile(tiles.find((tile) => tile.id === spotlight), true)}</div>
                <div className="meet-spotlight-strip">{tiles.filter((tile) => tile.id !== spotlight).map((tile) => renderTile(tile))}</div>
              </div>
            ) : (
              <div className={`meet-grid ${gridClass(tiles.length)}`}>{tiles.map((tile) => renderTile(tile))}</div>
            )}

            {recordingNames.length > 0 && (
              <div className="meet-recording" role="status">
                <span className="meet-recording-dot" aria-hidden="true" />
                {t('Recording')} · {recordingNames.join(', ')}
              </div>
            )}
            {reactions.length > 0 && (
              <div className="meet-reactions" aria-live="polite">
                {reactions.map((reaction) => (
                  <span key={reaction.id} className="meet-reaction">
                    <b>{reaction.emoji}</b>{reaction.from === me ? t('You') : reaction.name}
                  </span>
                ))}
              </div>
            )}
            {captionLines.length > 0 && (
              <div className="meet-captions" aria-live="polite">
                {captionLines.map(([id, line]) => <p key={id}><strong>{line.name}:</strong> {line.text}</p>)}
              </div>
            )}
          </div>

          {panel && (
            <MeetingPanel
              panel={panel}
              onClose={() => openPanel(panel)}
              people={{ roster, me, host, knocks, onAnswer: answerKnock, onMute: muteOther, onRemove: removeOther, onLowerHand: lowerHand }}
              chat={{ messages, me, onSend: sendChat }}
              info={{ link: meetingLink, room, onCopy: copyLink }}
              settings={{ devices, selected, onChange: changeDevice, noiseReduction, onNoiseReduction: changeNoiseReduction, background, onBackground: changeBackground }}
            />
          )}
        </div>

        <div className="meet-bar">
          <div className="meet-bar-side">
            <span className="meet-clock">{elapsed}</span>
            <span className="meet-room-name">{title}</span>
          </div>
          <div className="meet-bar-center">
            <RoundButton label={micOn ? t('Turn off microphone (Ctrl + D)') : t('Turn on microphone (Ctrl + D)')} onClick={toggleMic} icon={micOn ? <Mic size={20} /> : <MicOff size={20} />} off={!micOn} disabled={!hasMic} />
            <RoundButton label={camOn ? t('Turn off camera (Ctrl + E)') : t('Turn on camera (Ctrl + E)')} onClick={toggleCamera} icon={camOn ? <Video size={20} /> : <VideoOff size={20} />} off={!camOn} disabled={!hasCamera} />
            <RoundButton label={captionsOn ? t('Turn off captions') : t('Turn on captions')} onClick={toggleCaptions} icon={captionsOn ? <Captions size={20} /> : <CaptionsOff size={20} />} active={captionsOn} />
            <RoundButton label={mine.hand ? t('Lower hand') : t('Raise hand')} onClick={toggleHand} icon={<Hand size={20} />} active={Boolean(mine.hand)} />
            <span className="meet-menu-wrap">
              <RoundButton label={t('Send a reaction')} onClick={() => setMenu(menu === 'reactions' ? null : 'reactions')} icon={<Smile size={20} />} active={menu === 'reactions'} />
              {menu === 'reactions' && (
                <span className="meet-popover meet-popover--emoji" role="menu">
                  {REACTIONS.map((emoji) => <button key={emoji} type="button" role="menuitem" onClick={() => react(emoji)} aria-label={emoji}>{emoji}</button>)}
                </span>
              )}
            </span>
            <RoundButton label={screenStream ? t('Stop presenting') : t('Present now')} onClick={toggleShare} icon={screenStream ? <ScreenShareOff size={20} /> : <ScreenShare size={20} />} active={Boolean(screenStream)} />
            {canRecord && (
              <RoundButton label={recording ? t('Stop recording') : t('Record meeting')} onClick={toggleRecording} icon={<CircleDot size={20} />} danger={recording} disabled={recorder.saving} />
            )}
            <span className="meet-menu-wrap">
              <RoundButton label={t('More options')} onClick={() => setMenu(menu === 'more' ? null : 'more')} icon={<EllipsisVertical size={20} />} active={menu === 'more'} />
              {menu === 'more' && (
                <span className="meet-popover" role="menu">
                  <button type="button" role="menuitem" onClick={toggleFullscreen}><Maximize size={16} /> {t('Full screen')}</button>
                  <button type="button" role="menuitem" onClick={pictureInPicture}><PictureInPicture2 size={16} /> {t('Picture-in-picture')}</button>
                  <button type="button" role="menuitem" onClick={() => { setMenu(null); openPanel('settings') }}><Settings size={16} /> {t('Settings')}</button>
                </span>
              )}
            </span>
            <span className="meet-menu-wrap">
              <RoundButton label={t('Leave call')} onClick={host ? () => setMenu(menu === 'leave' ? null : 'leave') : leave} icon={<PhoneOff size={20} />} danger />
              {menu === 'leave' && (
                <span className="meet-popover" role="menu">
                  <button type="button" role="menuitem" onClick={leave}>{t('Just leave the call')}</button>
                  <button type="button" role="menuitem" className="meet-danger-text" onClick={endForEveryone}>{t('End the call for everyone')}</button>
                </span>
              )}
            </span>
          </div>
          <div className="meet-bar-side meet-bar-side--end">
            <RoundButton label={t('Meeting details')} onClick={() => openPanel('info')} icon={<Info size={20} />} active={panel === 'info'} />
            <RoundButton label={t('People')} onClick={() => openPanel('people')} icon={<Users size={20} />} active={panel === 'people'} badge={host ? knocks.length : 0} />
            <RoundButton label={t('Chat with everyone')} onClick={() => openPanel('chat')} icon={<MessageSquare size={20} />} active={panel === 'chat'} badge={unread} />
          </div>
        </div>
      </div>
    </div>
  )
}

export default VideoWorkspace
