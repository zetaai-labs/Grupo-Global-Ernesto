import os from 'node:os'
import path from 'node:path'
import { rm } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import multer from 'multer'
import { z } from 'zod'
import { query, withTransaction } from '../config/database.js'
import { readSpreadsheet } from '../imports/parser.js'
import { sealProfile, openProfile, logVaultAccess, denyAndAlert } from '../services/vault.service.js'
import { readProspectRows, rankProspect, roomKeywords, sectorsFor, ticketBand } from '../services/prospects.service.js'
import { saveProspects } from '../services/prospectImport.service.js'
import { matchPlan, openPlan, readPlanRows, readWorkbookRows, savePlan } from '../services/prospectPlan.service.js'
import { SECTORS } from './vault.controller.js'
import { INVESTOR_SPACES } from '../config/spaces.js'

/**
 * Investor prospects inside the Investor Vault: funds from an investor-matching list (such as
 * Gatsbie's) that have not joined the platform. Super Administrator only; every view is logged.
 * Contact people, the outreach draft and notes are personal data and stay encrypted.
 */

export const STAGES = ['NOT_CONTACTED', 'CONTACTED', 'MEETING', 'INTERESTED', 'NDA_SIGNED', 'IN_DEAL_ROOM', 'NOT_INTERESTED', 'OPTED_OUT']
/** Follow-up priority: first wave, second wave, reserve. */
export const PRIORITIES = ['P1', 'P2', 'P3']
/** Closed stages: no follow-up date, not counted as open. */
export const CLOSED_STAGES = ['NOT_INTERESTED', 'OPTED_OUT']
/** Information filter: list data is not trusted until Grupo Global checks it. */
export const VERIFICATION = ['UNVERIFIED', 'VERIFIED', 'MISMATCH']
const uuid = z.string().uuid()
const fail = (res, status, message) => res.status(status).json({ message })

async function requireAdmin(req, res) {
  if (req.user?.role === 'admin') return true
  await denyAndAlert(req, res)
  return false
}

/** The list holds personal data, so it is parsed from a temporary file that is always deleted. */
export const prospectUpload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (_req, file, callback) => callback(null, `gg-prospects-${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => callback(null, /\.(xlsx|csv)$/i.test(file.originalname)),
})

const LIST_COLUMNS = `p.prospect_id, p.source, p.firm_name, p.match_score, p.quick_score, p.verdict, p.location, p.website,
  p.stages, p.sectors, p.ticket_text, p.ticket_min_eur, p.ticket_max_eur, p.target_locations, p.why_match,
  p.contact_count, p.data_issues, p.stage, p.investor_id, p.verification_status, p.verified_at, p.created_at, p.updated_at,
  p.spaces, p.fund_type, p.activity, p.linkedin, p.priority, p.next_step, p.follow_up_on, p.opted_out_at`

const numberOrNull = (value) => (value === null || value === undefined ? null : Number(value))
// A DATE column comes back as local midnight; send it as the plain day (YYYY-MM-DD).
const plainDay = (value) => (value instanceof Date
  ? `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
  : value ?? null)
const present = (row) => ({
  ...row,
  ticket_min_eur: numberOrNull(row.ticket_min_eur),
  ticket_max_eur: numberOrNull(row.ticket_max_eur),
  ...('follow_up_on' in row ? { follow_up_on: plainDay(row.follow_up_on) } : {}),
})

export async function listProspects(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  const { rows } = await query(`SELECT ${LIST_COLUMNS}, p.thesis, p.description FROM vault_prospects p ORDER BY p.match_score DESC NULLS LAST, p.firm_name`)
  await logVaultAccess(req, null, 'LIST_PROSPECTS', { count: rows.length })
  // Platform sectors (including the Gatsbie categories) read from the fund's own description, for filtering.
  const data = rows.map(({ thesis, description, ...row }) => ({ ...present(row), categories: sectorsFor({ ...row, thesis, description }) }))
  return res.json({ data, meta: { stages: STAGES, priorities: PRIORITIES, sectors: SECTORS, verification: VERIFICATION, spaces: INVESTOR_SPACES } })
}

