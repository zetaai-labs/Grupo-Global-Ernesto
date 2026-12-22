import fs from 'node:fs'
import { z } from 'zod'
import { query } from '../config/database.js'
import { STAFF_ROLES } from '../config/roles.js'
import { writeAudit } from '../services/audit.js'
import { sendStoredFile, readStoredFile, removeStoredFiles } from '../services/storage.service.js'
import { watermarkPdf } from '../services/watermark.service.js'

/**
 * PDF Library (client request, 21 Dec 2026).
 * - Only the Super Administrator creates sections, decides who may open them, and adds, renames,
 *   replaces or deletes PDFs. Nobody else can change a PDF.
 * - Staff see a section when one of its rules matches their role, their department (HR > People)
 *   or them by name. PDFs open inside the platform (GET /view); nothing needs downloading.
 * - A protected section can be opened but never downloaded, and each opened copy carries the viewer's
 *   name, so a screenshot or saved copy shows where it came from. Every open and download is audited.
 */

const uuid = z.string().uuid()
const fail = (res, status, message) => res.status(status).json({ message })
const isEditor = (user) => user?.role === 'admin'
/** Roles a section can be given to (the Super Administrator always sees everything). */
export const GRANTABLE_ROLES = STAFF_ROLES.filter((role) => role !== 'admin')

function requireEditor(req, res) {
  if (isEditor(req.user)) return true
  fail(res, 403, 'Only the Super Administrator can change the PDF Library.')
  return false
}

/** SQL that is true when the section `alias` is open to the user ($role, $userId). */
const openTo = (alias, roleParam, userParam) => `EXISTS (
  SELECT 1 FROM pdf_section_access a
  WHERE a.section_id = ${alias}.section_id AND (
    (a.kind = 'role' AND a.value = ${roleParam})
    OR (a.kind = 'user' AND a.value = ${userParam}::text)
    OR (a.kind = 'department' AND a.value IN (
      SELECT p.data->>'department' FROM zx_records p
      WHERE p.module = 'people' AND p.entity = 'profiles' AND p.data->>'user' = ${userParam}::text))))`

/** The section if this user may open it, else null. */
async function visibleSection(req, sectionId) {
  if (!uuid.safeParse(sectionId).success) return null
  const sql = isEditor(req.user)
    ? 'SELECT * FROM pdf_sections s WHERE s.section_id = $1'
    : `SELECT * FROM pdf_sections s WHERE s.section_id = $1 AND ${openTo('s', '$2', '$3')}`
  const params = isEditor(req.user) ? [sectionId] : [sectionId, req.user.role, req.user.sub]
  return (await query(sql, params)).rows[0] || null
}

/** The document and its section if this user may open it, else null. */
async function visibleDocument(req, documentId) {
  if (!uuid.safeParse(documentId).success) return null
  const sql = `SELECT d.*, s.name AS section_name, s.protected FROM pdf_documents d
               JOIN pdf_sections s ON s.section_id = d.section_id WHERE d.document_id = $1`
  const row = (await query(sql, [documentId])).rows[0]
  if (!row) return null
  if (isEditor(req.user)) return row
  return (await visibleSection(req, row.section_id)) ? row : null
}

// ---------------------------------------------------------------------------
// Sections
// ---------------------------------------------------------------------------

export async function listSections(req, res) {
  const editor = isEditor(req.user)
  const { rows } = await query(
    `SELECT s.section_id, s.name, s.description, s.protected, s.created_at,
            (SELECT COUNT(*)::int FROM pdf_documents d WHERE d.section_id = s.section_id) AS documents
            ${editor ? `, COALESCE((SELECT json_agg(json_build_object('kind', a.kind, 'value', a.value) ORDER BY a.kind, a.value)
                         FROM pdf_section_access a WHERE a.section_id = s.section_id), '[]'::json) AS access` : ''}
     FROM pdf_sections s
     ${editor ? '' : `WHERE ${openTo('s', '$1', '$2')}`}
     ORDER BY lower(s.name)`,
    editor ? [] : [req.user.role, req.user.sub],
  )
  return res.json({ data: rows, meta: { can_edit: editor } })
}

/** Choices for the access editor: roles, departments and staff. */
export async function accessOptions(req, res) {
  if (!requireEditor(req, res)) return undefined
  const departments = await query(
    "SELECT record_id::text AS id, title AS name FROM zx_records WHERE module = 'people' AND entity = 'departments' ORDER BY lower(title)",
  )
  const people = await query(
    `SELECT u.id, u.name, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.status = 'active' AND r.name = ANY($1::text[]) ORDER BY lower(u.name)`,
    [GRANTABLE_ROLES],
  )
  return res.json({ data: { roles: GRANTABLE_ROLES, departments: departments.rows, users: people.rows } })
}

