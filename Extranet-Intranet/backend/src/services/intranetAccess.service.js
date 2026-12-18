import { query, withTransaction } from '../config/database.js'
import { isExternal, isStaff } from '../config/roles.js'
import { writeAudit } from './audit.js'
import { notify, notifyRoles } from './notification.service.js'

/**
 * Intranet access requests: a member (Extranet account) who chooses the Intranet asks for access,
 * and an administrator approves it with a staff role, or declines it.
 */

/** Who decides. HR may only give the roles it manages (employee, manager). */
export const ACCESS_APPROVER_ROLES = ['admin', 'tech_admin', 'hr']
const GRANTABLE = {
  admin: ['employee', 'manager', 'hr', 'finance'],
  tech_admin: ['employee', 'manager'],
  hr: ['employee', 'manager'],
}
export const grantableRoles = (approverRole) => GRANTABLE[approverRole] || []

const httpError = (status, message) => Object.assign(new Error(message), { status })

const REQUEST_FIELDS = `
  SELECT r.id, r.user_id, r.reason, r.status, r.previous_role, r.granted_role, r.decided_at, r.created_at,
         u.name, u.email, o.legal_name AS organization, d.name AS decided_by_name
  FROM intranet_access_requests r
  JOIN users u ON u.id = r.user_id
  LEFT JOIN organizations o ON o.org_id = u.org_id
  LEFT JOIN users d ON d.id = r.decided_by`

/** The person's latest request (or null). */
export async function myLatestRequest(userId) {
  const { rows } = await query(`${REQUEST_FIELDS} WHERE r.user_id = $1 ORDER BY r.created_at DESC LIMIT 1`, [userId])
  return rows[0] || null
}

/** Creates a request, or returns the one already waiting. Staff already have access. */
export async function requestAccess(user, reason) {
  if (isStaff(user.role)) throw httpError(409, 'You already have Intranet access.')
  if (!isExternal(user.role)) throw httpError(403, 'You do not have permission to perform this action.')

  const text = String(reason || '').trim().slice(0, 500) || null
  const { rows } = await query(
    `INSERT INTO intranet_access_requests (user_id, reason, previous_role) VALUES ($1, $2, $3)
     ON CONFLICT (user_id) WHERE status = 'PENDING' DO NOTHING RETURNING id`,
    [user.sub, text, user.role],
  )
  const created = Boolean(rows[0])
  if (created) {
    await writeAudit(user.sub, 'INTRANET_ACCESS_REQUESTED', 'intranet_access_requests', rows[0].id, { role: user.role })
    await notifyRoles(['admin', 'tech_admin', 'hr'], {
      type: 'access',
      title: `${user.name} asks for Intranet access`,
      body: text || user.email,
      link: '/intranet/user-management',
    }, user.sub)
  }
  return { created, request: await myLatestRequest(user.sub) }
}

/** Requests for the approvers' list: pending first, then the latest decisions. */
export async function listRequests() {
  const { rows } = await query(
    `${REQUEST_FIELDS}
     WHERE r.status = 'PENDING' OR r.decided_at > now() - interval '30 days'
     ORDER BY (r.status = 'PENDING') DESC, COALESCE(r.decided_at, r.created_at) DESC
     LIMIT 200`,
  )
  return rows
}

/** Approves (with a staff role) or declines a pending request. */
export async function decideRequest(approver, requestId, { approve, role }) {
  const id = Number(requestId)
  if (!Number.isInteger(id) || id <= 0) throw httpError(404, 'Request not found.')
  if (approve && !grantableRoles(approver.role).includes(role)) throw httpError(400, 'Role is not valid.')

  const result = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `SELECT r.id, r.user_id, u.status AS user_status FROM intranet_access_requests r JOIN users u ON u.id = r.user_id
       WHERE r.id = $1 AND r.status = 'PENDING' FOR UPDATE OF r`,
      [id],
    )
    const pending = rows[0]
    if (!pending) throw httpError(404, 'Request not found.')
    if (pending.user_id === approver.sub) throw httpError(403, 'You cannot decide your own request.')

    if (approve) {
      if (pending.user_status !== 'active') throw httpError(409, 'This account is not active.')
      const updated = await client.query(
        `UPDATE users SET role_id = (SELECT id FROM roles WHERE name = $2) WHERE id = $1
         AND EXISTS (SELECT 1 FROM roles WHERE name = $2)`,
        [pending.user_id, role],
      )
      if (!updated.rowCount) throw httpError(400, 'Role is not valid.')
    }
    await client.query(
      `UPDATE intranet_access_requests SET status = $2, granted_role = $3, decided_by = $4, decided_at = now() WHERE id = $1`,
      [id, approve ? 'APPROVED' : 'REJECTED', approve ? role : null, approver.sub],
    )
    return pending
  })

  await writeAudit(approver.sub, approve ? 'INTRANET_ACCESS_APPROVED' : 'INTRANET_ACCESS_REJECTED', 'users', result.user_id, approve ? { role } : {})
  await notify([result.user_id], approve
    ? { type: 'access', title: 'Intranet access approved', body: 'You can now open the Intranet.', link: '/intranet' }
    : { type: 'access', title: 'Intranet access declined', body: 'Your account stays on the Extranet. Contact Grupo Global if you think this is a mistake.', link: '/extranet' })
  return { id, status: approve ? 'APPROVED' : 'REJECTED' }
}