/**
 * A follow-up plan ("Firma", "Prioridad", "Próximo paso", messages): fills in the funds already on the
 * platform. It never creates a fund, never sends a message and leaves opted-out funds untouched.
 */
async function importPlan(req, res, plan, fileName, dryRun) {
  if (!plan.firms.length) return fail(res, 422, 'The file has no investors to import.')
  const matched = await matchPlan(plan.firms)
  const found = matched.filter((item) => item.matches.length)
  const summary = {
    kind: 'PLAN',
    file: fileName,
    total: matched.length,
    matched: found.length,
    not_found: matched.filter((item) => !item.matches.length).map((item) => item.firm_name),
    opted_out: found.filter((item) => item.matches.some((row) => row.stage === 'OPTED_OUT')).map((item) => item.firm_name),
    priorities: Object.fromEntries(['P1', 'P2', 'P3'].map((code) => [code, matched.filter((item) => item.priority === code).length])),
    with_messages: matched.filter((item) => item.plan.message_es || item.plan.message_en).length,
  }
  if (dryRun) {
    await logVaultAccess(req, null, 'PREVIEW_PROSPECT_PLAN', { file: fileName, total: summary.total, matched: summary.matched })
    return res.json({ data: { ...summary, dry_run: true } })
  }
  if (!found.length) return fail(res, 422, 'None of these funds is on the platform yet. Import the investor list first.')
  const counts = await savePlan(found)
  await logVaultAccess(req, null, 'IMPORT_PROSPECT_PLAN', { file: fileName, ...counts })
  return res.status(201).json({ data: { ...summary, ...counts, dry_run: false }, message: 'Follow-up plan imported.' })
}

/** Upload an investor-matching export. With dry_run the file is only checked; nothing is saved. */
export async function importProspects(req, res) {
  if (!(await requireAdmin(req, res))) {
    if (req.file) await rm(req.file.path, { force: true })
    return undefined
  }
  if (!req.file) return fail(res, 400, 'Upload an .xlsx or .csv file.')
  const fileName = Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 255)
  const dryRun = String(req.body?.dry_run ?? req.query.dry_run ?? '') === 'true'
  // Optional: the investor space this list belongs to (Defense & Aerospace, Climate & Energy…).
  const space = String(req.body?.space ?? req.query.space ?? '').trim() || null
  if (space && !INVESTOR_SPACES.includes(space)) {
    await rm(req.file.path, { force: true })
    return fail(res, 400, 'Choose a valid investor space.')
  }
  let parsed
  let plan
  try {
    // Read once; the rows are checked as an investor list first, then as a follow-up plan.
    const rows = []
    for await (const row of readSpreadsheet(req.file.path, fileName)) rows.push(row)
    parsed = await readProspectRows(rows)
    if (!parsed.headerRow) plan = await readPlanRows(fileName.toLowerCase().endsWith('.xlsx') ? await readWorkbookRows(req.file.path) : rows)
  } catch (error) {
    return fail(res, error.status || 422, error.status ? error.message : 'This file could not be read as a spreadsheet.')
  } finally {
    await rm(req.file.path, { force: true })
  }
  if (!parsed.headerRow && plan?.found) return importPlan(req, res, plan, fileName, dryRun)
  if (!parsed.headerRow) return fail(res, 422, 'No "Firm Name" column was found. Upload the investor match results file.')
  if (!parsed.prospects.length) return fail(res, 422, 'The file has no investors to import.')

  const names = parsed.prospects.map((item) => item.firm_name.toLowerCase())
  const existing = await query('SELECT lower(firm_name) AS name FROM vault_prospects WHERE source = $1 AND lower(firm_name) = ANY($2)', [parsed.source, names])
  const known = new Set(existing.rows.map((row) => row.name))
  const issueCounts = {}
  for (const item of parsed.prospects) item.data_issues.forEach((code) => { issueCounts[code] = (issueCounts[code] || 0) + 1 })
  const summary = {
    file: fileName,
    source: parsed.source,
    space,
    total: parsed.prospects.length,
    ready: parsed.prospects.filter((item) => !item.data_issues.length).length,
    needs_check: parsed.prospects.filter((item) => item.data_issues.length).length,
    new: parsed.prospects.filter((item) => !known.has(item.firm_name.toLowerCase())).length,
    already_imported: known.size,
    duplicates_in_file: parsed.duplicates,
    skipped: parsed.skipped.length,
    issue_counts: issueCounts,
  }

  if (dryRun) {
    await logVaultAccess(req, null, 'PREVIEW_PROSPECT_IMPORT', { file: fileName, total: summary.total })
    const preview = parsed.prospects.map((item) => ({
      row: item.row, firm_name: item.firm_name, match_score: item.match_score, location: item.location,
      ticket_text: item.ticket_text, contact_count: item.contacts.length, data_issues: item.data_issues,
      already_imported: known.has(item.firm_name.toLowerCase()),
    }))
    return res.json({ data: { ...summary, dry_run: true, preview } })
  }

  const counts = await saveProspects(parsed, req.user.sub, space)
  await logVaultAccess(req, null, 'IMPORT_PROSPECTS', { file: fileName, source: parsed.source, space, ...counts })
  return res.status(201).json({ data: { ...summary, ...counts, dry_run: false }, message: 'Investor list imported.' })
}

