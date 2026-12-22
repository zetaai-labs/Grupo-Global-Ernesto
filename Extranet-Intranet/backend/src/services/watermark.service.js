import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'

// The built-in PDF font only knows Western European letters; anything else becomes "?".
const printable = (code) => (code >= 32 && code <= 126) || (code >= 160 && code <= 255)
const safeText = (text) => Array.from(String(text ?? ''), (ch) => (printable(ch.codePointAt(0)) ? ch : '?')).join('')

/**
 * Stamps every page of a PDF with who downloaded it and when, so a leaked copy shows
 * where it came from. Returns the new PDF bytes, or null when the file cannot be stamped
 * (not a real PDF, or password-protected).
 */
export async function watermarkPdf(bytes, details) {
  try {
    return await stamp(bytes, details)
  } catch {
    return null
  }
}

async function stamp(bytes, { name, email, at = new Date(), action = 'Downloaded', who: fallbackName = 'Investor', producer = 'Grupo Global Investor Vault' }) {
  const pdf = await PDFDocument.load(bytes)
  if (pdf.getPageCount() === 0) return null
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const date = at.toISOString().slice(0, 16).replace('T', ' ')
  const who = safeText(`${name || fallbackName} · ${email || ''}`)
  const diagonal = safeText(`CONFIDENTIAL · ${who} · ${date} UTC`)
  const footer = safeText(`Grupo Global · Confidential copy for ${who} · ${action} ${date} UTC · Do not share`)

  for (const page of pdf.getPages()) {
    const { width, height } = page.getSize()
    const size = Math.max(10, Math.min(22, (Math.hypot(width, height) * 0.8) / Math.max(diagonal.length, 1) * 1.9))
    page.drawText(diagonal, {
      x: width * 0.08,
      y: height * 0.2,
      size,
      font,
      color: rgb(0.6, 0.6, 0.6),
      opacity: 0.25,
      rotate: degrees((Math.atan2(height, width) * 180) / Math.PI),
    })
    page.drawText(footer, { x: 20, y: 12, size: 7, font, color: rgb(0.45, 0.45, 0.45), opacity: 0.8 })
  }
  pdf.setProducer(producer)
  return Buffer.from(await pdf.save())
}

export default { watermarkPdf }
