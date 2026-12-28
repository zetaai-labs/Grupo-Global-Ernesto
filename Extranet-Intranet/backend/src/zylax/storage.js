import { MODULES, findEntity } from './definitions.js'

/**
 * Where ZYLAX keeps each record's details.
 *
 * zx_records is the shared header of every record (reference, module, title, status, owner, dates, encrypted
 * secret fields). The form fields of each record type live in their own table, zx_<module>_<entity>, one typed
 * column per field, linked one-to-one by record_id. The database enforces types, required fields, allowed
 * options and references there. Migration 0043 created the tables; database/scripts/zylax-schema.js prints the
 * SQL for a new record type or field, and test/zylax-schema.test.js fails when the definitions and the database
 * disagree.
 */

export const tableName = (moduleKey, entityKey) => `zx_${moduleKey}_${entityKey}`

/** Values the platform keeps beside the form fields (not shown on the form). */
export const SYSTEM_COLUMNS = {
  'attendance/attendance': [
    { key: 'worked_seconds', type: 'integer', label: 'Worked time in seconds, without breaks' },
    { key: 'breaks', type: 'list', label: 'Breaks taken during the shift: [{start, end}]' },
    { key: 'corrections', type: 'list', label: 'HR corrections of this shift: [{at, by, by_name, reason, before}]' },
  ],
  'contacts_quotes/rfqs': [
    { key: 'quote_id', type: 'quote', label: 'Quote made from this request' },
  ],
}

/** Every stored column of a record type: its non-secret form fields, then the system values. */
export function storedColumns(moduleKey, def) {
  return [
    ...def.fields.filter((field) => !field.secret),
    ...(SYSTEM_COLUMNS[`${moduleKey}/${def.key}`] || []),
  ]
}

const columnCache = new Map()
function columnsOf(moduleKey, entityKey) {
  const id = `${moduleKey}/${entityKey}`
  if (!columnCache.has(id)) {
    const def = findEntity(moduleKey, entityKey)
    if (!def) throw new Error(`Unknown ZYLAX record type ${id}.`)
    columnCache.set(id, new Map(storedColumns(moduleKey, def).map((column) => [column.key, column])))
  }
  return columnCache.get(id)
}

export const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`

/** SQL that reads a column back in the same JSON shape the API has always returned. */
function readExpression(column, alias) {
  const name = `${alias}.${quoteIdent(column.key)}`
  switch (column.type) {
    case 'date': return `to_char(${name}, 'YYYY-MM-DD')`
    case 'datetime': return `to_char(${name} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`
    case 'number': case 'money': case 'percent': return `${name}::float8`
    default: return name
  }
}

function writeValue(column, value) {
  if (value === undefined || value === null) return null
  if (column.type === 'list') return JSON.stringify(value)
  return value
}

/** Adds row.data (the record's details) to header rows. Rows may mix record types; each needs module and entity. */
export async function attachData(db, rows) {
  const groups = new Map()
  for (const row of rows) {
    if (!row?.module || !row.entity) throw new Error('attachData needs rows with module and entity.')
    const id = `${row.module}/${row.entity}`
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(row)
  }
  for (const [id, group] of groups) {
    const [moduleKey, entityKey] = id.split('/')
    const columns = [...columnsOf(moduleKey, entityKey).values()]
    const select = columns.map((column) => `${readExpression(column, 'd')} AS ${quoteIdent(column.key)}`)
    const { rows: details } = await db.query(
      `SELECT d.record_id${select.length ? `, ${select.join(', ')}` : ''} FROM ${tableName(moduleKey, entityKey)} d WHERE d.record_id = ANY($1::uuid[])`,
      [group.map((row) => row.record_id)],
    )
    const byId = new Map(details.map((detail) => [detail.record_id, detail]))
    for (const row of group) {
      const detail = byId.get(row.record_id) || {}
      const data = {}
      for (const column of columns) if (detail[column.key] !== undefined && detail[column.key] !== null) data[column.key] = detail[column.key]
      row.data = data
    }
  }
  return rows
}

/** Same as attachData for rows of one known record type that were selected without module and entity. */
export function attachDataOf(db, moduleKey, entityKey, rows) {
  return attachData(db, rows.map((row) => Object.assign(row, { module: moduleKey, entity: entityKey })))
}

function prepare(moduleKey, entityKey, values) {
  const columns = columnsOf(moduleKey, entityKey)
  const table = tableName(moduleKey, entityKey)
  const keys = Object.keys(values || {}).filter((key) => values[key] !== undefined)
  for (const key of keys) if (!columns.has(key)) throw new Error(`${table} has no column "${key}".`)
  return {
    table,
    names: keys.map(quoteIdent),
    params: keys.map((key) => writeValue(columns.get(key), values[key])),
    casts: keys.map((key, index) => (columns.get(key).type === 'list' ? `$${index + 2}::jsonb` : `$${index + 2}`)),
  }
}

/** Saves the details of a new record. A key that is not a column of this record type is a programming error. */
export async function insertData(db, moduleKey, entityKey, recordId, values = {}) {
  const { table, names, params, casts } = prepare(moduleKey, entityKey, values)
  await db.query(
    names.length
      ? `INSERT INTO ${table} (record_id, ${names.join(', ')}) VALUES ($1, ${casts.join(', ')})`
      : `INSERT INTO ${table} (record_id) VALUES ($1)`,
    [recordId, ...params],
  )
}

/** Changes some details of an existing record; the columns not given keep their value. */
export async function updateData(db, moduleKey, entityKey, recordId, values = {}) {
  const { table, names, params, casts } = prepare(moduleKey, entityKey, values)
  if (!names.length) return
  const result = await db.query(
    `UPDATE ${table} SET ${names.map((name, index) => `${name} = ${casts[index]}`).join(', ')} WHERE record_id = $1`,
    [recordId, ...params],
  )
  if (!result.rowCount) throw new Error(`${table} has no row for record ${recordId}.`)
}

/** All record types, for scripts and tests. */
export const RECORD_TYPES = MODULES.flatMap((module) => module.entities.map((def) => ({ module, def, table: tableName(module.key, def.key) })))
