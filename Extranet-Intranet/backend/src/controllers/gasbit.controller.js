import { z } from 'zod'
import { query } from '../config/database.js'
import { writeAudit } from '../services/audit.js'
import { notify, notifyRoles } from '../services/notification.service.js'
import { EXTERNAL_ROLES } from '../config/roles.js'

/**
 * Grupo Global Gatsbie: the way into Gatsbie goes through this platform. A member asks for access,
 * the Super Administrator approves it, and every entry is recorded (who and when). What a member
 * does inside Gatsbie itself is only visible if Gatsbie later offers an API or single sign-on.
 */

// Grupo Global's own Gatsbie referral link; GASBIT_URL can replace it.
const DEFAULT_URL = 'https://gatsbie.net/auth?ref=pe370dfe5'
const STATUSES = ['APPROVED', 'DENIED', 'REVOKED']
const isAdmin = (user) => user?.role === 'admin'
const fail = (res, status, message) => res.status(status).json({ message })

export function gasbitUrl() {
  const value = String(process.env.GASBIT_URL || DEFAULT_URL).trim()
  try {
    return new URL(value).protocol === 'https:' ? value : null
  } catch {
    return null
  }
}

async function accessOf(userId) {
  const { rows } = await query(
    `SELECT a.status, a.reason, a.decision_note, a.decided_at, a.created_at,
            (SELECT COUNT(*)::int FROM gasbit_visits v WHERE v.user_id = a.user_id) AS visits,
            (SELECT MAX(v.created_at) FROM gasbit_visits v WHERE v.user_id = a.user_id) AS last_visit
     FROM gasbit_access a WHERE a.user_id = $1`,
    [userId],
  )
  return rows[0] || null
}

/** The signed-in person's own access. The Super Administrator always has access. */
export async function myGasbit(req, res) {
  const access = await accessOf(req.user.sub)
  const status = isAdmin(req.user) ? 'APPROVED' : (access?.status || 'NONE')
  return res.json({ data: { status, available: Boolean(gasbitUrl()), access, is_admin: isAdmin(req.user) } })
}

const requestSchema = z.object({ reason: z.string().trim().min(3).max(500) })

export async function requestGasbit(req, res) {
  const parsed = requestSchema.safeParse(req.body)
  if (!parsed.success) return fail(res, 400, 'Write in a few words why you want to join Gatsbie.')
  if (isAdmin(req.user)) return fail(res, 400, 'The Super Administrator already has access.')
  const current = await accessOf(req.user.sub)
  if (current?.status === 'APPROVED') return fail(res, 409, 'You already have access to Gatsbie.')
  if (current?.status === 'PENDING') return fail(res, 409, 'Your request is already waiting for approval.')
  await query(
    `INSERT INTO gasbit_access (id, user_id, status, reason) VALUES (gen_random_uuid(), $1, 'PENDING', $2)
     ON CONFLICT (user_id) DO UPDATE SET status = 'PENDING', reason = EXCLUDED.reason, decision_note = NULL,
       decided_by = NULL, decided_at = NULL, updated_at = now()`,
    [req.user.sub, parsed.data.reason],
  )
  await writeAudit(req.user.sub, 'GASBIT_ACCESS_REQUESTED', 'gasbit_access', String(req.user.sub))
  await notifyRoles(['admin'], {
    type: 'gasbit',
    title: `Gatsbie access request: ${req.user.name || req.user.email}`,
    body: parsed.data.reason.slice(0, 140),
    link: '/intranet/gatsbie',
  })
  return res.status(201).json({ message: 'Request sent. Grupo Global will review it.' })
}

