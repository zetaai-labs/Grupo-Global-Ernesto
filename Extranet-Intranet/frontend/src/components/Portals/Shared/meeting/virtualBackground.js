/**
 * Virtual background for video meetings: puts the person in front of the official Grupo Global image
 * (or blurs the room). The camera is cut out with MediaPipe's selfie segmenter, and the result is
 * drawn on a canvas, whose stream replaces the camera track. Everything runs in the browser; the
 * runtime, the model and the image are served from our own site (public/meeting).
 * If anything is missing (no canvas capture, no WebGL, the model fails to load), the plain camera is used.
 */
// Picture backgrounds people can choose from; the first one is the default for everyone. To add one,
// put a 1280x720 (or 1920x1080) JPG in public/meeting and add a line here.
export const IMAGE_BACKGROUNDS = [
  { id: 'brand', src: '/meeting/grupo-global-background.jpg', label: 'Grupo Global (official)' },
  { id: 'oficial', src: '/meeting/gg-bg-oficial.jpg', label: 'Grupo Global — world' },
  { id: 'gastbie', src: '/meeting/gg-bg-gastbie.jpg', label: 'Grupo Global Gastbie' },
  { id: 'zilabs', src: '/meeting/gg-bg-zilabs.jpg', label: 'Grupo Global Z iLabs' },
  { id: 'espana-india', src: '/meeting/gg-bg-espana-india.jpg', label: 'Spain — India' },
  { id: 'sencillo', src: '/meeting/gg-bg-sencillo.jpg', label: 'Grupo Global (light)' },
]
export const BACKGROUNDS = [...IMAGE_BACKGROUNDS.map((item) => item.id), 'blur', 'none']
const STORAGE_KEY = 'gg_meeting_background'
const MASK_WIDTH = 256 // what the widescreen model looks at (256x144)
const REFINE_WIDTH = 320 // the mask is cleaned up at this size, guided by the camera picture
const FPS = 24
// Confidence below LOW is room, above HIGH is the person; in between, a soft edge. Cuts "half-sure"
// things behind the person (a pillow, a chair back) that a plain mask lets show through.
const LOW = 0.4
const HIGH = 0.75
const SMOOTHING = 0.45 // share of the previous frame's mask kept, so edges do not flicker

// Weights for the edge clean-up (joint bilateral filter, radius 1): nearby pixels of similar colour
// count most, so the mask edge follows the real outline of the person in the camera picture.
const RADIUS = 1
const TAPS = (2 * RADIUS + 1) ** 2
const TAP_X = new Int8Array(TAPS)
const TAP_Y = new Int8Array(TAPS)
const TAP_W = new Float32Array(TAPS)
for (let k = 0; k < TAPS; k += 1) {
  TAP_X[k] = (k % (2 * RADIUS + 1)) - RADIUS
  TAP_Y[k] = Math.floor(k / (2 * RADIUS + 1)) - RADIUS
  TAP_W[k] = Math.exp(-(TAP_X[k] ** 2 + TAP_Y[k] ** 2) / (2 * 1.2 * 1.2))
}
const COLOR_WEIGHT = new Float32Array((3 * 255 * 255 >> 4) + 1)
for (let i = 0; i < COLOR_WEIGHT.length; i += 1) COLOR_WEIGHT[i] = Math.exp(-(i << 4) / (2 * 22 * 22))

/**
 * Turns the model's small confidence map into a clean alpha mask (0-255) at the refine size:
 * scaled up, edges snapped to the colours of the camera picture, then the soft-threshold curve.
 */
// Work buffers, kept between frames: making new ones 24 times a second filled the memory of weaker
// laptops until the page crashed.
const buffers = { size: 0, up: null, label: null, stack: null }
function scratch(size) {
  if (buffers.size !== size) {
    buffers.size = size
    buffers.up = new Float32Array(size)
    buffers.label = new Int32Array(size)
    buffers.stack = new Int32Array(size)
  }
  return buffers
}

