import { query } from '../config/database.js'
import { config } from '../config/env.js'
import { withRegion } from '../services/scope.js'
import { smtpConfigured } from '../services/email.service.js'
import { storageDriver } from '../services/storage.service.js'
import { vaultConfigured } from '../services/vault.service.js'
import { imapConfigured } from '../jobs/emailSync.job.js'
import { requiredTier } from './governance.controller.js'
import { MFA_REQUIRED_ROLES } from '../config/roles.js'
import { permittedFolderIds } from '../middleware/folderPermission.js'

async function scopedCount(req, base) {
  const scoped = withRegion(req, `SELECT COUNT(*)::int AS total FROM ${base}`, [])
  const { rows } = await query(scoped.sql, scoped.params)
  return rows[0].total
}

const single = async (sql, params) => (await query(sql, params)).rows[0]

export async function getDashboard(req, res) {
  const permitted = await permittedFolderIds(req)
  const inFolders = (column) => (permitted ? ` AND ${column} IN (${permitted.map(Number).join(',') || 'NULL'})` : '')
  const [folders, files, workflows, pending, emails] = await Promise.all([
    scopedCount(req, `folders WHERE deleted_at IS NULL${inFolders('id')}`),
    scopedCount(req, `files WHERE deleted_at IS NULL${inFolders('folder_id')}`),
    scopedCount(req, 'workflows WHERE 1=1'),
    scopedCount(req, "workflows WHERE status = 'pending'"),
    single('SELECT COUNT(*)::int AS total FROM emails WHERE user_id = $1', [req.user.sub]).then((row) => row.total),
  ])

  const data = { folders, files, workflows, pendingApprovals: pending, emails }

  if (req.user.role === 'admin') {
    data.users = (await single("SELECT COUNT(*)::int AS total FROM users WHERE status = 'active'")).total
    data.roles = (await single('SELECT COUNT(*)::int AS total FROM roles')).total
  }

  return res.json({ data })
}

// ---------------------------------------------------------------------------
// Role consoles (Schema Document §3: Presidential, DevOps, HR, Delegate)
// ---------------------------------------------------------------------------

async function presidentialConsole() {
  const [orgs, crm, projects, investors, prospects, revenue, attention, recent, signins] = await Promise.all([
    single(`SELECT COUNT(*) FILTER (WHERE verification_status = 'VERIFIED')::int AS verified,
                   COUNT(*) FILTER (WHERE verification_status = 'PENDING')::int AS pending FROM organizations`),
    single(`SELECT COALESCE(SUM(estimated_value_eur) FILTER (WHERE pipeline_stage IN ('LEAD', 'PROPOSAL', 'DUE_DILIGENCE')), 0)::float AS open_value,
                   COALESCE(SUM(estimated_value_eur) FILTER (WHERE pipeline_stage = 'ACTIVE_CONTRACT'), 0)::float AS active_value
            FROM crm_relationships`),
    single(`SELECT COUNT(*) FILTER (WHERE phase <> 'COMPLETED')::int AS active FROM projects_programs`),
    single("SELECT COUNT(*)::int AS total FROM investors_vault WHERE status = 'ACTIVE'"),
    // Prospects from an imported investor list that are still open (not yet an investor record, not declined).
    single("SELECT COUNT(*)::int AS total FROM vault_prospects WHERE investor_id IS NULL AND stage NOT IN ('NOT_INTERESTED', 'OPTED_OUT')"),
    single(`SELECT COALESCE(SUM(CASE WHEN kind = 'SALE' THEN amount_eur ELSE -amount_eur END), 0)::float AS total
            FROM membership_revenue_shares WHERE booked_at >= date_trunc('year', now())`),
    attentionItems(),
    recentActivity(),
    recentSignIns(),
  ])
  return {
    console: 'PRESIDENTIAL',
    title: 'Presidential Master Console',
    attention,
    recent,
    signins,
    cards: [
      { label: 'Member companies', value: orgs.verified, note: '{count} waiting for approval', noteValues: { count: orgs.pending }, link: '/intranet/organizations' },
      { label: 'Membership revenue this year', value: revenue.total, format: 'eur', note: 'Paid memberships, before the 50/50 split', link: '/intranet/billing' },
      { label: 'Open pipeline', value: crm.open_value, format: 'eur', note: 'Lead → due diligence', link: '/intranet/crm' },
      { label: 'Active contracts', value: crm.active_value, format: 'eur', note: 'CRM value', link: '/intranet/crm' },
      { label: 'Active projects', value: projects.active, note: 'Across corridors', link: '/intranet/projects' },
      { label: 'Investors in vault', value: investors.total + prospects.total, note: '{signed} signed · {prospects} prospects to contact', noteValues: { signed: investors.total, prospects: prospects.total }, link: '/intranet/investor-vault' },
    ],
  }
}

