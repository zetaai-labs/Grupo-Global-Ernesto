import { useEffect, useRef, useState } from 'react'

let audioContext = null
function sharedAudioContext() {
  if (typeof window === 'undefined' || !window.AudioContext) return null
  if (!audioContext) audioContext = new window.AudioContext()
  if (audioContext.state === 'suspended') audioContext.resume().catch(() => {})
  return audioContext
}

/** True while the stream's microphone is picking up speech (drives the "speaking" ring). */
export function useSpeaking(stream, enabled = true) {
  const [speaking, setSpeaking] = useState(false)
  const audioTrack = stream?.getAudioTracks()[0]
  useEffect(() => {
    if (!enabled || !audioTrack) return undefined
    const context = sharedAudioContext()
    if (!context) return undefined
    let source
    try {
      source = context.createMediaStreamSource(new MediaStream([audioTrack]))
    } catch {
      return undefined
    }
    const analyser = context.createAnalyser()
    analyser.fftSize = 512
    source.connect(analyser)
    const samples = new Uint8Array(analyser.fftSize)
    let quietSince = 0
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples)
      let sum = 0
      for (const value of samples) sum += (value - 128) ** 2
      const loud = Math.sqrt(sum / samples.length) > 6
      if (loud) {
        quietSince = 0
        setSpeaking(true)
      } else if (!quietSince) {
        quietSince = Date.now()
      } else if (Date.now() - quietSince > 600) {
        setSpeaking(false)
      }
    }, 150)
    return () => {
      clearInterval(timer)
      source.disconnect()
      setSpeaking(false)
    }
  }, [audioTrack, enabled])
  return enabled && speaking
}

/** "05:42" or "1:05:42" since the meeting started. */
export function useElapsed(since) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!since) return undefined
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [since])
  if (!since) return ''
  const seconds = Math.max(0, Math.floor((now - Date.parse(since)) / 1000))
  const pad = (value) => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  const clock = `${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`
  return hours ? `${hours}:${clock}` : clock
}

const SPEECH_LANGUAGES = { en: 'en-US', es: 'es-ES', ar: 'ar-SA', ru: 'ru-RU', fr: 'fr-FR', hi: 'hi-IN' }

function recognitionClass() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

/**
 * Whether this browser can make captions on the device itself. Captions never send audio to a
 * cloud speech service: browsers without on-device recognition simply do not offer them.
 * Returns 'available', 'downloadable' (a language pack is fetched once) or 'unavailable'.
 */
export async function captionSupport(language) {
  const Recognition = recognitionClass()
  if (!Recognition?.available) return 'unavailable'
  try {
    const result = await Recognition.available({ langs: [SPEECH_LANGUAGES[language] || 'en-US'], processLocally: true })
    return result === 'available' ? 'available' : ['downloadable', 'downloading'].includes(result) ? 'downloadable' : 'unavailable'
  } catch {
    return 'unavailable'
  }
}

export async function installCaptions(language) {
  const Recognition = recognitionClass()
  try {
    return Boolean(await Recognition?.install?.({ langs: [SPEECH_LANGUAGES[language] || 'en-US'], processLocally: true }))
  } catch {
    return false
  }
}

/**
 * Turns what I say into caption text while `active` (my microphone is on and someone in the call,
 * me included, has captions on). Each piece of text goes to onText(text, final).
 */
export function useCaptions({ active, language, onText }) {
  const onTextRef = useRef(onText)
  useEffect(() => {
    onTextRef.current = onText
  }, [onText])

  useEffect(() => {
    const Recognition = recognitionClass()
    if (!active || !Recognition) return undefined
    let stopped = false
    let recognition = null
    const start = () => {
      if (stopped) return
      recognition = new Recognition()
      recognition.lang = SPEECH_LANGUAGES[language] || 'en-US'
      recognition.continuous = true
      recognition.interimResults = true
      recognition.processLocally = true
      recognition.onresult = (event) => {
        const result = event.results[event.results.length - 1]
        const text = result?.[0]?.transcript?.trim()
        if (text) onTextRef.current?.(text, result.isFinal)
      }
      // Recognition stops after silence or errors; keep it going while captions are wanted.
      recognition.onend = () => {
        if (!stopped) setTimeout(start, 400)
      }
      try {
        recognition.start()
      } catch {
        // Already started.
      }
    }
    start()
    return () => {
      stopped = true
      recognition?.abort()
    }
  }, [active, language])
}
