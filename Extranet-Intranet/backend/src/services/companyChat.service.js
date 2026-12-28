import { query } from '../config/database.js'
import { EXTERNAL_ROLES } from '../config/roles.js'

// Grupo Global's own organisations (their people already share the internal chat).
const INTERNAL_ORG_TYPES = ['PARENT', 'BUSINESS_UNIT']

/** Who from Grupo Global joins a company's room when it is created later: the approver, else the administrators. */
async function defaultStaff(db, orgId) {
  const { rows } = await db.query(
    `SELECT decided_by AS id FROM kyc_applications WHERE org_id = $1 AND decided_by IS NOT NULL
     ORDER BY decided_at DESC NULLS LAST LIMIT 1`,
    [orgId],
  )
  if (rows.length) return [rows[0].id]
  const admins = await db.query("SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'admin' AND u.status = 'active'")
  return admins.rows.map((row) => row.id)
}

/**
 * Makes sure a verified member company has its chat room with Grupo Global, and that all of the
 * company's active accounts are in it. `staffIds` join too; when left out, the approver (or the
 * administrators) join only if the room is new. `db` is a pool or a transaction client.
 * Returns the conversation id, or null when the company has no room (not verified, or internal).
 */
export async function ensureCompanyChat(orgId, { db = { query }, staffIds } = {}) {
  if (!orgId) return null
  const org = (await db.query('SELECT org_id, legal_name, org_type, verification_status FROM organizations WHERE org_id = $1', [orgId])).rows[0]
  if (!org || org.verification_status !== 'VERIFIED' || INTERNAL_ORG_TYPES.includes(org.org_type)) return null

  const created = await db.query(
    `INSERT INTO conversations (name, portal, org_id) VALUES ($1, 'extranet', $2)
     ON CONFLICT (org_id) WHERE org_id IS NOT NULL DO NOTHING RETURNING id`,
    [`${org.legal_name} · Grupo Global`, orgId],
  )
  const id = created.rows[0]?.id ?? (await db.query('SELECT id FROM conversations WHERE org_id = $1', [orgId])).rows[0].id
  const staff = staffIds ?? (created.rowCount ? await defaultStaff(db, orgId) : [])

  await db.query(
    `INSERT INTO conversation_members (conversation_id, user_id)
     SELECT $1, u.id FROM users u JOIN roles r ON r.id = u.role_id
     WHERE (u.org_id = $2 AND u.status = 'active' AND r.name = ANY($3)) OR u.id = ANY($4::int[])
     ON CONFLICT DO NOTHING`,
    [id, orgId, EXTERNAL_ROLES, staff],
  )
  return id
}