/** What the Super Admin should act on now. Only items with something waiting are returned. */
async function attentionItems() {
  const [kyc, approvals, visitors, mfa, privacy, sanctions, alerts, unusual] = await Promise.all([
    single("SELECT COUNT(*)::int AS total FROM organizations WHERE verification_status = 'PENDING'"),
    single("SELECT COUNT(*)::int AS total FROM workflows WHERE status = 'pending'"),
    single("SELECT COUNT(*)::int AS total FROM assistant_contact_requests WHERE status = 'OPEN'"),
    single(
      `SELECT COUNT(*)::int AS total FROM users u JOIN roles r ON r.id = u.role_id
       WHERE u.status = 'active' AND NOT u.mfa_enabled AND r.name = ANY($1::text[])`,
      [MFA_REQUIRED_ROLES],
    ),
    single(`SELECT COUNT(*)::int AS total FROM users u JOIN roles r ON r.id = u.role_id
            WHERE u.status = 'active' AND r.name <> 'admin' AND u.privacy_version IS NULL`),
    single("SELECT COUNT(*)::int AS total FROM governance_sanctions WHERE status = 'ACTIVE'"),
    single(`SELECT COUNT(*)::int AS total FROM audit_logs
            WHERE action IN ('VAULT_UNAUTHORIZED_ATTEMPT', 'WEBHOOK_SIGNATURE_REJECTED') AND created_at > now() - interval '7 days'`),
    single("SELECT COUNT(*)::int AS total FROM login_events WHERE cardinality(flags) > 0 AND created_at > now() - interval '7 days'"),
  ])
  return [
    { key: 'kyc', count: kyc.total, label: 'Companies waiting for approval', action: 'Review now', link: '/intranet/organizations' },
    { key: 'approvals', count: approvals.total, label: 'Approval requests open', action: 'Open AutoFlow', link: '/intranet/autoflow' },
    { key: 'visitors', count: visitors.total, label: 'Visitors waiting for an answer', action: 'Answer', link: '/intranet/assistant-knowledge' },
    { key: 'mfa', count: mfa.total, label: 'Admin, HR or Finance accounts without two-step sign-in', action: 'See accounts', link: '/intranet/user-management' },
    { key: 'privacy', count: privacy.total, label: 'People who have not accepted the privacy policy yet', action: 'See accounts', link: '/intranet/user-management' },
    { key: 'sanctions', count: sanctions.total, label: 'Active Code of Ethics sanctions', action: 'View', link: '/intranet/ethics' },
    { key: 'signins', count: unusual.total, label: 'Unusual sign-ins in the last 7 days', action: 'Open the login map', link: '/intranet/login-map', alert: true },
    { key: 'security', count: alerts.total, label: 'Blocked security attempts in the last 7 days', action: 'Check', link: '/intranet/audit-log', alert: true },
  ].filter((item) => item.count > 0)
}

/**
 * Business actions worth showing on the home page, in plain words. Sign-ins, views, exports and
 * system jobs stay in the Audit Log only, so the home page reads like a short news feed.
 */