async function findProspect(id) {
  if (!uuid.safeParse(id).success) return null
  const { rows } = await query('SELECT * FROM vault_prospects WHERE prospect_id = $1', [id])
  return rows[0] || null
}

async function openOrError(payload) {
  try {
    return await openProfile(payload)
  } catch {
    return { error: 'This record could not be decrypted with the current vault key.' }
  }
}

export async function getProspect(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  const row = await findProspect(req.params.id)
  if (!row) return fail(res, 404, 'Prospect not found.')
  const secret = row.encrypted_contacts ? await openOrError(row.encrypted_contacts) : {}
  const notes = await query(
    `SELECT n.note_id, n.encrypted_body, n.created_at, u.name AS author
     FROM vault_prospect_notes n LEFT JOIN users u ON u.id = n.created_by WHERE n.prospect_id = $1 ORDER BY n.created_at DESC`,
    [row.prospect_id],
  )
  const openedNotes = await Promise.all(notes.rows.map(async (note) => ({
    note_id: note.note_id, created_at: note.created_at, author: note.author, body: (await openOrError(note.encrypted_body)).body ?? null,
  })))
  await logVaultAccess(req, null, 'VIEW_PROSPECT', { prospect_id: row.prospect_id })
  const { encrypted_contacts: _sealed, encrypted_plan: sealedPlan, ...facts } = row
  return res.json({
    data: {
      ...present(facts), contacts: secret.contacts || [], draft_outreach: secret.draft_outreach || null, decrypt_error: secret.error || null,
      plan: await openPlan(sealedPlan), notes: openedNotes,
    },
  })
}

const updateSchema = z.object({
  stage: z.enum(STAGES).optional(),
  verification_status: z.enum(VERIFICATION).optional(),
  // Why it was verified or what did not match; kept as an encrypted note.
  verification_note: z.string().trim().max(4000).optional(),
  // The investor spaces this fund belongs to (the full list; empty removes it from all).
  spaces: z.array(z.enum(INVESTOR_SPACES)).max(INVESTOR_SPACES.length).optional(),
  // Follow-up from the Intranet: priority, the next step and when to follow up. null clears a field.
  priority: z.enum(PRIORITIES).nullable().optional(),
  next_step: z.string().trim().max(500).nullable().optional(),
  follow_up_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => !Number.isNaN(Date.parse(value))).nullable().optional(),
  // Why a fund that opted out is being reopened (required for that change only).
  reason: z.string().trim().max(4000).optional(),
}).refine((body) => body.stage || body.verification_status || body.spaces
  || body.priority !== undefined || body.next_step !== undefined || body.follow_up_on !== undefined, 'Nothing to change.')

const FIELD_ERRORS = {
  spaces: 'Choose a valid investor space.',
  priority: 'Choose a valid priority.',
  next_step: 'Keep the next step under 500 characters.',
  follow_up_on: 'Choose a valid follow-up date.',
}