const sectionSchema = z.object({
  name: z.string().trim().min(1).max(150),
  description: z.string().trim().max(2000).optional().nullable(),
  protected: z.boolean().optional(),
})

export async function createSection(req, res) {
  if (!requireEditor(req, res)) return undefined
  const parsed = sectionSchema.safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, 'Give the section a name.')
  const { rows } = await query(
    `INSERT INTO pdf_sections (name, description, protected, created_by) VALUES ($1, $2, $3, $4)
     RETURNING section_id, name, description, protected, created_at`,
    [parsed.data.name, parsed.data.description || null, Boolean(parsed.data.protected), req.user.sub],
  )
  await writeAudit(req.user.sub, 'PDF_SECTION_CREATED', 'pdf_sections', rows[0].section_id, { name: rows[0].name, protected: rows[0].protected })
  return res.status(201).json({ data: rows[0] })
}

export async function updateSection(req, res) {
  if (!requireEditor(req, res)) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid section.')
  const parsed = sectionSchema.partial().safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, 'Give the section a name.')
  const fields = ['name', 'description', 'protected'].filter((field) => parsed.data[field] !== undefined)
  if (!fields.length) return fail(res, 400, 'Nothing to update.')
  const values = fields.map((field) => (parsed.data[field] === '' ? null : parsed.data[field]))
  const { rowCount } = await query(
    `UPDATE pdf_sections SET ${fields.map((field, index) => `${field} = $${index + 2}`).join(', ')}, updated_at = now()
     WHERE section_id = $1`,
    [req.params.id, ...values],
  )
  if (!rowCount) return fail(res, 404, 'Section not found.')
  await writeAudit(req.user.sub, 'PDF_SECTION_UPDATED', 'pdf_sections', req.params.id, parsed.data)
  return res.json({ message: 'Section saved.' })
}

export async function deleteSection(req, res) {
  if (!requireEditor(req, res)) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid section.')
  const inside = await query('SELECT COUNT(*)::int AS total FROM pdf_documents WHERE section_id = $1', [req.params.id])
  if (inside.rows[0].total) return fail(res, 409, 'Move or delete the PDFs in this section first.')
  const { rows } = await query('DELETE FROM pdf_sections WHERE section_id = $1 RETURNING name', [req.params.id])
  if (!rows[0]) return fail(res, 404, 'Section not found.')
  await writeAudit(req.user.sub, 'PDF_SECTION_DELETED', 'pdf_sections', req.params.id, { name: rows[0].name })
  return res.json({ message: 'Section deleted.' })
}

const accessSchema = z.object({
  rules: z.array(z.object({
    kind: z.enum(['role', 'department', 'user']),
    value: z.union([z.string(), z.number()]).transform(String),
  })).max(500),
})

/** Replaces who may open a section. */
export async function setAccess(req, res) {
  if (!requireEditor(req, res)) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid section.')
  const parsed = accessSchema.safeParse(req.body || {})
  if (!parsed.success) return fail(res, 400, 'Invalid access list.')
  const rules = parsed.data.rules
  // Only real roles, departments and active staff can be named.
  for (const rule of rules) {
    if (rule.kind === 'role' && !GRANTABLE_ROLES.includes(rule.value)) return fail(res, 400, 'Unknown role.')
    if (rule.kind === 'department') {
      const found = uuid.safeParse(rule.value).success && (await query(
        "SELECT 1 FROM zx_records WHERE record_id = $1 AND module = 'people' AND entity = 'departments'", [rule.value])).rowCount
      if (!found) return fail(res, 400, 'Unknown department.')
    }
    if (rule.kind === 'user') {
      const found = /^\d+$/.test(rule.value) && (await query(
        `SELECT 1 FROM users u JOIN roles r ON r.id = u.role_id WHERE u.id = $1 AND r.name = ANY($2::text[])`,
        [Number(rule.value), GRANTABLE_ROLES])).rowCount
      if (!found) return fail(res, 400, 'Unknown person.')
    }
  }
  const section = await query('SELECT 1 FROM pdf_sections WHERE section_id = $1', [req.params.id])
  if (!section.rowCount) return fail(res, 404, 'Section not found.')
  await query('DELETE FROM pdf_section_access WHERE section_id = $1', [req.params.id])
  for (const rule of rules) {
    await query(
      `INSERT INTO pdf_section_access (section_id, kind, value, created_by) VALUES ($1, $2, $3, $4)
       ON CONFLICT (section_id, kind, value) DO NOTHING`,
      [req.params.id, rule.kind, rule.value, req.user.sub],
    )
  }
  await writeAudit(req.user.sub, 'PDF_SECTION_ACCESS_SET', 'pdf_sections', req.params.id, { rules })
  return res.json({ message: 'Access saved.' })
}

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