export function refineMask(confidence, cw, ch, rgba, rw, rh, out) {
  const { up } = scratch(rw * rh)
  const sx = (cw - 1) / Math.max(1, rw - 1)
  const sy = (ch - 1) / Math.max(1, rh - 1)
  for (let y = 0; y < rh; y += 1) {
    const fy = y * sy
    const y0 = Math.floor(fy)
    const y1 = Math.min(ch - 1, y0 + 1)
    const wy = fy - y0
    for (let x = 0; x < rw; x += 1) {
      const fx = x * sx
      const x0 = Math.floor(fx)
      const x1 = Math.min(cw - 1, x0 + 1)
      const wx = fx - x0
      const top = confidence[y0 * cw + x0] * (1 - wx) + confidence[y0 * cw + x1] * wx
      const bottom = confidence[y1 * cw + x0] * (1 - wx) + confidence[y1 * cw + x1] * wx
      up[y * rw + x] = top * (1 - wy) + bottom * wy
    }
  }
  for (let y = 0; y < rh; y += 1) {
    for (let x = 0; x < rw; x += 1) {
      const i = y * rw + x
      const p = i << 2
      const r = rgba[p]
      const g = rgba[p + 1]
      const b = rgba[p + 2]
      const edge = x < RADIUS || y < RADIUS || x >= rw - RADIUS || y >= rh - RADIUS
      let sum = 0
      let total = 0
      for (let k = 0; k < TAPS; k += 1) {
        const nx = x + TAP_X[k]
        const ny = y + TAP_Y[k]
        if (edge && (nx < 0 || ny < 0 || nx >= rw || ny >= rh)) continue
        const j = ny * rw + nx
        const q = j << 2
        const dr = rgba[q] - r
        const dg = rgba[q + 1] - g
        const db = rgba[q + 2] - b
        const w = TAP_W[k] * COLOR_WEIGHT[(dr * dr + dg * dg + db * db) >> 4]
        sum += up[j] * w
        total += w
      }
      const value = total > 0 ? sum / total : up[i]
      const t = Math.min(1, Math.max(0, (value - LOW) / (HIGH - LOW)))
      out[i] = t * t * (3 - 2 * t) * 255
    }
  }
  keepPeople(out, rw, rh)
}

/**
 * Keeps the person (the biggest shape in the mask, plus any other big one, e.g. a second person) and
 * drops small loose patches, such as bits of a door frame or a shelf the model half-took for a person.
 */
function keepPeople(alpha, w, h) {
  const { label, stack } = scratch(w * h)
  label.fill(0)
  const sizes = [0]
  for (let start = 0; start < alpha.length; start += 1) {
    if (alpha[start] < 64 || label[start]) continue
    const id = sizes.length
    let size = 0
    let top = 0
    stack[top++] = start
    label[start] = id
    while (top) {
      const i = stack[--top]
      size += 1
      const x = i % w
      if (x > 0 && !label[i - 1] && alpha[i - 1] >= 64) { label[i - 1] = id; stack[top++] = i - 1 }
      if (x < w - 1 && !label[i + 1] && alpha[i + 1] >= 64) { label[i + 1] = id; stack[top++] = i + 1 }
      if (i >= w && !label[i - w] && alpha[i - w] >= 64) { label[i - w] = id; stack[top++] = i - w }
      if (i < alpha.length - w && !label[i + w] && alpha[i + w] >= 64) { label[i + w] = id; stack[top++] = i + w }
    }
    sizes.push(size)
  }
  let biggest = 0
  for (const size of sizes) if (size > biggest) biggest = size
  if (!biggest) return
  const keep = sizes.map((size) => size >= biggest * 0.25)
  for (let i = 0; i < alpha.length; i += 1) if (label[i] && !keep[label[i]]) alpha[i] = 0
}

/*
 * Crash guard. While a background is running, this tab writes a heartbeat to localStorage, and removes
 * it when the page closes normally. A heartbeat that is still there, but old, when the meeting page
 * opens again means the page died with the background on (the browser ran out of memory, "Aw, Snap!").
 * Then this device gets no background, so the meeting cannot keep crashing, and the person is told
 * so; they can turn it back on in Settings.
 */
const RUNNING_KEY = 'gg_meeting_background_running'
const OFF_KEY = 'gg_meeting_background_off'
const HEARTBEAT_MS = 2000
const DEAD_AFTER_MS = 10000
let running = 0
let lastBeat = 0

function beat(force = false) {
  const now = Date.now()
  if (!force && now - lastBeat < HEARTBEAT_MS) return
  lastBeat = now
  try {
    localStorage.setItem(RUNNING_KEY, String(now))
  } catch {
    // Private mode: no guard.
  }
}