export async function updateProspect(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid prospect id.')
  const parsed = updateSchema.safeParse(req.body || {})
  if (!parsed.success) {
    const field = parsed.error.issues.map((issue) => issue.path[0]).find((name) => FIELD_ERRORS[name])
    return fail(res, 400, FIELD_ERRORS[field] || 'Choose a valid stage.')
  }
  const { stage, verification_status: verification, verification_note: note, priority, reason } = parsed.data
  const nextStep = parsed.data.next_step === undefined ? undefined : (parsed.data.next_step || null)
  let followUp = parsed.data.follow_up_on
  const spaces = parsed.data.spaces ? [...new Set(parsed.data.spaces)].sort() : null
  if (verification === 'MISMATCH' && !note) return fail(res, 400, 'Write what did not match.')
  const before = (await query('SELECT stage, spaces, verification_status FROM vault_prospects WHERE prospect_id = $1', [req.params.id])).rows[0]
  if (!before) return fail(res, 404, 'Prospect not found.')

  // An opted-out fund asked not to be contacted: no follow-up for it, and reopening it needs a written reason.
  const leavingOptOut = before.stage === 'OPTED_OUT' && Boolean(stage) && stage !== 'OPTED_OUT'
  if (leavingOptOut && !reason) return fail(res, 400, 'This fund asked not to be contacted. Write why it is being reopened.')
  const optedOut = stage === 'OPTED_OUT' || (before.stage === 'OPTED_OUT' && !leavingOptOut)
  if (optedOut && followUp) return fail(res, 409, 'This fund asked not to be contacted, so it cannot have a follow-up date.')
  // A closed fund needs no follow-up date.
  if (stage && CLOSED_STAGES.includes(stage)) followUp = null

  const sets = ['stage = COALESCE($2, stage)',
    'verification_status = COALESCE($3, verification_status)',
    "verified_by = CASE WHEN $3::text IS NULL THEN verified_by WHEN $3 = 'UNVERIFIED' THEN NULL ELSE $4 END",
    "verified_at = CASE WHEN $3::text IS NULL THEN verified_at WHEN $3 = 'UNVERIFIED' THEN NULL ELSE now() END",
    'spaces = COALESCE($5::text[], spaces)',
    "opted_out_at = CASE WHEN $2 = 'OPTED_OUT' THEN COALESCE(opted_out_at, now()) WHEN $2::text IS NOT NULL THEN NULL ELSE opted_out_at END",
    'updated_at = now()']
  const values = [req.params.id, stage || null, verification || null, req.user.sub, spaces]
  for (const [column, value] of [['priority', priority], ['next_step', nextStep], ['follow_up_on', followUp]]) {
    if (value === undefined) continue
    values.push(value)
    sets.push(`${column} = $${values.length}`)
  }
  const { rowCount } = await query(`UPDATE vault_prospects SET ${sets.join(', ')} WHERE prospect_id = $1`, values)
  if (!rowCount) return fail(res, 404, 'Prospect not found.')
  await recordEvents(req.params.id, updateEvents(before, { stage, verification, spaces }), req.user.sub)
  const addNote = async (body) => query('INSERT INTO vault_prospect_notes (prospect_id, encrypted_body, created_by) VALUES ($1, $2, $3)',
    [req.params.id, await sealProfile({ body }), req.user.sub])
  if (verification && note) {
    const label = { VERIFIED: 'Verified', MISMATCH: 'Does not match', UNVERIFIED: 'Back to not verified' }[verification]
    await addNote(`${label}: ${note}`)
  }
  if (stage === 'OPTED_OUT' && before.stage !== 'OPTED_OUT') await addNote('Opted out: asked not to be contacted again.')
  if (leavingOptOut) await addNote(`Reopened after opting out: ${reason}`)
  await logVaultAccess(req, null, 'UPDATE_PROSPECT', {
    prospect_id: req.params.id, stage, verification, spaces, priority, follow_up_on: followUp,
    next_step_changed: nextStep !== undefined,
  })
  const followUpOnly = !stage && !verification && !spaces
  return res.json({ message: verification ? 'Verification saved.' : followUpOnly ? 'Follow-up saved.' : spaces && !stage ? 'Spaces updated.' : 'Stage updated.' })
}