/** Opens Gatsbie: only for approved members, and every entry is recorded. */
export async function openGasbit(req, res) {
  const url = gasbitUrl()
  if (!url) return fail(res, 503, 'The Gatsbie link is not set up yet.')
  if (!isAdmin(req.user)) {
    const access = await accessOf(req.user.sub)
    if (access?.status !== 'APPROVED') {
      await writeAudit(req.user.sub, 'GASBIT_ENTRY_REFUSED', 'gasbit_access', String(req.user.sub), { status: access?.status || 'NONE' })
      return fail(res, 403, 'Ask for access first. Grupo Global approves who enters Gatsbie.')
    }
  }
  await query('INSERT INTO gasbit_visits (id, user_id, ip) VALUES (gen_random_uuid(), $1, $2)', [req.user.sub, req.ip])
  await writeAudit(req.user.sub, 'GASBIT_ENTERED', 'gasbit_access', String(req.user.sub), { ip: req.ip })
  return res.json({ data: { url } })
}

/** Super Administrator: every request and member, with their entries. */
export async function listGasbit(req, res) {
  if (!isAdmin(req.user)) return fail(res, 403, 'You do not have permission to perform this action.')
  const [people, visits, totals] = await Promise.all([
    query(
      `SELECT a.user_id, a.status, a.reason, a.decision_note, a.created_at, a.decided_at, a.updated_at,
              u.name, u.email, r.name AS role, o.legal_name AS organization, d.name AS decided_by_name,
              (SELECT COUNT(*)::int FROM gasbit_visits v WHERE v.user_id = a.user_id) AS visits,
              (SELECT MAX(v.created_at) FROM gasbit_visits v WHERE v.user_id = a.user_id) AS last_visit
       FROM gasbit_access a
       JOIN users u ON u.id = a.user_id
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN organizations o ON o.org_id = u.org_id
       LEFT JOIN users d ON d.id = a.decided_by
       ORDER BY (a.status = 'PENDING') DESC, a.updated_at DESC`,
    ),
    query(
      `SELECT v.created_at, v.ip, u.name, u.email, r.name AS role
       FROM gasbit_visits v LEFT JOIN users u ON u.id = v.user_id LEFT JOIN roles r ON r.id = u.role_id
       ORDER BY v.created_at DESC LIMIT 200`,
    ),
    query(
      `SELECT COUNT(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS last_30_days,
              COUNT(DISTINCT user_id) FILTER (WHERE created_at > now() - interval '30 days')::int AS people_30_days
       FROM gasbit_visits`,
    ),
  ])
  return res.json({ data: { people: people.rows, visits: visits.rows, totals: totals.rows[0], url: gasbitUrl() } })
}

const decideSchema = z.object({
  status: z.enum(STATUSES),
  note: z.string().trim().max(500).optional(),
})

/** Super Administrator: approve, refuse, or take access away again. */
export async function decideGasbit(req, res) {
  if (!isAdmin(req.user)) return fail(res, 403, 'You do not have permission to perform this action.')
  const userId = Number(req.params.userId)
  if (!Number.isInteger(userId) || userId <= 0) return fail(res, 400, 'Invalid user id.')
  const parsed = decideSchema.safeParse(req.body)
  if (!parsed.success) return fail(res, 400, 'Choose approve, refuse or remove access.')
  const { status, note } = parsed.data
  if (status === 'DENIED' && !note) return fail(res, 400, 'Write why the request is refused.')
  const { rowCount } = await query(
    `UPDATE gasbit_access SET status = $2, decision_note = $3, decided_by = $4, decided_at = now(), updated_at = now()
     WHERE user_id = $1`,
    [userId, status, note || null, req.user.sub],
  )
  if (!rowCount) return fail(res, 404, 'No Gatsbie request from this person.')
  await writeAudit(req.user.sub, `GASBIT_ACCESS_${status}`, 'gasbit_access', String(userId), { note: note || null })
  const titles = {
    APPROVED: 'Your Gatsbie access is approved',
    DENIED: 'Your Gatsbie access request was not approved',
    REVOKED: 'Your Gatsbie access was removed',
  }
  const role = (await query('SELECT r.name AS role FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1', [userId])).rows[0]?.role
  const link = EXTERNAL_ROLES.includes(role) ? '/extranet/gatsbie' : '/intranet/gatsbie'
  await notify([userId], { type: 'gasbit', title: titles[status], body: note || null, link })
  return res.json({ message: status === 'APPROVED' ? 'Access approved.' : status === 'DENIED' ? 'Request refused.' : 'Access removed.' })
}