const ACTIVITY_LABELS = {
  USER_CREATED: 'Added a user',
  ORGANIZATION_CREATED: 'Added a company',
  KYC_PRE_REGISTRATION: 'Registered a company',
  KYC_SUBMITTED: 'Sent company documents for approval',
  ORGANIZATION_APPROVED: 'Approved a company',
  ORGANIZATION_REJECTED: 'Rejected a company',
  FILE_UPLOADED: 'Uploaded a file',
  FOLDER_CREATED: 'Created a folder',
  CRM_RELATIONSHIP_CREATED: 'Added a business contact',
  PROJECT_CREATED: 'Created a project',
  WORKFLOW_CREATED: 'Sent an approval request',
  WORKFLOW_STEP_DECIDED: 'Answered an approval request',
  ZX_QUOTE_CREATED: 'Created a quote',
  ZX_QUOTE_SENT: 'Sent a quote',
  ZX_QUOTE_ACCEPTED: 'A quote was accepted',
  ZX_INVOICE_REFUNDED: 'Refunded an invoice',
  ZX_POS_SALE: 'Made a shop sale',
  BILLING_PAYMENT_RECEIVED: 'Received a payment',
  BILLING_SUBSCRIPTION_CREATED: 'Started a membership',
  COURSE_CREATED: 'Created a course',
  COURSE_PASSED: 'Passed a course',
  DATA_IMPORT_CONFIRMED: 'Imported business contacts',
  VAULT_IMPORT_PROSPECTS: 'Imported an investor list',
  ETHICS_SANCTION_TIER_1: 'Gave an ethics warning',
  ETHICS_SANCTION_TIER_2: 'Suspended an account for ethics',
}

/** The latest business actions on the platform, for the Super Admin's home page. */
/**
 * The latest sign-ins, for the Super Admin's home page (client, 22 Dec 2026: Ernesto wants to see who signs in
 * and from where, because people may pretend to be someone else). The place is approximate, from the IP address.
 */
async function recentSignIns() {
  const { rows } = await query(
    `SELECT e.event_id AS id, e.created_at, e.city, e.region, e.country_code, e.flags, u.name AS user_name, r.name AS role
     FROM login_events e JOIN users u ON u.id = e.user_id JOIN roles r ON r.id = u.role_id
     ORDER BY e.created_at DESC LIMIT 8`,
  )
  return rows
}

async function recentActivity() {
  const { rows } = await query(
    `SELECT a.id, a.action, a.entity, a.created_at, u.name AS user_name
     FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
     WHERE a.action = ANY($1::text[])
     ORDER BY a.created_at DESC, a.id DESC LIMIT 5`,
    [Object.keys(ACTIVITY_LABELS)],
  )
  return rows.map((row) => ({ ...row, label: ACTIVITY_LABELS[row.action] }))
}