function clearBeat() {
  try {
    localStorage.removeItem(RUNNING_KEY)
  } catch {
    // Private mode.
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', clearBeat)
  window.addEventListener('pageshow', () => { if (running) beat(true) })
}

function checkForCrash() {
  try {
    const at = Number(localStorage.getItem(RUNNING_KEY))
    // A fresh heartbeat belongs to another open tab that is still fine.
    if (!at || Date.now() - at < DEAD_AFTER_MS) return
    localStorage.removeItem(RUNNING_KEY)
    localStorage.setItem(STORAGE_KEY, 'none')
    localStorage.setItem(OFF_KEY, '1')
  } catch {
    // Private mode.
  }
}

/** True once, after the background was turned off because the page crashed with it on. */
let turnedOff = false // the answer for this page load (React may ask twice)
export function backgroundTurnedOffAfterCrash() {
  try {
    if (localStorage.getItem(OFF_KEY) === '1') {
      localStorage.removeItem(OFF_KEY)
      turnedOff = true
    }
  } catch {
    // Private mode.
  }
  return turnedOff
}

/** The person's choice, Grupo Global by default. */
export function savedBackground() {
  checkForCrash()
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return BACKGROUNDS.includes(value) ? value : 'brand'
  } catch {
    return 'brand'
  }
}

export function saveBackground(value) {
  try {
    localStorage.setItem(STORAGE_KEY, value)
  } catch {
    // Private mode: the choice lasts for this meeting only.
  }
}

export const backgroundSupported = () => typeof HTMLCanvasElement !== 'undefined'
  && typeof HTMLCanvasElement.prototype.captureStream === 'function'

let segmenterPromise = null
let lastTimestamp = 0

function loadSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision')
      const fileset = await FilesetResolver.forVisionTasks('/meeting')
      const create = (delegate) => ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/meeting/selfie_segmenter_landscape.tflite', delegate },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      })
      // CPU: the mask is tiny (256 px wide), and reading a GPU mask back stalls the page on many laptops.
      try {
        return await create('CPU')
      } catch {
        return create('GPU')
      }
    })()
    segmenterPromise.catch(() => { segmenterPromise = null })
  }
  return segmenterPromise
}

const images = new Map()
function loadImage(src) {
  if (!images.has(src)) {
    const promise = new Promise((resolve, reject) => {
      const image = new Image()
      image.onload = () => resolve(image)
      image.onerror = reject
      image.src = src
    })
    promise.catch(() => images.delete(src))
    images.set(src, promise)
  }
  return images.get(src)
}

/** Draws an image so it fills the frame (like CSS object-fit: cover). */
function drawCover(ctx, image, width, height) {
  const scale = Math.max(width / image.width, height / image.height)
  const w = image.width * scale
  const h = image.height * scale
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h)
}

/**
 * Calls onTick about FPS times a second, also when the tab is in the background (requestAnimationFrame
 * stops there, which would freeze our video for everyone else). The next tick is asked for only after
 * the frame is drawn, so a slow computer gets fewer frames instead of a frozen page.
 */
function startTicker(onTick) {
  const interval = 1000 / FPS
  let worker = null
  let timer = null
  let stopped = false
  const schedule = (spent) => {
    if (stopped) return
    const wait = Math.max(4, Math.round(interval - spent))
    if (worker) worker.postMessage(wait)
    else timer = setTimeout(tick, wait)
  }
  function tick() {
    const start = performance.now()
    try {
      onTick()
    } finally {
      schedule(performance.now() - start)
    }
  }
  try {
    worker = new Worker('/meeting/ticker.js')
    worker.onmessage = tick
  } catch {
    worker = null
  }
  schedule(interval)
  return () => {
    stopped = true
    clearTimeout(timer)
    worker?.terminate()
  }
}

/**
 * Wraps a camera track. Returns a new video track showing the chosen background; stopping it also
 * stops the camera. With 'none' (or no support) the camera track itself is returned.
 */
