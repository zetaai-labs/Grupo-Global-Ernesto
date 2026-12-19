// One message box per page shows both confirmations and errors. Errors are red by default; a text passed
// through ok() is a confirmation and is shown in green, so a success never looks like a failure.
const confirmations = new Set()

export function ok(text) {
  if (text) confirmations.add(text)
  return text
}

/** The class of a page's message box: `noticeClass(notice, 'zx-notice')`. */
export function noticeClass(text, extra = '') {
  return ['cloud-notice', extra, confirmations.has(text) && 'is-ok'].filter(Boolean).join(' ')
}
