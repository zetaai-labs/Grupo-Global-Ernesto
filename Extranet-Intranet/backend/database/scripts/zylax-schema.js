/**
 * Prints the SQL of the ZYLAX record tables (one per record type, see src/zylax/storage.js).
 *
 *   node database/scripts/zylax-schema.js                  all tables (what migration 0043 holds)
 *   node database/scripts/zylax-schema.js fleet vehicles   one record type, to start a new migration from
 *
 * Migrations never change once applied: after adding a field to definitions.js, write a new migration with
 * ALTER TABLE ... ADD COLUMN, using the column line this script prints. test/zylax-schema.test.js checks the result.
 */
import { fileURLToPath } from 'node:url'
import { RECORD_TYPES, quoteIdent as q, storedColumns, tableName } from '../../src/zylax/storage.js'

const literal = (text) => `'${String(text).replace(/'/g, "''")}'`

/** Is the field always filled in? External users only fill the fields marked for them. */
export function isRequired(def, field) {
  if (!field.required || field.computed) return false
  if (def.external?.create && !field.external && !field.customer) return false
  return true
}

/** Column type and checks, without NOT NULL or references. */
export function columnType(field) {
  const c = q(field.key)
  switch (field.type) {
    case 'text': case 'phone': return 'VARCHAR(500)'
    case 'textarea': return `TEXT CHECK (char_length(${c}) <= 10000)`
    case 'email': return `VARCHAR(255) CHECK (${c} = lower(${c}) AND ${c} ~ '^[^[:space:]@]+@[^[:space:]@]+\\.[^[:space:]@]+$')`
    case 'number': return `NUMERIC CHECK (${c} >= 0 AND ${c} <= 1000000000000)`
    case 'money': return `NUMERIC(15,2) CHECK (${c} >= 0)`
    case 'percent': return `NUMERIC CHECK (${c} >= 0 AND ${c} <= 100)`
    case 'integer': return `INTEGER CHECK (${c} >= 0)`
    case 'rating': return `SMALLINT CHECK (${c} BETWEEN 1 AND 5)`
    case 'boolean': return 'BOOLEAN'
    case 'month': return `CHAR(7) CHECK (${c} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')`
    case 'date': return 'DATE'
    case 'datetime': return 'TIMESTAMPTZ'
    case 'select': return `VARCHAR(60) CHECK (${c} IN (${field.options.map(literal).join(', ')}))`
    case 'user': return 'INTEGER'
    case 'org': case 'product': case 'ref': case 'quote': return 'UUID'
    case 'list': return `JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(${c}) = 'array')`
    default: throw new Error(`No column type for field type "${field.type}" (${field.key}).`)
  }
}

/** Where a reference column points: [table, column]. ZYLAX record references are added after all tables exist. */
export function referenceOf(field) {
  switch (field.type) {
    case 'user': return ['users', 'id']
    case 'org': return ['organizations', 'org_id']
    case 'product': return ['zx_products', 'product_id']
    case 'quote': return ['zx_quotes', 'quote_id']
    case 'ref': return [tableName(field.module, field.entity), 'record_id']
    default: return null
  }
}

const describe = (field) => {
  const target = field.type === 'ref' ? ` → ${tableName(field.module, field.entity)}` : ''
  const notes = [field.computed && 'filled in by the platform', field.external && 'external users can fill it in'].filter(Boolean)
  return `${field.label} (${field.type}${target})${notes.length ? `; ${notes.join('; ')}` : ''}`
}

function constraintName(table, column, suffix) {
  const name = `${table}_${column}_${suffix}`
  if (name.length > 63) throw new Error(`Constraint name too long: ${name}`)
  return name
}