/** What an edit changed, for the "Live" panel: new stage, newly added spaces, details verified. */
export function updateEvents(before, { stage, verification, spaces }) {
  const events = []
  if (stage && stage !== before.stage) events.push({ kind: 'STAGE', space: null, detail: stage })
  for (const code of spaces || []) if (!(before.spaces || []).includes(code)) events.push({ kind: 'JOINED_SPACE', space: code, detail: null })
  if (verification === 'VERIFIED' && before.verification_status !== 'VERIFIED') events.push({ kind: 'VERIFIED', space: null, detail: null })
  return events
}

async function recordEvents(prospectId, events, userId) {
  for (const event of events) {
    await query('INSERT INTO vault_prospect_events (prospect_id, kind, space, detail, created_by) VALUES ($1, $2, $3, $4, $5)',
      [prospectId, event.kind, event.space, event.detail, userId])
  }
}

/** Which event kinds each tab of the "Live" panel shows. */
export const LIVE_TABS = { ALL: null, INVESTORS: ['NEW_INVESTOR', 'ACTIVITY', 'JOINED_SPACE'], OUTREACH: ['STAGE', 'VERIFIED'] }
const liveSchema = z.object({
  space: z.enum(INVESTOR_SPACES).optional(),
  tab: z.enum(Object.keys(LIVE_TABS)).default('ALL'),
})

/**
 * "Live" panel: the latest changes, newest first, for one investor space or for all of them.
 * An event belongs to a space when it names that space (added to it, or imported into it), or
 * when it names no space and the fund is in that space now. Fund facts only, never contacts.
 */
export async function liveProspects(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  const parsed = liveSchema.safeParse(req.query || {})
  if (!parsed.success) return fail(res, 400, 'Choose a valid investor space.')
  const { space, tab } = parsed.data
  const { rows } = await query(
    `SELECT e.event_id, e.kind, e.space, e.detail, e.created_at, p.prospect_id, p.firm_name, p.fund_type, p.location
     FROM vault_prospect_events e JOIN vault_prospects p ON p.prospect_id = e.prospect_id
     WHERE ($1::text IS NULL OR e.space = $1 OR (e.space IS NULL AND $1 = ANY(p.spaces)))
       AND ($2::text[] IS NULL OR e.kind = ANY($2))
     ORDER BY e.created_at DESC, e.event_id
     LIMIT 50`,
    [space || null, LIVE_TABS[tab]],
  )
  await logVaultAccess(req, null, 'LIST_PROSPECT_EVENTS', { space: space || 'ALL', tab, count: rows.length })
  return res.json({ data: rows })
}

const noteSchema = z.object({ body: z.string().trim().min(1).max(4000) })

export async function addProspectNote(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid prospect id.')
  const parsed = noteSchema.safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, 'Write a note first.')
  const { rows } = await query(
    `INSERT INTO vault_prospect_notes (prospect_id, encrypted_body, created_by)
     SELECT $1, $2, $3 WHERE EXISTS (SELECT 1 FROM vault_prospects WHERE prospect_id = $1) RETURNING note_id`,
    [req.params.id, await sealProfile({ body: parsed.data.body }), req.user.sub],
  )
  if (!rows[0]) return fail(res, 404, 'Prospect not found.')
  await query('UPDATE vault_prospects SET updated_at = now() WHERE prospect_id = $1', [req.params.id])
  await logVaultAccess(req, null, 'ADD_PROSPECT_NOTE', { prospect_id: req.params.id })
  return res.status(201).json({ data: rows[0], message: 'Note saved (encrypted).' })
}

const promoteSchema = z.object({
  email: z.string().trim().email().max(255).optional(),
  contact_name: z.string().trim().max(255).optional(),
  sector_focus: z.array(z.enum(SECTORS)).min(1).optional(),
})

