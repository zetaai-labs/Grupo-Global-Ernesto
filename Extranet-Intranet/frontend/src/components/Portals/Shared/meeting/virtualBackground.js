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
]
export const BACKGROUNDS = [...IMAGE_BACKGROUNDS.map((item) => item.id), 'blur', 'none']
const STORAGE_KEY = 'gg_meeting_background'
const MASK_WIDTH = 256
const FPS = 24

/** The person's choice, Grupo Global by default. */
export function savedBackground() {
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
        baseOptions: { modelAssetPath: '/meeting/selfie_segmenter.tflite', delegate },
        runningMode: 'VIDEO',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      })
      try {
        return await create('GPU')
      } catch {
        return create('CPU')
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
 * A timer that keeps running when the tab is in the background (requestAnimationFrame stops there,
 * which would freeze our video for everyone else). Falls back to setInterval.
 */
function startTicker(onTick) {
  try {
    const worker = new Worker('/meeting/ticker.js')
    worker.onmessage = onTick
    worker.postMessage(Math.round(1000 / FPS))
    return () => worker.terminate()
  } catch {
    const timer = setInterval(onTick, Math.round(1000 / FPS))
    return () => clearInterval(timer)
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
  const mask = document.createElement('canvas')
  const maskCtx = mask.getContext('2d')
  let maskData = null

  let segmenter = null
  let image = null
  let stopped = false
  loadSegmenter().then((loaded) => { segmenter = loaded }).catch((failure) => console.warn('Virtual background unavailable:', failure?.message || failure))
  const picture = IMAGE_BACKGROUNDS.find((item) => item.id === mode)
  if (picture) loadImage(picture.src).then((loaded) => { image = loaded }).catch(() => {})

  const output = canvas.captureStream(FPS).getVideoTracks()[0]
  output.ggBackground = mode

  const draw = () => {
    if (stopped) return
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
    if (small.width !== MASK_WIDTH || small.height !== maskHeight) {
      small.width = MASK_WIDTH
      small.height = maskHeight
      mask.width = MASK_WIDTH
      mask.height = maskHeight
      maskData = maskCtx.createImageData(MASK_WIDTH, maskHeight)
    }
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
    const pixels = maskData.data
    for (let i = 0; i < confidence.length; i += 1) pixels[i * 4 + 3] = confidence[i] * 255
    maskCtx.putImageData(maskData, 0, 0)

    // Person = camera frame cut by the (softened) mask; then the background behind it.
    ctx.save()
    ctx.clearRect(0, 0, width, height)
    ctx.filter = 'blur(3px)'
    ctx.drawImage(mask, 0, 0, width, height)
    ctx.filter = 'none'
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(video, 0, 0, width, height)
    ctx.globalCompositeOperation = 'destination-over'
    if (mode === 'blur') {
      ctx.filter = 'blur(16px)'
      ctx.drawImage(video, 0, 0, width, height)
    } else {
      drawCover(ctx, image, width, height)
    }
    ctx.restore()
  }

  const stopTicker = startTicker(draw)
  const stopOutput = output.stop.bind(output)
  output.stop = () => {
    stopped = true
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