async function devOpsConsole() {
  const [users, failed, mfa, backup, errors] = await Promise.all([
    single("SELECT COUNT(*)::int AS total FROM users WHERE status = 'active'"),
    single("SELECT COUNT(*)::int AS total FROM audit_logs WHERE action = 'LOGIN_FAILED' AND created_at > now() - interval '24 hours'"),
    single(
      `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE u.mfa_enabled)::int AS enabled
       FROM users u JOIN roles r ON r.id = u.role_id WHERE u.status = 'active' AND r.name = ANY($1::text[])`,
      [MFA_REQUIRED_ROLES],
    ),
    single('SELECT MAX(created_at) AS last FROM backups'),
    single("SELECT COUNT(*)::int AS total FROM audit_logs WHERE action LIKE '%_FAILED' AND action <> 'LOGIN_FAILED' AND created_at > now() - interval '7 days'"),
  ])
  const backupHours = backup.last ? Math.round((Date.now() - new Date(backup.last).getTime()) / 3600000) : null
  return {
    console: 'DEVOPS',
    title: 'DevOps & Tech Control Center',
    cards: [
      { label: 'Active accounts', value: users.total, note: 'All portals', link: '/intranet/user-management' },
      { label: 'Failed sign-ins (24 h)', value: failed.total, note: 'Audit log', link: '/intranet/audit-log', alert: failed.total > 20 },
      { label: 'MFA coverage', value: `${mfa.enabled}/${mfa.total}`, note: config.security.enforceMfa ? 'Enforced' : 'Not enforced yet', alert: mfa.enabled < mfa.total },
      { label: 'Last backup', value: backupHours === null ? 'Never' : `${backupHours} h ago`, note: 'Database and files', link: '/intranet/backups', alert: backupHours === null || backupHours > 26 },
      { label: 'Job failures (7 days)', value: errors.total, note: 'Backups, sync, reminders', link: '/intranet/audit-log', alert: errors.total > 0 },
    ],
    integrations: [
      { name: 'File storage', status: storageDriver() === 's3' ? 'S3' : 'Local disk', ok: true },
      { name: 'Encryption at rest', status: config.storage.encryptionKey || storageDriver() === 's3' ? 'On' : 'Off', ok: Boolean(config.storage.encryptionKey) || storageDriver() === 's3' },
      { name: 'Investor Vault key', status: vaultConfigured() ? 'Configured' : 'Missing', ok: vaultConfigured() },
      { name: 'SMTP (outgoing email)', status: smtpConfigured() ? 'Connected' : 'Not configured', ok: smtpConfigured() },
      { name: 'IMAP (incoming email)', status: imapConfigured() ? 'Connected' : 'Not configured', ok: imapConfigured() },
      { name: 'Website webhook', status: config.integrations.webhookSecret ? 'Secret set' : 'Not configured', ok: Boolean(config.integrations.webhookSecret) },
      { name: 'Mandatory MFA', status: config.security.enforceMfa ? 'Enforced' : 'Off', ok: config.security.enforceMfa },
    ],
  }
}

async function hrConsole() {
  const [people, signed, sanctions, courses, kyc] = await Promise.all([
    single(`SELECT COUNT(*)::int AS total FROM users u JOIN roles r ON r.id = u.role_id
            WHERE u.status = 'active' AND r.name IN ('admin', 'tech_admin', 'hr', 'finance', 'manager', 'employee')`),
    query(`SELECT r.name AS role, COALESCE(array_agg(g.ethics_code_tier) FILTER (WHERE g.ethics_code_tier IS NOT NULL), '{}') AS tiers
           FROM users u JOIN roles r ON r.id = u.role_id
           LEFT JOIN governance_compliance g ON g.user_id = u.id
           WHERE u.status = 'active' GROUP BY u.id, r.name`),
    single(`SELECT COUNT(*) FILTER (WHERE status = 'ACTIVE')::int AS active,
                   COUNT(*) FILTER (WHERE status = 'ACTIVE' AND tier = 2)::int AS suspended FROM governance_sanctions`),
    single("SELECT COUNT(*)::int AS total FROM course_enrollments WHERE status = 'COMPLETED'"),
    single("SELECT COUNT(*)::int AS total FROM organizations WHERE verification_status = 'PENDING'"),
  ])
  const compliant = signed.rows.filter((row) => row.tiers.includes(requiredTier(row.role))).length
  return {
    console: 'HR',
    title: 'HR Operations Dashboard',
    cards: [
      { label: 'Staff', value: people.total, note: 'Active employees', link: '/intranet/user-management' },
      { label: 'Code of Ethics signed', value: `${compliant}/${signed.rowCount}`, note: 'All accounts', link: '/intranet/ethics', alert: compliant < signed.rowCount },
      { label: 'Active sanctions', value: sanctions.active, note: '{count} suspended', noteValues: { count: sanctions.suspended }, link: '/intranet/ethics' },
      { label: 'Course completions', value: courses.total, note: 'Certificates issued', link: '/intranet/courses' },
      { label: 'Pending KYC', value: kyc.total, note: 'Awaiting Compliance', link: '/intranet/organizations' },
    ],
  }
}

