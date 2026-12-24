import net from 'node:net'
import { query } from '../config/database.js'
import { notifyRoles } from './notification.service.js'

/**
 * Login map (client meeting, 11 Dec 2026): every sign-in is recorded with its IP address, an
 * approximate location and whether it came through a VPN, proxy, Tor or a data centre. Unusual
 * sign-ins alert the administrators. The location comes from the IP address only, so it is
 * approximate (usually the city of the internet provider), and VPN detection is never 100% sure:
 * a flag means "have a look", not "this is fraud".
 *
 * Location data comes from ipinfo.io when IPINFO_TOKEN is set. VPN/proxy/Tor flags need an ipinfo
 * plan with privacy detection. Without a token only the country is known, and only behind Cloudflare.
 */

const LOOKUP_TIMEOUT_MS = 3000
// A country counts as new when this person has not signed in from it in this many days.
const NEW_COUNTRY_DAYS = 180

export const ipIntelConfigured = () => Boolean(process.env.IPINFO_TOKEN?.trim())

/** Addresses inside a home, office or data-centre network have no public location. */
export function isPublicIp(ip) {
  const address = String(ip || '').replace(/^::ffff:/i, '')
  const family = net.isIP(address)
  if (!family) return false
  if (family === 4) {
    const [a, b] = address.split('.').map(Number)
    return !(a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224)
  }
  const lower = address.toLowerCase()
  return !(lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80'))
}

/** Asks ipinfo.io about one address. Returns null when it is not configured or does not answer. */
export async function lookupIp(ip) {
  if (!ipIntelConfigured() || !isPublicIp(ip)) return null
  try {
    const response = await fetch(`https://ipinfo.io/${encodeURIComponent(ip)}?token=${encodeURIComponent(process.env.IPINFO_TOKEN.trim())}`, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) return null
    const data = await response.json()
    const [latitude, longitude] = String(data.loc || '').split(',').map(Number)
    const privacy = data.privacy || {}
    const known = (value) => (typeof value === 'boolean' ? value : null)
    return {
      country_code: /^[A-Z]{2}$/.test(data.country || '') ? data.country : null,
      region: data.region ? String(data.region).slice(0, 120) : null,
      city: data.city ? String(data.city).slice(0, 120) : null,
      latitude: Number.isFinite(latitude) ? latitude : null,
      longitude: Number.isFinite(longitude) ? longitude : null,
      network: data.org ? String(data.org).slice(0, 200) : null,
      is_vpn: known(privacy.vpn),
      is_proxy: known(privacy.proxy),
      is_tor: known(privacy.tor),
      is_hosting: known(privacy.hosting),
    }
  } catch {
    return null
  }
}

/** The country Cloudflare reports, used when there is no lookup service. */
function edgeCountry(req) {
  if (process.env.CLOUDFLARE_ENABLED !== 'true') return null
  const country = String(req?.get?.('cf-ipcountry') || '').toUpperCase()
  return /^[A-Z]{2}$/.test(country) && !['XX', 'T1'].includes(country) ? country : null
}

async function flagsFor(userId, eventId, place) {
  const flags = []
  if (place.is_vpn) flags.push('VPN')
  if (place.is_proxy) flags.push('PROXY')
  if (place.is_tor) flags.push('TOR')
  if (place.is_hosting && !place.is_vpn && !place.is_proxy) flags.push('HOSTING')
  if (place.country_code) {
    const { rows } = await query(
      `SELECT COUNT(*) FILTER (WHERE country_code IS NOT NULL)::int AS known,
              COUNT(*) FILTER (WHERE country_code = $3)::int AS here
       FROM login_events WHERE user_id = $1 AND event_id <> $2 AND created_at > now() - make_interval(days => $4)`,
      [userId, eventId, place.country_code, NEW_COUNTRY_DAYS],
    )
    // Only a change of country is unusual; the very first sign-in is not.
    if (rows[0].known > 0 && rows[0].here === 0) flags.push('NEW_COUNTRY')
  }
  return flags
}

// Every sign-in by someone else is shown to the Super Administrator (client, 22 Dec 2026), at most once
// per person in this many hours so the bell does not fill up when someone signs in again and again.
const SIGN_IN_NOTICE_HOURS = 2
const ROLE_NAMES = {
  admin: 'Super Administrator', tech_admin: 'Technical Administrator', hr: 'HR Manager', finance: 'Finance Manager',
  manager: 'Manager / Delegate', employee: 'Employee / Delegate', partner: 'Partner company', client: 'Client company',
  supplier: 'Supplier / Vendor', investor: 'Confidential Investor',
}

/** True when this person already signed in (and was announced) within the last few hours. */
async function signedInRecently(userId, eventId) {
  const { rows } = await query(
    `SELECT 1 FROM login_events WHERE user_id = $1 AND event_id <> $2
       AND created_at > now() - make_interval(hours => $3) LIMIT 1`,
    [userId, eventId, SIGN_IN_NOTICE_HOURS],
  )
  return rows.length > 0
}

const FLAG_TEXT = { VPN: 'VPN', PROXY: 'proxy', TOR: 'Tor', HOSTING: 'data centre', NEW_COUNTRY: 'new country' }

/** Looks up the address, stores the result and alerts the administrators when something is unusual. */
async function enrich(eventId, user, ip, fallbackCountry) {
  const place = (await lookupIp(ip)) || { country_code: fallbackCountry }
  const flags = await flagsFor(user.id, eventId, place)
  await query(
    `UPDATE login_events SET country_code = $2, region = $3, city = $4, latitude = $5, longitude = $6, network = $7,
            is_vpn = $8, is_proxy = $9, is_tor = $10, is_hosting = $11, flags = $12
     WHERE event_id = $1`,
    [eventId, place.country_code || null, place.region || null, place.city || null, place.latitude ?? null, place.longitude ?? null,
      place.network || null, place.is_vpn ?? null, place.is_proxy ?? null, place.is_tor ?? null, place.is_hosting ?? null, flags],
  )
  if (flags.length) {
    const where = [place.city, place.country_code].filter(Boolean).join(', ') || ip || 'unknown location'
    await notifyRoles(['admin'], {
      type: 'security',
      title: 'Unusual sign-in',
      body: `${user.name} signed in from ${where} (${flags.map((flag) => FLAG_TEXT[flag]).join(', ')}).`,
      link: '/intranet/login-map',
    })
  } else if (user.role !== 'admin' && !(await signedInRecently(user.id, eventId))) {
    const where = [place.city, place.country_code].filter(Boolean).join(', ') || 'unknown location'
    await notifyRoles(['admin'], {
      type: 'security',
      title: 'Sign-in',
      body: `${user.name} (${ROLE_NAMES[user.role] || user.role || 'User'}) signed in from ${where}.`,
      link: '/intranet/login-map',
    }, user.id)
  }
  return flags
}

/**
 * Records a successful sign-in. The row is written at once; the location lookup runs afterwards so a
 * slow lookup service never delays signing in. Never throws. `done` settles when the lookup has finished
 * (wrapped in an object, so awaiting recordLogin does not wait for it).
 */
export async function recordLogin(user, req, method) {
  try {
    const ip = req?.ip ? String(req.ip).replace(/^::ffff:/i, '').slice(0, 64) : null
    const { rows } = await query(
      'INSERT INTO login_events (user_id, method, ip) VALUES ($1, $2, $3) RETURNING event_id',
      [user.id, String(method || 'password').slice(0, 30), ip],
    )
    return { done: enrich(rows[0].event_id, user, ip, edgeCountry(req)).catch(() => []) }
  } catch {
    return { done: Promise.resolve([]) }
  }
}

/** Sign-ins of the last `days` days for the administrators' map, newest first. */
export async function listLogins({ days = 30, flaggedOnly = false } = {}) {
  const { rows } = await query(
    `SELECT e.event_id, e.method, e.ip, e.country_code, e.region, e.city, e.latitude, e.longitude, e.network,
            e.is_vpn, e.is_proxy, e.is_tor, e.is_hosting, e.flags, e.created_at,
            u.id AS user_id, u.name, u.email, r.name AS role, o.legal_name AS organization
     FROM login_events e
     JOIN users u ON u.id = e.user_id
     JOIN roles r ON r.id = u.role_id
     LEFT JOIN organizations o ON o.org_id = u.org_id
     WHERE e.created_at > now() - make_interval(days => $1) AND ($2 = false OR cardinality(e.flags) > 0)
     ORDER BY e.created_at DESC
     LIMIT 1000`,
    [days, flaggedOnly],
  )
  return rows
}

/** Deletes sign-in records older than LOGIN_EVENT_RETENTION_DAYS (default one year). */
export async function pruneLoginEvents() {
  const days = Math.max(30, Number(process.env.LOGIN_EVENT_RETENTION_DAYS || 365))
  const { rowCount } = await query('DELETE FROM login_events WHERE created_at < now() - make_interval(days => $1)', [days])
  return rowCount
}
