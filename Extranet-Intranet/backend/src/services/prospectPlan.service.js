import { stat } from 'node:fs/promises'
import ExcelJS from 'exceljs'
import { query, withTransaction } from '../config/database.js'
import { cellValue } from '../imports/parser.js'
import { openProfile, sealProfile } from './vault.service.js'

/**
 * Ernesto's follow-up plan (18 Dec 2026): a workbook with one row per fund ("Firma") and its priority,
 * next step and ready-made messages, prepared for funds already imported from an investor list.
 * It never creates funds and never sends anything: it fills in the follow-up of the funds it names.
 * The messages name contact people, so they are stored encrypted with the vault key.
 */

const MAX_TEXT = 8000
const normalize = (value) => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
const clean = (value, max = MAX_TEXT) => {
  const text = String(value ?? '').trim()
  return text ? text.slice(0, max) : null
}

// Column name (normalized, start of the header) -> field. The longest match wins.
const COLUMNS = [
  ['firma', 'firm_name'],
  ['prioridad', 'priority'],
  ['proximo paso', 'next_step'],
  ['contacto sugerido', 'suggested_contact'],
  ['estado de verificacion', 'verification'],
  ['verificacion', 'verification'],
  ['motivo de encaje', 'reason'],
  ['asunto', 'subject'],
  ['mensaje inicial en espanol', 'message_es'],
  ['mensaje es', 'message_es_short'],
  ['mensaje inicial en ingles', 'message_en'],
  ['mensaje breve', 'short_message'],
  ['seguimiento dia 3', 'follow_up_3'],
  ['seguimiento dia 7', 'follow_up_7'],
  ['seguimiento dia 14', 'follow_up_14'],
  ['pieza a adjuntar', 'attachment'],
  ['etiqueta crm', 'crm_tag'],
  ['sala extranet', 'room_idea'],
]

function planColumns(cells) {
  const index = {}
  cells.forEach((cell, position) => {
    const name = normalize(cell)
    if (!name) return
    const match = COLUMNS.filter(([start]) => name.startsWith(start)).sort((a, b) => b[0].length - a[0].length)[0]
    if (match && index[match[1]] === undefined) index[match[1]] = position
  })
  return index
}

/** "P1 — Primera oleada" -> P1. */
export function planPriority(value) {
  const match = String(value ?? '').match(/\bP\s*([123])\b/i)
  return match ? `P${match[1]}` : null
}

// A plan is a small workbook; larger files are not read whole into memory.
const MAX_PLAN_BYTES = 5 * 1024 * 1024

/**
 * Every row of every sheet of a small .xlsx file. The streaming reader used for investor lists can stop
 * after the first sheet of some workbooks, and a plan keeps its table on later sheets.
 */
export async function readWorkbookRows(filePath) {
  if ((await stat(filePath)).size > MAX_PLAN_BYTES) return []
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.readFile(filePath)
  const rows = []
  workbook.eachSheet((worksheet) => {
    const sheet = String(worksheet.name || `Sheet ${worksheet.id}`).slice(0, 128)
    worksheet.eachRow((row, rowNumber) => {
      const cells = []
      row.values.forEach((value, index) => { cells[index - 1] = cellValue(value) })
      rows.push({ sheet, rowNumber, cells: Array.from(cells, (cell) => cell ?? null) })
    })
  })
  return rows
}

/** True when the header row is a follow-up plan, not an investor list. */
export function isPlanHeader(cells) {
  const index = planColumns(cells)
  return index.firm_name !== undefined && index.priority !== undefined
    && (index.next_step !== undefined || index.message_es !== undefined || index.subject !== undefined)
}

/** Reads every sheet that has a plan header; rows for the same fund on several sheets are merged. */
export async function readPlanRows(rows) {
  const firms = new Map()
  const headers = new Map()
  for await (const row of rows) {
    const sheet = row.sheet || ''
    if (!headers.has(sheet)) {
      if (isPlanHeader(row.cells)) headers.set(sheet, planColumns(row.cells))
      continue
    }
    const index = headers.get(sheet)
    const name = clean(row.cells[index.firm_name], 255)
    if (!name) continue
    const key = name.toLowerCase()
    const item = firms.get(key) || { firm_name: name, plan: {} }
    for (const [field, position] of Object.entries(index)) {
      const value = clean(row.cells[position])
      if (!value || field === 'firm_name') continue
      if (field === 'priority') item.priority = item.priority || planPriority(value)
      else if (field === 'next_step') item.next_step = item.next_step || value.slice(0, 500)
      else if (!item.plan[field]) item.plan[field] = value
    }
    firms.set(key, item)
  }
  return { found: headers.size > 0, firms: [...firms.values()] }
}

/** A name for matching: no accents, case or punctuation, and no bracketed part ("NIF (NATO Innovation Fund)" -> "nif"). */
export function matchKey(name) {
  return normalize(name).replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
}

/** Which funds of the plan are on the platform (by name, any list) and which are not. */
export async function matchPlan(firms) {
  const { rows } = await query('SELECT prospect_id, firm_name, stage FROM vault_prospects')
  const byKey = new Map()
  for (const row of rows) byKey.set(matchKey(row.firm_name), [...(byKey.get(matchKey(row.firm_name)) || []), row])
  return firms.map((item) => ({ ...item, matches: byKey.get(matchKey(item.firm_name)) || [] }))
}

/** Saves priority, next step and the encrypted messages. Opted-out funds are left untouched. */
export async function savePlan(matched) {
  const targets = matched.flatMap((item) => item.matches.filter((row) => row.stage !== 'OPTED_OUT').map((row) => ({ item, id: row.prospect_id })))
  const optedOut = matched.reduce((sum, item) => sum + item.matches.filter((row) => row.stage === 'OPTED_OUT').length, 0)
  const stored = await query('SELECT prospect_id, encrypted_plan FROM vault_prospects WHERE prospect_id = ANY($1)', [targets.map((target) => target.id)])
  const sealedBefore = new Map(stored.rows.map((row) => [row.prospect_id, row.encrypted_plan]))
  const updates = []
  for (const { item, id } of targets) {
    const old = (await openPlan(sealedBefore.get(id))) || {}
    updates.push([id, item.priority || null, item.next_step || null, await sealProfile({ ...old, ...item.plan })])
  }
  await withTransaction(async (client) => {
    for (const [id, priority, nextStep, plan] of updates) {
      await client.query(
        `UPDATE vault_prospects SET priority = COALESCE($2, priority), next_step = COALESCE($3, next_step),
           encrypted_plan = $4, updated_at = now() WHERE prospect_id = $1`,
        [id, priority, nextStep, plan],
      )
    }
  })
  return { updated: updates.length, opted_out_skipped: optedOut }
}

/** The plan of one fund, opened for the detail panel; null when there is none or it cannot be read. */
export async function openPlan(sealed) {
  if (!sealed) return null
  try {
    return await openProfile(sealed)
  } catch {
    return null
  }
}
