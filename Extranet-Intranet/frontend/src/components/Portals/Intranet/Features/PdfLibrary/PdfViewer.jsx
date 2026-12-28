import { useCallback, useEffect, useRef, useState } from 'react'
import api from '../../../../../api/client'
import { useT } from '../../../../../i18n'
import { translateServer } from '../../../../../i18n/serverMessages'

/**
 * Opens a PDF inside the platform. Pages are drawn on the screen (pdf.js), so there is no browser
 * download or print button, and it works the same on phones. Pages are drawn as they scroll into view,
 * so long PDFs open quickly.
 */

// The worker is bundled by Vite as a plain .js file (a .mjs file is refused by servers that do not
// know its type), and started once for the whole session.
let pdfjsPromise
function loadPdfjs() {
  pdfjsPromise ||= Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker'),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerPort = new worker.default()
    return pdfjs
  })
  return pdfjsPromise
}

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3]

function PdfPage({ pdf, number, width, zoom, ratio }) {
  const holder = useRef(null)
  const canvas = useRef(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const element = holder.current
    if (!element) return undefined
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible(true)
        observer.disconnect()
      }
    }, { rootMargin: '800px 0px' })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!visible || !width) return undefined
    let task
    let cancelled = false
    pdf.getPage(number).then((page) => {
      if (cancelled || !canvas.current) return
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: (width * zoom) / base.width })
      const density = Math.min(window.devicePixelRatio || 1, 2)
      const element = canvas.current
      element.width = Math.floor(viewport.width * density)
      element.height = Math.floor(viewport.height * density)
      element.style.width = `${Math.floor(viewport.width)}px`
      element.style.height = `${Math.floor(viewport.height)}px`
      task = page.render({ canvas: element, viewport, transform: density === 1 ? undefined : [density, 0, 0, density, 0, 0] })
      task.promise.catch(() => { /* cancelled while zooming or closing */ })
    }).catch(() => { /* page could not be read */ })
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [visible, pdf, number, width, zoom])

  const placeholder = Math.floor(width * zoom * ratio)
  return (
    <div className="pdfv-page" ref={holder} style={visible ? undefined : { width: Math.floor(width * zoom), height: placeholder }}>
      <canvas ref={canvas} aria-label={`${number}`} />
    </div>
  )
}

function PdfViewer({ document: doc, onClose }) {
  const t = useT()
  const [pdf, setPdf] = useState(null)
  const [pages, setPages] = useState(0)
  const [ratio, setRatio] = useState(1.414)
  const [zoom, setZoom] = useState(1)
  const [width, setWidth] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const scroller = useRef(null)

  // Load the file, then the pdf.js engine.
  useEffect(() => {
    let task
    let cancelled = false
    setBusy(true)
    setError('')
    Promise.all([
      api.get(`/pdf-library/documents/${doc.document_id}/view`, { responseType: 'arraybuffer', timeout: 180000 }),
      loadPdfjs(),
    ]).then(async ([response, pdfjs]) => {
      // pdf.js 6 closes a document through its loading task, not the document itself.
      task = pdfjs.getDocument({ data: new Uint8Array(response.data), isEvalSupported: false })
      const loaded = await task.promise
      if (cancelled) return task.destroy()
      const first = (await loaded.getPage(1)).getViewport({ scale: 1 })
      setRatio(first.height / first.width)
      setPages(loaded.numPages)
      setPdf(loaded)
      return undefined
    }).catch(async (failure) => {
      if (cancelled) return
      let message = 'Could not open this PDF.'
      // Error bodies come back as bytes because of the arraybuffer response type.
      const data = failure?.response?.data
      if (data instanceof ArrayBuffer) {
        try { message = JSON.parse(new TextDecoder().decode(data)).message || message } catch { /* keep default */ }
      } else if (failure?.name === 'PasswordException') {
        message = 'This PDF is protected with a password and cannot be opened here.'
      }
      setError(message)
    }).finally(() => { if (!cancelled) setBusy(false) })
    return () => {
      cancelled = true
      task?.destroy()
    }
  }, [doc.document_id])

  // Fit the page width to the window, and follow it when the window changes size.
  useEffect(() => {
    const element = scroller.current
    if (!element) return undefined
    const measure = () => setWidth(Math.max(240, Math.min(element.clientWidth - 32, 1000)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const closeOnEscape = useCallback((event) => { if (event.key === 'Escape') onClose() }, [onClose])
  useEffect(() => {
    window.addEventListener('keydown', closeOnEscape)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      document.body.style.overflow = overflow
    }
  }, [closeOnEscape])

  const zoomIndex = ZOOMS.indexOf(zoom)
  const download = async () => {
    try {
      const response = await api.get(`/pdf-library/documents/${doc.document_id}/download`, { responseType: 'blob', timeout: 180000 })
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }))
      const link = document.createElement('a')
      link.href = url
      link.download = `${doc.title}.pdf`
      link.click()
      window.URL.revokeObjectURL(url)
    } catch {
      setError('Could not download this PDF.')
    }
  }

  return (
    <div className={`pdfv ${doc.protected ? 'pdfv-protected' : ''}`} role="dialog" aria-modal="true" aria-label={doc.title}>
      <div className="pdfv-bar">
        <div className="pdfv-title">
          <strong>{doc.title}</strong>
          <span>
            {doc.section_name}
            {pages ? ` · ${pages === 1 ? t('1 page') : t('{n} pages', { n: pages })}` : ''}
            {doc.protected ? ` · 🔒 ${t('Protected')}` : ''}
          </span>
        </div>
        <div className="pdfv-tools">
          <button type="button" onClick={() => setZoom(ZOOMS[Math.max(0, zoomIndex - 1)])} disabled={zoomIndex <= 0} aria-label={t('Zoom out')}>−</button>
          <button type="button" className="pdfv-zoom" onClick={() => setZoom(1)} title={t('Fit to width')}>{Math.round(zoom * 100)}%</button>
          <button type="button" onClick={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, zoomIndex + 1)])} disabled={zoomIndex >= ZOOMS.length - 1} aria-label={t('Zoom in')}>＋</button>
          {doc.can_download && <button type="button" onClick={download}>{t('Download')}</button>}
          <button type="button" className="pdfv-close" onClick={onClose}>{t('Close')} ✕</button>
        </div>
      </div>
      {doc.protected && (
        <div className="pdfv-note">{t('Protected section: this PDF can be read here but not downloaded. Each copy shows your name, and every opening is recorded.')}</div>
      )}
      <div className="pdfv-scroll" ref={scroller} onContextMenu={(event) => event.preventDefault()}>
        {busy && <p className="pdfv-status">{t('Opening PDF…')}</p>}
        {error && <p className="pdfv-status pdfv-error">{translateServer(error)}</p>}
        {pdf && width > 0 && Array.from({ length: pages }, (_, index) => (
          <PdfPage key={index + 1} pdf={pdf} number={index + 1} width={width} zoom={zoom} ratio={ratio} />
        ))}
      </div>
    </div>
  )
}

export default PdfViewer
