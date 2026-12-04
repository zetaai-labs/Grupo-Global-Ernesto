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
import { SECTORS } from './vault.controller.js'

/**
 * Investor prospects inside the Investor Vault: funds from an investor-matching list (such as
 * Gatsbie's) that have not joined the platform. Super Administrator only; every view is logged.
 * Contact people, the outreach draft and notes are personal data and stay encrypted.
 */

export const STAGES = ['NOT_CONTACTED', 'CONTACTED', 'INTERESTED', 'NDA_SIGNED', 'IN_DEAL_ROOM', 'NOT_INTERESTED']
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
  p.contact_count, p.data_issues, p.stage, p.investor_id, p.created_at, p.updated_at`

const numberOrNull = (value) => (value === null || value === undefined ? null : Number(value))
const present = (row) => ({ ...row, ticket_min_eur: numberOrNull(row.ticket_min_eur), ticket_max_eur: numberOrNull(row.ticket_max_eur) })

export async function listProspects(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  const { rows } = await query(`SELECT ${LIST_COLUMNS} FROM vault_prospects p ORDER BY p.match_score DESC NULLS LAST, p.firm_name`)
  await logVaultAccess(req, null, 'LIST_PROSPECTS', { count: rows.length })
  return res.json({ data: rows.map(present), meta: { stages: STAGES } })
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
  let parsed
  try {
    parsed = await readProspectRows(readSpreadsheet(req.file.path, fileName))
  } catch (error) {
    return fail(res, error.status || 422, error.status ? error.message : 'This file could not be read as a spreadsheet.')
  } finally {
    await rm(req.file.path, { force: true })
  }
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

  // Encrypt first (a key service may be remote), then write everything in one transaction.
  const sealed = []
  for (let index = 0; index < parsed.prospects.length; index += 10) {
    const batch = parsed.prospects.slice(index, index + 10)
    sealed.push(...await Promise.all(batch.map(async (item) => ({
      ...item,
      encrypted_contacts: await sealProfile({ contacts: item.contacts, draft_outreach: item.draft_outreach }),
    }))))
  }
  const counts = await withTransaction(async (client) => {
    let inserted = 0
    for (const item of sealed) {
      const { rows } = await client.query(
        `INSERT INTO vault_prospects (source, firm_name, match_score, quick_score, verdict, location, website, linkedin, stages, sectors,
           ticket_text, ticket_min_eur, ticket_max_eur, target_locations, description, thesis, why_match, evidence, portfolio,
           contact_count, encrypted_contacts, data_issues, created_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
         ON CONFLICT (source, lower(firm_name)) DO UPDATE SET
           firm_name = EXCLUDED.firm_name, match_score = EXCLUDED.match_score, quick_score = EXCLUDED.quick_score,
           verdict = EXCLUDED.verdict, location = EXCLUDED.location, website = EXCLUDED.website, linkedin = EXCLUDED.linkedin,
           stages = EXCLUDED.stages, sectors = EXCLUDED.sectors, ticket_text = EXCLUDED.ticket_text,
           ticket_min_eur = EXCLUDED.ticket_min_eur, ticket_max_eur = EXCLUDED.ticket_max_eur,
           target_locations = EXCLUDED.target_locations, description = EXCLUDED.description, thesis = EXCLUDED.thesis,
           why_match = EXCLUDED.why_match, evidence = EXCLUDED.evidence, portfolio = EXCLUDED.portfolio,
           contact_count = EXCLUDED.contact_count, encrypted_contacts = EXCLUDED.encrypted_contacts,
           data_issues = EXCLUDED.data_issues, updated_at = now()
         RETURNING (xmax = 0) AS inserted`,
        [parsed.source, item.firm_name, item.match_score, item.quick_score, item.verdict, item.location, item.website, item.linkedin,
          item.stages, item.sectors, item.ticket_text, item.ticket_min_eur, item.ticket_max_eur, item.target_locations,
          item.description, item.thesis, item.why_match, item.evidence, item.portfolio, item.contacts.length,
          item.encrypted_contacts, JSON.stringify(item.data_issues), req.user.sub],
      )
      if (rows[0].inserted) inserted += 1
    }
    return { inserted, updated: sealed.length - inserted }
  })
  await logVaultAccess(req, null, 'IMPORT_PROSPECTS', { file: fileName, source: parsed.source, ...counts })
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
  const { encrypted_contacts: _sealed, ...facts } = row
  return res.json({
    data: { ...present(facts), contacts: secret.contacts || [], draft_outreach: secret.draft_outreach || null, decrypt_error: secret.error || null, notes: openedNotes },
  })
}

const updateSchema = z.object({ stage: z.enum(STAGES) })

export async function updateProspect(req, res) {
  if (!(await requireAdmin(req, res))) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid prospect id.')
  const parsed = updateSchema.safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, 'Choose a valid stage.')
  const { rowCount } = await query('UPDATE vault_prospects SET stage = $2, updated_at = now() WHERE prospect_id = $1', [req.params.id, parsed.data.stage])
  if (!rowCount) return fail(res, 404, 'Prospect not found.')
  await logVaultAccess(req, null, 'UPDATE_PROSPECT', { prospect_id: req.params.id, stage: parsed.data.stage })
  return res.json({ message: 'Stage updated.' })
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
  const { rows } = await query(`SELECT ${LIST_COLUMNS}, p.thesis, p.description FROM vault_prospects p WHERE p.stage <> 'NOT_INTERESTED'`)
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
