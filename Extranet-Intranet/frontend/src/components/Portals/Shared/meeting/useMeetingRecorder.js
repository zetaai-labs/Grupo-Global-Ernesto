import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../../../../api/client'

/**
 * Records a meeting in this browser (client request, 22 Dec 2026): every tile is drawn onto one
 * 1280x720 picture and every voice is mixed into one sound track. When recording stops, the video is
 * uploaded to Meeting recordings, where all staff can watch it.
 */

const WIDTH = 1280
const HEIGHT = 720
const FPS = 15
const MAX_MS = 2 * 60 * 60 * 1000 // stops by itself after 2 hours
const TYPES = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']

export const recordingSupported = () => typeof window !== 'undefined' && typeof window.MediaRecorder === 'function'
  && typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.captureStream === 'function'

function pickType() {
  return TYPES.find((type) => window.MediaRecorder.isTypeSupported?.(type)) || ''
}

const liveVideo = (stream) => stream?.getVideoTracks().some((track) => track.readyState === 'live' && track.enabled)

/** Draws the image to fill the box, cropping the edges (like the tiles on screen). */
function drawCover(ctx, video, x, y, w, h) {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh) return false
  const scale = Math.max(w / vw, h / vh)
  const sw = w / scale
  const sh = h / scale
  ctx.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, x, y, w, h)
  return true
}

/** Shows the whole picture (used for a shared screen, so nothing is cut off). */
function drawContain(ctx, video, x, y, w, h) {
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh) return false
  const scale = Math.min(w / vw, h / vh)
  const dw = vw * scale
  const dh = vh * scale
  ctx.drawImage(video, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  return true
}

/**
 * @param sourcesRef ref to { tiles: [{ id, name, stream, cameraOff, screen }], audio: [MediaStream] }
 * @param meta ref to { room, title, participants: [names] }
 */