export function withBackground(cameraTrack, mode) {
  if (!cameraTrack || mode === 'none' || !BACKGROUNDS.includes(mode) || !backgroundSupported()) return cameraTrack

  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.srcObject = new MediaStream([cameraTrack])
  video.play().catch(() => {})

  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = 720
  const ctx = canvas.getContext('2d')
  const small = document.createElement('canvas')
  const smallCtx = small.getContext('2d', { willReadFrequently: true })
  const guide = document.createElement('canvas') // the camera picture at the refine size
  const guideCtx = guide.getContext('2d', { willReadFrequently: true })
  const mask = document.createElement('canvas')
  const maskCtx = mask.getContext('2d')
  let alpha = null
  let previous = false // whether `steady` already holds the last frame's map
  let steady = null
  const blurred = document.createElement('canvas') // small blurred room, for "Blur my background"
  const blurredCtx = blurred.getContext('2d')
  let maskData = null
  let slowFrames = 0

  let segmenter = null
  let image = null
  let stopped = false
  loadSegmenter().then((loaded) => { segmenter = loaded }).catch((failure) => console.warn('Virtual background unavailable:', failure?.message || failure))
  const picture = IMAGE_BACKGROUNDS.find((item) => item.id === mode)
  if (picture) loadImage(picture.src).then((loaded) => { image = loaded }).catch(() => {})

  const output = canvas.captureStream(FPS).getVideoTracks()[0]
  output.ggBackground = mode

  running += 1
  beat(true)

  const draw = () => {
    if (stopped) return
    beat()
    cameraTrack.enabled = output.enabled
    if (!output.enabled || video.readyState < 2 || !video.videoWidth) return
    const width = Math.min(video.videoWidth, 1280)
    const height = Math.round(width * (video.videoHeight / video.videoWidth))
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    const background = mode === 'blur' || image
    if (!segmenter || !background) {
      ctx.drawImage(video, 0, 0, width, height)
      return
    }

    // Find the person on a small copy of the frame (fast), as an alpha mask.
    const maskHeight = Math.round(MASK_WIDTH * (height / width))
    const refineHeight = Math.round(REFINE_WIDTH * (height / width))
    if (small.width !== MASK_WIDTH || small.height !== maskHeight) {
      small.width = MASK_WIDTH
      small.height = maskHeight
      blurred.width = MASK_WIDTH
      blurred.height = maskHeight
      guide.width = REFINE_WIDTH
      guide.height = refineHeight
      mask.width = REFINE_WIDTH
      mask.height = refineHeight
      maskData = maskCtx.createImageData(REFINE_WIDTH, refineHeight)
      alpha = new Float32Array(REFINE_WIDTH * refineHeight)
      previous = false
    }
    const started = performance.now()
    smallCtx.drawImage(video, 0, 0, MASK_WIDTH, maskHeight)
    lastTimestamp = Math.max(performance.now(), lastTimestamp + 1)
    let confidence
    try {
      const result = segmenter.segmentForVideo(small, lastTimestamp)
      confidence = result.confidenceMasks?.[0]?.getAsFloat32Array()
      result.close()
    } catch {
      confidence = null
    }
    if (!confidence || confidence.length !== MASK_WIDTH * maskHeight) {
      ctx.drawImage(video, 0, 0, width, height)
      return
    }
    // Steady edges: blend with the last frame's map.
    if (!steady || steady.length !== confidence.length) steady = new Float32Array(confidence.length)
    if (previous) for (let i = 0; i < steady.length; i += 1) steady[i] = confidence[i] * (1 - SMOOTHING) + steady[i] * SMOOTHING
    else steady.set(confidence)
    previous = true
    guideCtx.drawImage(video, 0, 0, REFINE_WIDTH, refineHeight)
    const picture = guideCtx.getImageData(0, 0, REFINE_WIDTH, refineHeight).data
    refineMask(steady, MASK_WIDTH, maskHeight, picture, REFINE_WIDTH, refineHeight, alpha)
    const pixels = maskData.data
    for (let i = 0; i < alpha.length; i += 1) pixels[i * 4 + 3] = alpha[i]
    maskCtx.putImageData(maskData, 0, 0)

    // Person = camera frame cut by the mask; then the background behind it.
    ctx.save()
    ctx.clearRect(0, 0, width, height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(mask, 0, 0, width, height)
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(video, 0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-over'
    if (mode === 'blur') {
      blurredCtx.filter = 'blur(4px)'
      blurredCtx.drawImage(small, 0, 0)
      blurredCtx.filter = 'none'
      ctx.drawImage(blurred, 0, 0, width, height)
    } else {
      drawCover(ctx, image, width, height)
    }
    ctx.restore()

    // A computer too slow for this gets the plain camera rather than a stuttering picture.
    slowFrames = performance.now() - started > 80 ? slowFrames + 1 : 0
    if (slowFrames > 30) {
      console.warn('Virtual background turned off: this device is too slow for it.')
      segmenter = null
      image = null
    }
  }

  const stopTicker = startTicker(draw)
  const stopOutput = output.stop.bind(output)
  output.stop = () => {
    if (stopped) return
    stopped = true
    running = Math.max(0, running - 1)
    if (!running) clearBeat()
    stopTicker()
    stopOutput()
    cameraTrack.stop()
    video.srcObject = null
  }
  cameraTrack.addEventListener('ended', () => output.stop())
  return output
}

/** The same stream with its camera track behind the chosen background. */
export function streamWithBackground(stream, mode) {
  const [camera] = stream?.getVideoTracks() || []
  if (!camera) return stream
  const track = withBackground(camera, mode)
  if (track === camera) return stream
  return new MediaStream([...stream.getAudioTracks(), track])
}