export async function listDocuments(req, res) {
  const params = []
  const where = []
  if (req.query.section_id) {
    if (!(await visibleSection(req, String(req.query.section_id)))) return fail(res, 404, 'Section not found.')
    params.push(String(req.query.section_id))
    where.push(`d.section_id = $${params.length}`)
  } else if (!isEditor(req.user)) {
    params.push(req.user.role, req.user.sub)
    where.push(openTo('s', `$${params.length - 1}`, `$${params.length}`))
  }
  const search = String(req.query.q || '').trim().slice(0, 100)
  if (search) {
    params.push(`%${search.replace(/[\\%_]/g, '\\$&')}%`)
    where.push(`(d.title ILIKE $${params.length} OR d.original_name ILIKE $${params.length})`)
  }
  const { rows } = await query(
    `SELECT d.document_id, d.section_id, d.title, d.original_name, d.size_bytes, d.created_at, d.updated_at,
            s.name AS section_name, s.protected
     FROM pdf_documents d JOIN pdf_sections s ON s.section_id = d.section_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY lower(d.title) LIMIT 1000`,
    params,
  )
  return res.json({ data: rows.map((row) => ({ ...row, can_download: isEditor(req.user) || !row.protected })) })
}

/** Runs after multer: refuses anything that is not really a PDF. */
export function checkPdf(req, res, next) {
  if (!req.file) return next()
  let header = Buffer.alloc(0)
  try {
    const fd = fs.openSync(req.file.path, 'r')
    header = Buffer.alloc(5)
    fs.readSync(fd, header, 0, 5, 0)
    fs.closeSync(fd)
  } catch {
    // Unreadable upload: treated as not a PDF below.
  }
  if (header.toString('latin1') === '%PDF-') return next()
  try { fs.unlinkSync(req.file.path) } catch { /* already gone */ }
  return fail(res, 400, 'This file is not a PDF.')
}

const titleFrom = (name) => String(name || 'Document').replace(/\.pdf$/i, '').trim().slice(0, 255) || 'Document'
const uploadSchema = z.object({ section_id: uuid, title: z.string().trim().max(255).optional() })

export async function uploadDocument(req, res) {
  if (!isEditor(req.user)) {
    if (req.file) await removeStoredFiles([req.file.filename])
    return fail(res, 403, 'Only the Super Administrator can change the PDF Library.')
  }
  if (!req.file) return fail(res, 400, 'Choose a PDF file (max 50 MB).')
  const parsed = uploadSchema.safeParse(req.body || {})
  if (!parsed.success) {
    await removeStoredFiles([req.file.filename])
    return fail(res, 400, 'Choose a section for the PDF.')
  }
  const { rows } = await query(
    `INSERT INTO pdf_documents (section_id, title, original_name, stored_name, size_bytes, uploaded_by)
     SELECT $1, $2, $3, $4, $5, $6 WHERE EXISTS (SELECT 1 FROM pdf_sections WHERE section_id = $1)
     RETURNING document_id, section_id, title, original_name, size_bytes, created_at`,
    [parsed.data.section_id, parsed.data.title || titleFrom(req.file.originalname), req.file.originalname.slice(0, 255), req.file.filename, req.file.size, req.user.sub],
  )
  if (!rows[0]) {
    await removeStoredFiles([req.file.filename])
    return fail(res, 404, 'Section not found.')
  }
  await writeAudit(req.user.sub, 'PDF_UPLOADED', 'pdf_documents', rows[0].document_id, { title: rows[0].title, section_id: rows[0].section_id })
  return res.status(201).json({ data: rows[0] })
}

const editSchema = z.object({ title: z.string().trim().min(1).max(255).optional(), section_id: uuid.optional() })

export async function updateDocument(req, res) {
  if (!requireEditor(req, res)) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid document.')
  const parsed = editSchema.safeParse(req.body || {})
  if (!parsed.success || (!parsed.data.title && !parsed.data.section_id)) return fail(res, 400, 'Nothing to update.')
  if (parsed.data.section_id) {
    const section = await query('SELECT 1 FROM pdf_sections WHERE section_id = $1', [parsed.data.section_id])
    if (!section.rowCount) return fail(res, 404, 'Section not found.')
  }
  const { rowCount } = await query(
    `UPDATE pdf_documents SET title = COALESCE($2, title), section_id = COALESCE($3::uuid, section_id), updated_at = now()
     WHERE document_id = $1`,
    [req.params.id, parsed.data.title || null, parsed.data.section_id || null],
  )
  if (!rowCount) return fail(res, 404, 'Document not found.')
  await writeAudit(req.user.sub, 'PDF_UPDATED', 'pdf_documents', req.params.id, parsed.data)
  return res.json({ message: 'PDF saved.' })
}

