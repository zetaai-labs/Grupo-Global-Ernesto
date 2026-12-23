import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { config } from '../config/env.js'
import { query } from '../config/database.js'

/**
 * Google Calendar for bookings (client, 23 Dec 2026). A director connects their own Google Calendar once;
 * the platform then reads when they are busy (never what their meetings are about) and adds each booking
 * to their calendar.
 *
 * It reuses the Google sign-in app (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET). In Google Cloud, that app
 * needs the Google Calendar API switched on and this address added as an authorised redirect URI:
 *   <OAUTH_PUBLIC_URL>/api/bookings/google/callback   (or set GOOGLE_CALENDAR_REDIRECT_URI)
 * Tokens are stored encrypted with a key derived from STORAGE_ENCRYPTION_KEY.
 */

const SCOPES = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.freebusy',
  'https://www.googleapis.com/auth/calendar.events',
]
const PREFIX = 'enc:v1:'
const TIMEOUT_MS = 8000
const env = (name) => String(process.env[name] || '').trim()
const authBase = () => env('GOOGLE_OAUTH_BASE') || 'https://accounts.google.com' // tests use a stand-in
const tokenUrl = () => env('GOOGLE_TOKEN_URL') || 'https://oauth2.googleapis.com/token'
const apiBase = () => env('GOOGLE_CALENDAR_API') || 'https://www.googleapis.com/calendar/v3'

export function calendarRedirectUri() {
  const own = env('GOOGLE_CALENDAR_REDIRECT_URI')
  if (own) return own
  const base = env('OAUTH_PUBLIC_URL').replace(/\/$/, '')
  return base ? `${base}/api/bookings/google/callback` : ''
}

/** True when directors can connect a Google Calendar. */
export const googleCalendarConfigured = () => Boolean(
  env('GOOGLE_CLIENT_ID') && env('GOOGLE_CLIENT_SECRET') && calendarRedirectUri() && config.storage.encryptionKey,
)

// ---------------------------------------------------------------- token encryption
function key() {
  return Buffer.from(hkdfSync('sha256', Buffer.from(config.storage.encryptionKey, 'base64'), Buffer.alloc(0), 'google-calendar-v1', 32))
}

export function seal(text) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key(), iv)
  const body = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()])
  return `${PREFIX}${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${body.toString('base64')}`
}