/** Turns an interested prospect into an investor record, so it can be given deal-room access. */
export async function promoteProspect(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  const row = await findProspect(req.params.id)
  if (!row) return fail(res, 404, 'Prospect not found.')
  if (row.investor_id) return fail(res, 409, 'This prospect already has an investor record.')
  // Information filter: nothing from an outside list enters the vault before it is checked.
  if (row.stage === 'OPTED_OUT') return fail(res, 409, 'This fund asked not to be contacted.')
  if (row.verification_status !== 'VERIFIED') return fail(res, 409, "Verify this investor's details before creating an investor record.")
  const parsed = promoteSchema.safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, 'Enter a valid email address.')
  const secret = row.encrypted_contacts ? await openOrError(row.encrypted_contacts) : {}
  const usable = (secret.contacts || []).find((contact) => contact.email && !contact.issues?.includes('BAD_EMAIL'))
  const email = parsed.data.email || usable?.email
  if (!email) return fail(res, 400, 'Enter a valid email address.')
  const contactName = parsed.data.contact_name || (secret.contacts || []).find((contact) => contact.email === email)?.name || null
  const sectors = parsed.data.sector_focus || (sectorsFor(row).length ? sectorsFor(row) : ['REAL_ESTATE'])
  const profile = {
    full_name: row.firm_name,
    email,
    notes: [contactName && `Contact: ${contactName}`, `From the ${row.source} investor list (match score ${row.match_score ?? '—'}).`].filter(Boolean).join('\n'),
  }
  const investorId = await withTransaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO investors_vault (encrypted_profile, investment_ticket_range, sector_focus, created_by)
       VALUES ($1, $2, $3, $4) RETURNING investor_id`,
      [await sealProfile(profile), ticketBand(Number(row.ticket_min_eur)), sectors.join(','), req.user.sub],
    )
    await client.query('UPDATE vault_prospects SET investor_id = $2, updated_at = now() WHERE prospect_id = $1', [row.prospect_id, rows[0].investor_id])
    return rows[0].investor_id
  })
  await logVaultAccess(req, investorId, 'CREATE_INVESTOR', { from_prospect: row.prospect_id })
  return res.status(201).json({ data: { investor_id: investorId }, message: 'Investor record created (encrypted).' })
}

/** GDPR erasure, or removing a fund that is not relevant. Notes go with it. */
export async function deleteProspect(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid prospect id.')
  const { rows } = await query('DELETE FROM vault_prospects WHERE prospect_id = $1 RETURNING firm_name', [req.params.id])
  if (!rows[0]) return fail(res, 404, 'Prospect not found.')
  await logVaultAccess(req, null, 'DELETE_PROSPECT', { prospect_id: req.params.id })
  return res.json({ message: 'Prospect deleted.' })
}

/** Best-fit prospects for one deal room, highest first. */
export async function roomMatches(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  if (!uuid.safeParse(req.params.roomId).success) return fail(res, 400, 'Invalid deal room id.')
  const room = await query('SELECT room_id, title, sector, target_amount_eur, location, keywords FROM vault_deal_rooms WHERE room_id = $1', [req.params.roomId])
  if (!room.rows[0]) return fail(res, 404, 'Deal room not found.')
  const { rows } = await query(`SELECT ${LIST_COLUMNS}, p.thesis, p.description FROM vault_prospects p WHERE p.stage <> ALL($1)`, [CLOSED_STAGES])
  const limit = Math.min(Math.max(Number.parseInt(req.query.limit, 10) || 25, 1), 200)
  const ranked = rows
    .map((row) => ({ row, ...rankProspect(row, room.rows[0]) }))
    .sort((a, b) => b.fit - a.fit || (b.row.match_score || 0) - (a.row.match_score || 0))
    .slice(0, limit)
    .map(({ row, fit, reasons }) => {
      const { thesis: _thesis, description: _description, ...facts } = row
      return { ...present(facts), fit, reasons }
    })
  await logVaultAccess(req, null, 'RANK_PROSPECTS', { room_id: req.params.roomId, count: ranked.length })
  return res.json({ data: ranked, meta: { keywords: roomKeywords(room.rows[0]) } })
}