/** Puts a new version of the file in place; the old file is removed from storage. */
export async function replaceDocument(req, res) {
  if (!isEditor(req.user)) {
    if (req.file) await removeStoredFiles([req.file.filename])
    return fail(res, 403, 'Only the Super Administrator can change the PDF Library.')
  }
  if (!req.file) return fail(res, 400, 'Choose a PDF file (max 50 MB).')
  if (!uuid.safeParse(req.params.id).success) {
    await removeStoredFiles([req.file.filename])
    return fail(res, 400, 'Invalid document.')
  }
  const old = await query('SELECT stored_name FROM pdf_documents WHERE document_id = $1', [req.params.id])
  if (!old.rows[0]) {
    await removeStoredFiles([req.file.filename])
    return fail(res, 404, 'Document not found.')
  }
  await query(
    `UPDATE pdf_documents SET original_name = $2, stored_name = $3, size_bytes = $4, updated_at = now() WHERE document_id = $1`,
    [req.params.id, req.file.originalname.slice(0, 255), req.file.filename, req.file.size],
  )
  await removeStoredFiles([old.rows[0].stored_name])
  await writeAudit(req.user.sub, 'PDF_REPLACED', 'pdf_documents', req.params.id, { file: req.file.originalname })
  return res.json({ message: 'PDF replaced.' })
}

export async function deleteDocument(req, res) {
  if (!requireEditor(req, res)) return undefined
  if (!uuid.safeParse(req.params.id).success) return fail(res, 400, 'Invalid document.')
  const { rows } = await query('DELETE FROM pdf_documents WHERE document_id = $1 RETURNING title, stored_name', [req.params.id])
  if (!rows[0]) return fail(res, 404, 'Document not found.')
  await removeStoredFiles([rows[0].stored_name])
  await writeAudit(req.user.sub, 'PDF_DELETED', 'pdf_documents', req.params.id, { title: rows[0].title })
  return res.json({ message: 'PDF deleted.' })
}

/** The PDF for the in-platform viewer. Protected sections send a copy stamped with the viewer's name. */
export async function viewDocument(req, res) {
  const doc = await visibleDocument(req, req.params.id)
  if (!doc) return fail(res, 404, 'Document not found.')
  await writeAudit(req.user.sub, 'PDF_VIEWED', 'pdf_documents', doc.document_id, { title: doc.title, section: doc.section_name })
  res.setHeader('Cache-Control', 'no-store')
  if (doc.protected && !isEditor(req.user)) {
    let original
    try {
      original = await readStoredFile(doc.stored_name)
    } catch {
      return fail(res, 404, 'File is missing from storage.')
    }
    const stamped = await watermarkPdf(original, {
      name: req.user.name, email: req.user.email, action: 'Viewed', who: 'Staff', producer: 'Grupo Global PDF Library',
    })
    if (!stamped) await writeAudit(req.user.sub, 'PDF_WATERMARK_SKIPPED', 'pdf_documents', doc.document_id, { title: doc.title })
    res.setHeader('Content-Disposition', 'inline')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Content-Type', 'application/pdf')
    return res.send(stamped || original)
  }
  const sent = await sendStoredFile(res, doc.stored_name, doc.original_name, 'application/pdf', { inline: true })
  if (!sent) return fail(res, 404, 'File is missing from storage.')
  return undefined
}

export async function downloadDocument(req, res) {
  const doc = await visibleDocument(req, req.params.id)
  if (!doc) return fail(res, 404, 'Document not found.')
  if (doc.protected && !isEditor(req.user)) {
    await writeAudit(req.user.sub, 'PDF_DOWNLOAD_BLOCKED', 'pdf_documents', doc.document_id, { title: doc.title, section: doc.section_name })
    return fail(res, 403, 'This PDF is in a protected section: it can be opened here but not downloaded.')
  }
  await writeAudit(req.user.sub, 'PDF_DOWNLOADED', 'pdf_documents', doc.document_id, { title: doc.title, section: doc.section_name })
  res.setHeader('Cache-Control', 'no-store')
  const sent = await sendStoredFile(res, doc.stored_name, `${doc.title.replace(/[\\/:*?"<>|]/g, '_')}.pdf`, 'application/pdf')
  if (!sent) return fail(res, 404, 'File is missing from storage.')
  return undefined
}
