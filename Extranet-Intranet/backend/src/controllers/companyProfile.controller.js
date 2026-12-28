import { z } from 'zod'
import { query } from '../config/database.js'
import { writeAudit } from '../services/audit.js'
import { COMPLIANCE_ROLES, REGISTRY_READ_ROLES, isExternal } from '../config/roles.js'
import {
  SUMMARY_MAX, loadCompanyProfile, profileLanguage, renderProfilePdf, saveProfileSettings, visibleProfile,
} from '../services/companyProfile.service.js'

/**
 * One-page company profiles: the company's own page, the member directory, and the PDF.
 * The company and Grupo Global staff see the whole profile; other verified members see only
 * profiles the company shared, and only the parts it switched on.
 */

const STAFF_ROLES = [...new Set([...REGISTRY_READ_ROLES, ...COMPLIANCE_ROLES])]
const uuid = z.string().uuid()
const isStaff = (user) => STAFF_ROLES.includes(user.role)

/** Whether this signed-in person belongs to a verified member company (only they browse the directory). */
async function isVerifiedMember(user) {
  if (!user.org_id || !isExternal(user.role)) return false
  const { rowCount } = await query("SELECT 1 FROM organizations WHERE org_id = $1 AND verification_status = 'VERIFIED'", [user.org_id])
  return rowCount > 0
}

/** The profile this viewer may see, or a reason to refuse. */
async function profileFor(user, orgId) {
  const profile = await loadCompanyProfile(orgId)
  if (!profile) return { status: 404, message: 'Company not found.' }
  if (isStaff(user) || user.org_id === orgId) return { profile: visibleProfile(profile, true) }
  if (profile.verified && profile.settings.shared && (await isVerifiedMember(user))) return { profile: visibleProfile(profile, false) }
  return { status: 404, message: 'This company profile is not shared.' }
}

function sendPdf(res, buffer, name) {
  const safe = String(name || 'company').replace(/[^\p{L}\p{N} .-]+/gu, '').trim().slice(0, 80) || 'company'
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="profile.pdf"; filename*=UTF-8''${encodeURIComponent(`${safe} - profile.pdf`)}`)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-store')
  return res.send(buffer)
}

const pdfLanguage = (req) => profileLanguage(req.query.lang || req.headers['accept-language'])

/** GET /organizations/me/profile — the company's own profile and its privacy choices. */
export async function myProfile(req, res) {
  if (!req.user.org_id) return res.status(404).json({ message: 'Your account is not linked to a company.' })
  const profile = await loadCompanyProfile(req.user.org_id)
  if (!profile) return res.status(404).json({ message: 'Company not found.' })
  return res.json({ data: visibleProfile(profile, true) })
}

const settingsSchema = z.object({
  summary: z.string().trim().max(SUMMARY_MAX, `Keep the description under ${SUMMARY_MAX} characters.`).default(''),
  shared: z.boolean().default(false),
  show_contact: z.boolean().default(false),
  show_people: z.boolean().default(false),
  show_size: z.boolean().default(true),
  show_revenue: z.boolean().default(false),
})

/** PUT /organizations/me/profile — what the company shows to other members. */
export async function updateMyProfile(req, res) {
  if (!req.user.org_id || !isExternal(req.user.role)) return res.status(403).json({ message: 'Only member companies have a profile to edit.' })
  const parsed = settingsSchema.safeParse(req.body || {})
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0]?.message || 'Please check the profile settings.' })
  await saveProfileSettings(req.user.org_id, parsed.data)
  await writeAudit(req.user.sub, 'COMPANY_PROFILE_UPDATED', 'organizations', req.user.org_id, {
    shared: parsed.data.shared, show_contact: parsed.data.show_contact, show_people: parsed.data.show_people, show_revenue: parsed.data.show_revenue,
  })
  const profile = await loadCompanyProfile(req.user.org_id)
  return res.json({ data: visibleProfile(profile, true), message: 'Profile saved.' })
}

/** GET /organizations/directory — verified companies that chose to share their profile. */
export async function memberDirectory(req, res) {
  if (!isStaff(req.user) && !(await isVerifiedMember(req.user))) {
    return res.status(403).json({ message: 'The member directory opens once your company is verified.' })
  }
  const { rows } = await query(
    `SELECT org_id FROM organizations
     WHERE verification_status = 'VERIFIED' AND (profile_settings->>'shared')::boolean IS TRUE
       AND org_id IS DISTINCT FROM $1 AND org_type NOT IN ('PARENT', 'BUSINESS_UNIT')
     ORDER BY legal_name LIMIT 300`,
    [req.user.org_id || null],
  )
  const profiles = []
  for (const row of rows) {
    const profile = await loadCompanyProfile(row.org_id)
    if (profile) profiles.push(visibleProfile(profile, false))
  }
  return res.json({ data: profiles })
}

/** GET /organizations/:id/profile */
export async function companyProfile(req, res) {
  if (!uuid.safeParse(req.params.id).success) return res.status(404).json({ message: 'Company not found.' })
  const result = await profileFor(req.user, req.params.id)
  if (!result.profile) return res.status(result.status).json({ message: result.message })
  return res.json({ data: result.profile })
}

/** GET /organizations/:id/profile/pdf and /organizations/me/profile/pdf — the one-page PDF. */
export async function companyProfilePdf(req, res) {
  const orgId = req.params.id || req.user.org_id
  if (!orgId || !uuid.safeParse(orgId).success) return res.status(404).json({ message: 'Company not found.' })
  const result = await profileFor(req.user, orgId)
  if (!result.profile) return res.status(result.status).json({ message: result.message })
  if (req.user.org_id !== orgId) {
    await writeAudit(req.user.sub, 'COMPANY_PROFILE_DOWNLOADED', 'organizations', orgId, { full: result.profile.full })
  }
  return sendPdf(res, await renderProfilePdf(result.profile, pdfLanguage(req)), result.profile.legal_name)
}