/** CREATE TABLE, comments, indexes and the references of one record type. */
export function tableSql(module, def) {
  const table = tableName(module.key, def.key)
  const columns = storedColumns(module.key, def)
  const lines = [`  record_id UUID PRIMARY KEY REFERENCES zx_records(record_id) ON DELETE CASCADE`]
  const later = []
  const indexes = []
  for (const field of columns) {
    const required = isRequired(def, field)
    let line = `  ${q(field.key)} ${columnType(field)}${required ? ' NOT NULL' : ''}`
    const target = referenceOf(field)
    if (target) {
      const action = required ? '' : ' ON DELETE SET NULL'
      const clause = `REFERENCES ${target[0]}(${target[1]})${action}`
      if (field.type === 'ref') {
        later.push(`ALTER TABLE ${table} ADD CONSTRAINT ${constraintName(table, field.key, 'fkey')} FOREIGN KEY (${q(field.key)}) ${clause};`)
      } else line += ` ${clause}`
      indexes.push(`CREATE INDEX IF NOT EXISTS ${constraintName(table, field.key, 'idx')} ON ${table} (${q(field.key)});`)
    }
    lines.push(line)
  }
  lines.push(`  created_at TIMESTAMPTZ NOT NULL DEFAULT now()`)
  for (const key of def.unique || []) {
    indexes.push(`CREATE UNIQUE INDEX IF NOT EXISTS ${constraintName(table, key, 'key')} ON ${table} (${q(key)});`)
  }
  const comments = [
    `COMMENT ON TABLE ${table} IS ${literal(`ZYLAX ${module.name} › ${def.label}. One row per record of zx_records (module '${module.key}', entity '${def.key}'); the record title there is "${def.titleLabel}".`)};`,
    `COMMENT ON COLUMN ${table}.record_id IS 'The record in zx_records (reference, title, status, owner, dates).';`,
    ...columns.map((field) => `COMMENT ON COLUMN ${table}.${q(field.key)} IS ${literal(describe(field))};`),
  ]
  const secret = def.fields.filter((field) => field.secret)
  if (secret.length) comments.push(`-- Encrypted in zx_records.sealed_data, not here: ${secret.map((field) => field.key).join(', ')}`)
  return { create: [`CREATE TABLE IF NOT EXISTS ${table} (`, lines.join(',\n'), ');', ...indexes, ...comments].join('\n'), references: later }
}

/** Copies details from the old zx_records.data column (databases created before migration 0043). */
function copySql(module, def) {
  const table = tableName(module.key, def.key)
  const columns = storedColumns(module.key, def)
  const value = (field) => {
    const text = `NULLIF(data->>${literal(field.key)}, '')`
    switch (field.type) {
      case 'number': case 'money': case 'percent': return `${text}::numeric`
      case 'integer': case 'user': return `${text}::numeric::int`
      case 'rating': return `${text}::numeric::smallint`
      case 'boolean': return `${text}::boolean`
      case 'date': return `${text}::date`
      case 'datetime': return `${text}::timestamptz`
      case 'org': case 'product': case 'ref': case 'quote': return `${text}::uuid`
      case 'list': return `COALESCE(CASE WHEN jsonb_typeof(data->${literal(field.key)}) = 'array' THEN data->${literal(field.key)} END, '[]'::jsonb)`
      default: return text
    }
  }
  const names = columns.map((field) => q(field.key))
  return `    INSERT INTO ${table} (record_id${names.length ? `, ${names.join(', ')}` : ''}, created_at)
      SELECT record_id${columns.length ? `, ${columns.map(value).join(', ')}` : ''}, created_at FROM zx_records WHERE module = ${literal(module.key)} AND entity = ${literal(def.key)};`
}

export function migrationSql() {
  const parts = RECORD_TYPES.map(({ module, def }) => tableSql(module, def))
  return [
    '-- ZYLAX: one table per record type (63), instead of all details in zx_records.data.',
    '-- Generated by database/scripts/zylax-schema.js from src/zylax/definitions.js.',
    '-- zx_records stays the shared header (reference, module, title, status, owner, dates, encrypted fields);',
    '-- history (zx_record_events) and files (zx_record_files) keep pointing to it.',
    '',
    ...parts.map((part) => `${part.create}\n`),
    '-- Existing records: move their details into the new tables.',
    'DO $$',
    'BEGIN',
    "  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'zx_records' AND column_name = 'data') THEN",
    ...RECORD_TYPES.map(({ module, def }) => copySql(module, def)),
    '  END IF;',
    'END $$;',
    '',
    '-- References between record types (after the copy, so the order of the tables does not matter).',
    ...parts.flatMap((part) => part.references),
    '',
    '-- The details now live only in the tables above.',
    'ALTER TABLE zx_records DROP COLUMN IF EXISTS data;',
    "COMMENT ON TABLE zx_records IS 'ZYLAX: shared header of every record. Its details are in zx_<module>_<entity> (same record_id).';",
    "COMMENT ON COLUMN zx_records.sealed_data IS 'Secret fields of the record (salary, national ID...), encrypted with AES-256-GCM.';",
    '',
  ].join('\n')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [moduleKey, entityKey] = process.argv.slice(2)
  if (moduleKey) {
    const found = RECORD_TYPES.find(({ module, def }) => module.key === moduleKey && def.key === entityKey)
    if (!found) throw new Error(`Unknown record type ${moduleKey} ${entityKey}.`)
    const part = tableSql(found.module, found.def)
    process.stdout.write(`${[part.create, ...part.references].join('\n')}\n`)
  } else {
    process.stdout.write(migrationSql())
  }
}
