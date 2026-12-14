import { randomBytes } from 'node:crypto'
import { config } from '../config/env.js'
import { sendMail, smtpConfigured } from './email.service.js'

/**
 * Password-setup links. One flow for every way an account reaches its owner
 * (organisation approval, an administrator re-sending access, forgotten password):
 * the link is emailed when email works; when it does not, the caller is told so
 * and gets the link back to hand over itself. Nothing fails silently.
 */

export function setupLinkFor(token) {
  return `${config.frontendOrigin}/reset-password?token=${token}`
}

/** Creates a new link for the user. Older unused links stop working. */
export async function issueSetupLink(db, userId, { hours = 168 } = {}) {
  const token = randomBytes(24).toString('hex')
  await db.query('UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL', [userId])
  await db.query(
    "INSERT INTO password_resets (user_id, token, expires_at) VALUES ($1, $2, now() + make_interval(hours => $3::int))",
    [userId, token, hours],
  )
  return { token, link: setupLinkFor(token) }
}

/** Emails the message. Returns { emailed, reason } and never throws. */
export async function deliverByEmail({ to, subject, text }) {
  if (!smtpConfigured()) return { emailed: false, reason: 'EMAIL_NOT_CONFIGURED' }
  try {
    await sendMail({ to, subject, text })
    return { emailed: true, reason: null }
  } catch (error) {
    return { emailed: false, reason: 'EMAIL_FAILED', error: error.message }
  }
}