async function financeConsole() {
  const [crm, projects, phases] = await Promise.all([
    single(`SELECT COALESCE(SUM(estimated_value_eur) FILTER (WHERE pipeline_stage IN ('LEAD', 'PROPOSAL', 'DUE_DILIGENCE')), 0)::float AS open_value,
                   COALESCE(SUM(estimated_value_eur) FILTER (WHERE pipeline_stage = 'ACTIVE_CONTRACT'), 0)::float AS active_value,
                   COUNT(*) FILTER (WHERE pipeline_stage = 'ACTIVE_CONTRACT')::int AS active_count
            FROM crm_relationships`),
    single('SELECT COUNT(*)::int AS total, COALESCE(SUM(budget_eur), 0)::float AS budget FROM projects_programs'),
    single(`SELECT COALESCE(SUM(budget_eur) FILTER (WHERE phase = 'EXECUTION'), 0)::float AS execution,
                   COALESCE(SUM(budget_eur) FILTER (WHERE phase IN ('INITIATION', 'PLANNING')), 0)::float AS planned
            FROM projects_programs`),
  ])
  return {
    console: 'FINANCE',
    title: 'Finance Control Panel',
    cards: [
      { label: 'Programme budget', value: projects.budget, format: 'eur', note: '{count} projects', noteValues: { count: projects.total }, link: '/intranet/projects' },
      { label: 'Budget in execution', value: phases.execution, format: 'eur', note: 'Active delivery', link: '/intranet/projects' },
      { label: 'Budget planned', value: phases.planned, format: 'eur', note: 'Initiation and planning', link: '/intranet/projects' },
      { label: 'Active contracts', value: crm.active_value, format: 'eur', note: '{count} contracts', noteValues: { count: crm.active_count }, link: '/intranet/crm' },
      { label: 'Open pipeline', value: crm.open_value, format: 'eur', note: 'Lead → due diligence', link: '/intranet/crm' },
    ],
  }
}

async function delegateConsole(req) {
  const userId = req.user.sub
  const [approvals, projects, milestones, courses, signed] = await Promise.all([
    single(
      `SELECT COUNT(*)::int AS total FROM workflows w
       JOIN workflow_steps s ON s.workflow_id = w.id AND s.step_order = w.current_step
       WHERE w.status = 'pending' AND w.created_by IS DISTINCT FROM $1 AND s.status = 'pending'
         AND (s.approver_id = $1 OR (s.approver_id IS NULL AND s.approver_role = $2))`,
      [userId, req.user.role],
    ),
    single(`SELECT COUNT(*)::int AS total FROM project_members m JOIN projects_programs p ON p.project_id = m.project_id
            WHERE m.user_id = $1 AND p.phase <> 'COMPLETED'`, [userId]),
    single(`SELECT COUNT(*)::int AS total FROM project_milestones ms JOIN project_members m ON m.project_id = ms.project_id
            WHERE m.user_id = $1 AND ms.status <> 'DONE'`, [userId]),
    single("SELECT COUNT(*)::int AS total FROM course_enrollments WHERE user_id = $1 AND status <> 'COMPLETED'", [userId]),
    single('SELECT COUNT(*)::int AS total FROM governance_compliance WHERE user_id = $1 AND ethics_code_tier = $2', [userId, requiredTier(req.user.role)]),
  ])
  return {
    console: 'DELEGATE',
    title: 'Employee & Delegate Workspace',
    cards: [
      { label: 'Waiting for my approval', value: approvals.total, note: 'AutoFlow', link: '/intranet/autoflow', alert: approvals.total > 0 },
      { label: 'My active projects', value: projects.total, note: 'Assigned to me', link: '/intranet/projects' },
      { label: 'Open milestones', value: milestones.total, note: 'In my projects', link: '/intranet/projects' },
      { label: 'Courses in progress', value: courses.total, note: 'Learning', link: '/intranet/courses' },
      { label: 'Code of Ethics', value: signed.total ? 'Signed' : 'Pending', note: 'Required for access', link: '/intranet/ethics', alert: !signed.total },
    ],
  }
}

export async function getConsole(req, res) {
  const builders = { admin: presidentialConsole, tech_admin: devOpsConsole, hr: hrConsole, finance: financeConsole }
  const build = builders[req.user.role] || delegateConsole
  return res.json({ data: await build(req) })
}