export function unseal(value) {
  if (typeof value !== 'string' || !value.startsWith(PREFIX)) return null
  try {
    const [iv, tag, body] = value.slice(PREFIX.length).split(':')
    const decipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'))
    decipher.setAuthTag(Buffer.from(tag, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}

// ---------------------------------------------------------------- connect (OAuth)
const stateKey = () => createHmac('sha256', config.jwtSecret).update('gg-google-calendar-state-v1').digest()

export function signState(userId, ttlSeconds = 600) {
  const payload = Buffer.from(JSON.stringify({ u: userId, n: randomBytes(8).toString('hex'), e: Math.floor(Date.now() / 1000) + ttlSeconds })).toString('base64url')
  return `${payload}.${createHmac('sha256', stateKey()).update(payload).digest('base64url')}`
}

export function readState(state) {
  if (typeof state !== 'string' || state.length > 300) return null
  const [payload, mac] = state.split('.')
  if (!payload || !mac) return null
  const expected = createHmac('sha256', stateKey()).update(payload).digest()
  const given = Buffer.from(mac, 'base64url')
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return data.e > Date.now() / 1000 && Number.isInteger(data.u) ? { userId: data.u } : null
  } catch {
    return null
  }
}

/** The Google page where the director allows the platform to see their calendar. */
export function consentUrl(userId, loginHint) {
  const params = new URLSearchParams({
    client_id: env('GOOGLE_CLIENT_ID'),
    redirect_uri: calendarRedirectUri(),
    response_type: 'code',
    scope: SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state: signState(userId),
  })
  if (loginHint) params.set('login_hint', loginHint)
  return `${authBase()}/o/oauth2/v2/auth?${params}`
}

async function googleFetch(url, options = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function tokenRequest(body) {
  const response = await googleFetch(tokenUrl(), {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env('GOOGLE_CLIENT_ID'), client_secret: env('GOOGLE_CLIENT_SECRET'), ...body }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    const error = new Error(data.error_description || data.error || `Google answered ${response.status}`)
    error.code = data.error || 'google_error'
    throw error
  }
  return data
}

/** The email inside Google's ID token. It came straight from Google's token endpoint over TLS. */
function emailFromIdToken(idToken) {
  try {
    return JSON.parse(Buffer.from(String(idToken).split('.')[1], 'base64url').toString('utf8')).email || null
  } catch {
    return null
  }
}

/** Finishes the connection: swaps Google's one-time code for tokens and stores them encrypted. */
export async function completeConnection(userId, code) {
  const tokens = await tokenRequest({ code, grant_type: 'authorization_code', redirect_uri: calendarRedirectUri() })
  const granted = String(tokens.scope || '').split(' ')
  if (!granted.includes('https://www.googleapis.com/auth/calendar.freebusy')) {
    const error = new Error('Calendar access was not allowed.')
    error.code = 'scope_missing'
    throw error
  }
  if (!tokens.refresh_token) {
    const error = new Error('Google did not give a lasting connection.')
    error.code = 'no_refresh_token'
    throw error
  }
  const email = emailFromIdToken(tokens.id_token)
  await query(
    `INSERT INTO google_calendar_links (link_id, user_id, google_email, refresh_token, access_token, access_expires_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, now() + make_interval(secs => $5))
     ON CONFLICT (user_id) DO UPDATE SET google_email = EXCLUDED.google_email, refresh_token = EXCLUDED.refresh_token,
       access_token = EXCLUDED.access_token, access_expires_at = EXCLUDED.access_expires_at, last_error = NULL`,
    [userId, email, seal(tokens.refresh_token), seal(tokens.access_token), Math.max(60, Number(tokens.expires_in) || 3600) - 60],
  )
  return { email }
}

export async function connectionFor(userId) {
  const { rows } = await query(
    'SELECT google_email, last_sync_at, last_error, created_at FROM google_calendar_links WHERE user_id = $1',
    [userId],
  )
  return rows[0] || null
}

/** Removes the connection and asks Google to forget the permission. */
export async function disconnect(userId) {
  const { rows } = await query('DELETE FROM google_calendar_links WHERE user_id = $1 RETURNING refresh_token', [userId])
  const token = rows[0] && unseal(rows[0].refresh_token)
  if (token) {
    await googleFetch(`${tokenUrl().replace(/\/token$/, '/revoke')}?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {})
  }
  return rows.length > 0
}

/** A working access token for the person, renewed when it has expired. Null when not connected. */
async function accessToken(userId) {
  const { rows } = await query(
    'SELECT refresh_token, access_token, access_expires_at FROM google_calendar_links WHERE user_id = $1',
    [userId],
  )
  const link = rows[0]
  if (!link) return null
  if (link.access_token && link.access_expires_at && new Date(link.access_expires_at) > new Date()) {
    const current = unseal(link.access_token)
    if (current) return current
  }
  const refresh = unseal(link.refresh_token)
  if (!refresh) return null
  try {
    const tokens = await tokenRequest({ refresh_token: refresh, grant_type: 'refresh_token' })
    await query(
      `UPDATE google_calendar_links SET access_token = $2, access_expires_at = now() + make_interval(secs => $3), last_error = NULL
       WHERE user_id = $1`,
      [userId, seal(tokens.access_token), Math.max(60, Number(tokens.expires_in) || 3600) - 60],
    )
    return tokens.access_token
  } catch (error) {
    // invalid_grant: the person removed the permission in Google, or it expired. They must connect again.
    await query('UPDATE google_calendar_links SET last_error = $2 WHERE user_id = $1', [userId, error.code === 'invalid_grant' ? 'DISCONNECTED' : 'GOOGLE_UNAVAILABLE'])
    return null
  }
}

/**
 * Busy periods from the person's Google Calendar between two times: [{ start, end }] as Dates.
 * Returns null when there is no working connection (the caller then uses the platform calendar only).
 */
export async function busyTimes(userId, from, to) {
  const token = await accessToken(userId)
  if (!token) return null
  try {
    const response = await googleFetch(`${apiBase()}/freeBusy`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), items: [{ id: 'primary' }] }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      const reason = data?.error?.errors?.[0]?.reason
      await query('UPDATE google_calendar_links SET last_error = $2 WHERE user_id = $1', [userId, reason === 'accessNotConfigured' ? 'API_OFF' : 'GOOGLE_UNAVAILABLE'])
      return null
    }
    const calendar = data.calendars?.primary || {}
    if (calendar.errors?.length) return null
    await query('UPDATE google_calendar_links SET last_sync_at = now(), last_error = NULL WHERE user_id = $1', [userId])
    return (calendar.busy || []).map((slot) => ({ start: new Date(slot.start), end: new Date(slot.end) }))
  } catch {
    return null
  }
}

/** Adds a booking to the person's Google Calendar. Returns Google's event id, or null. */
export async function addEvent(userId, { title, description, start, end }) {
  const token = await accessToken(userId)
  if (!token) return null
  try {
    const response = await googleFetch(`${apiBase()}/calendars/primary/events`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        summary: title,
        description,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
        source: { title: 'Grupo Global', url: `${config.frontendOrigin}/intranet/bookings` },
      }),
    })
    if (!response.ok) return null
    return (await response.json()).id || null
  } catch {
    return null
  }
}

export async function removeEvent(userId, eventId) {
  if (!eventId) return
  const token = await accessToken(userId)
  if (!token) return
  await googleFetch(`${apiBase()}/calendars/primary/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${token}` },
  }).catch(() => {})
}
