import nodemailer from 'nodemailer'
import { config } from '../config/env.js'

// Resend over HTTPS (port 443). Hosts that block outgoing SMTP ports, such as Render's free plan,
// still let this through. Set RESEND_API_KEY to use it; otherwise SMTP is used.
const resendKey = () => String(process.env.RESEND_API_KEY || '').trim()

export function smtpConfigured() {
  return Boolean(resendKey() || (config.smtp.host && config.smtp.user))
}

let transporter = null
function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.port === 465,
      auth: { user: config.smtp.user, pass: config.smtp.pass },
      // A blocked or slow mail server must fail fast, not hold the request for minutes.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    })
  }
  return transporter
}

async function sendWithResend({ to, subject, text, attachments, replyTo }) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${resendKey()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: config.smtp.from,
      to: Array.isArray(to) ? to : [to],
      subject,
      text,
      ...(replyTo ? { reply_to: replyTo } : {}),
      ...(attachments ? {
        attachments: attachments.map((item) => ({
          filename: item.filename,
          content: Buffer.from(item.content).toString('base64'),
          ...(item.contentType ? { content_type: item.contentType } : {}),
        })),
      } : {}),
    }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({}))
    throw new Error(`Email provider refused the message (${response.status}): ${body.message || 'no details'}`)
  }
}

/** Sends a plain-text email, optionally with attachments. Throws if no email service is configured or delivery fails. */
export async function sendMail({ to, subject, text, attachments, replyTo }) {
  if (!smtpConfigured()) throw new Error('SMTP is not configured.')
  if (resendKey()) return sendWithResend({ to, subject, text, attachments, replyTo })
  await getTransporter().sendMail({ from: config.smtp.from, to, subject, text, ...(attachments ? { attachments } : {}), ...(replyTo ? { replyTo } : {}) })
}

export default { sendMail, smtpConfigured }