export function useMeetingRecorder(sourcesRef, metaRef) {
  const [recording, setRecording] = useState(false)
  const [saving, setSaving] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState(null) // { ok, message }
  const stateRef = useRef(null)

  const draw = useCallback(() => {
    const state = stateRef.current
    if (!state) return
    const { ctx, videos } = state
    const tiles = (sourcesRef.current?.tiles || []).filter((tile) => tile.stream || tile.name)
    ctx.fillStyle = '#111827'
    ctx.fillRect(0, 0, WIDTH, HEIGHT)

    // One shared screen fills most of the picture; everyone else is shown in a strip on the right.
    const screen = tiles.find((tile) => tile.screen && liveVideo(tile.stream))
    const boxes = []
    if (screen) {
      const others = tiles.filter((tile) => tile !== screen).slice(0, 4)
      const stripW = others.length ? 256 : 0
      boxes.push([screen, 0, 0, WIDTH - stripW, HEIGHT, true])
      others.forEach((tile, index) => boxes.push([tile, WIDTH - stripW + 4, index * (HEIGHT / 4) + 4, stripW - 8, HEIGHT / 4 - 8, false]))
    } else {
      const count = Math.max(1, tiles.length)
      const cols = Math.ceil(Math.sqrt(count))
      const rows = Math.ceil(count / cols)
      const w = WIDTH / cols
      const h = HEIGHT / rows
      tiles.forEach((tile, index) => boxes.push([tile, (index % cols) * w + 4, Math.floor(index / cols) * h + 4, w - 8, h - 8, false]))
    }

    const seen = new Set()
    for (const [tile, x, y, w, h, contain] of boxes) {
      seen.add(tile.id)
      ctx.fillStyle = '#1f2937'
      ctx.fillRect(x, y, w, h)
      let drawn = false
      if (tile.stream && !tile.cameraOff && liveVideo(tile.stream)) {
        let video = videos.get(tile.id)
        if (!video) {
          video = document.createElement('video')
          video.muted = true
          video.playsInline = true
          videos.set(tile.id, video)
        }
        if (video.srcObject !== tile.stream) {
          video.srcObject = tile.stream
          video.play().catch(() => {})
        }
        drawn = (contain ? drawContain : drawCover)(ctx, video, x, y, w, h)
      }
      if (!drawn) {
        // Camera off: the person's initial in a circle.
        const radius = Math.min(w, h) / 6
        ctx.fillStyle = '#2563eb'
        ctx.beginPath()
        ctx.arc(x + w / 2, y + h / 2, radius, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = '#ffffff'
        ctx.font = `600 ${Math.round(radius)}px Inter, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(tile.name || '?').trim().charAt(0).toUpperCase(), x + w / 2, y + h / 2)
      }
      // Name label.
      ctx.font = '500 16px Inter, sans-serif'
      ctx.textAlign = 'left'
      ctx.textBaseline = 'alphabetic'
      const label = String(tile.name || '').slice(0, 40)
      const labelW = ctx.measureText(label).width + 16
      ctx.fillStyle = 'rgba(0,0,0,0.55)'
      ctx.fillRect(x + 8, y + h - 34, labelW, 26)
      ctx.fillStyle = '#ffffff'
      ctx.fillText(label, x + 16, y + h - 15)
    }
    // Forget people who left.
    for (const [id, video] of videos) {
      if (!seen.has(id)) {
        video.srcObject = null
        videos.delete(id)
      }
    }

    // Sound: add every new voice to the mix.
    for (const stream of sourcesRef.current?.audio || []) {
      for (const track of stream?.getAudioTracks() || []) {
        if (state.mixed.has(track.id) || track.readyState !== 'live') continue
        try {
          state.audio.createMediaStreamSource(new MediaStream([track])).connect(state.mix)
          state.mixed.add(track.id)
        } catch {
          // A track that cannot be mixed is left out.
        }
      }
    }

    // Recording time, top left.
    const seconds = Math.floor((Date.now() - state.startedAt) / 1000)
    const clock = `● REC ${String(Math.floor(seconds / 3600)).padStart(2, '0')}:${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
    ctx.font = '600 16px Inter, sans-serif'
    ctx.fillStyle = 'rgba(0,0,0,0.55)'
    ctx.fillRect(12, 12, ctx.measureText(clock).width + 20, 30)
    ctx.fillStyle = '#ef4444'
    ctx.fillText(clock, 22, 33)
  }, [sourcesRef])

  const upload = useCallback(async (blob, startedAt, endedAt) => {
    const meta = metaRef.current || {}
    const type = blob.type.includes('mp4') ? 'mp4' : 'webm'
    const form = new FormData()
    form.append('room', meta.room || 'meeting')
    form.append('title', meta.title || meta.room || 'Meeting')
    form.append('started_at', new Date(startedAt).toISOString())
    form.append('ended_at', new Date(endedAt).toISOString())
    form.append('participants', JSON.stringify(meta.participants || []))
    form.append('file', blob, `meeting-${new Date(startedAt).toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${type}`)
    setSaving(true)
    setProgress(0)
    try {
      await api.post('/meeting-recordings', form, {
        timeout: 0,
        onUploadProgress: (event) => event.total && setProgress(Math.round((event.loaded / event.total) * 100)),
      })
      setResult({ ok: true, message: 'Recording saved to Meeting recordings.' })
    } catch (error) {
      setResult({ ok: false, message: error?.response?.data?.message || 'Could not save the recording.' })
    } finally {
      setSaving(false)
    }
  }, [metaRef])

  const stop = useCallback(() => {
    const state = stateRef.current
    if (!state) return
    stateRef.current = null
    clearInterval(state.timer)
    clearTimeout(state.limit)
    setRecording(false)
    if (state.recorder.state !== 'inactive') state.recorder.stop()
  }, [])

  const start = useCallback(async () => {
    if (stateRef.current || !recordingSupported()) return false
    setResult(null)
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const ctx = canvas.getContext('2d')
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    const audio = new AudioContextClass()
    await audio.resume().catch(() => {})
    const mix = audio.createMediaStreamDestination()
    // A silent source keeps the sound track running even when nobody talks.
    const silence = audio.createConstantSource()
    const quiet = audio.createGain()
    quiet.gain.value = 0
    silence.connect(quiet).connect(mix)
    silence.start()

    const output = new MediaStream([...canvas.captureStream(FPS).getVideoTracks(), ...mix.stream.getAudioTracks()])
    const mimeType = pickType()
    let recorder
    try {
      recorder = new window.MediaRecorder(output, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: 900_000, audioBitsPerSecond: 64_000 })
    } catch {
      audio.close().catch(() => {})
      return false
    }
    const chunks = []
    const startedAt = Date.now()
    const state = { ctx, videos: new Map(), audio, mix, mixed: new Set(), recorder, startedAt }
    recorder.ondataavailable = (event) => { if (event.data?.size) chunks.push(event.data) }
    recorder.onstop = () => {
      output.getTracks().forEach((track) => track.stop())
      state.videos.forEach((video) => { video.srcObject = null })
      audio.close().catch(() => {})
      const blob = new Blob(chunks, { type: (recorder.mimeType || mimeType || 'video/webm').split(';')[0] })
      if (blob.size) upload(blob, startedAt, Date.now())
    }
    stateRef.current = state
    draw()
    state.timer = setInterval(draw, Math.round(1000 / FPS))
    state.limit = setTimeout(stop, MAX_MS)
    recorder.start(2000)
    setRecording(true)
    return true
  }, [draw, stop, upload])

  // Leaving the page stops the recording; the upload still finishes.
  useEffect(() => stop, [stop])

  // Warn before closing the tab while a recording is running or uploading.
  useEffect(() => {
    if (!recording && !saving) return undefined
    const warn = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [recording, saving])

  return { recording, saving, progress, result, clearResult: () => setResult(null), start, stop }
}
