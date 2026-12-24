import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { query } from '../src/config/database.js'
import { RECORD_TYPES, storedColumns } from '../src/zylax/storage.js'
import { isRequired } from '../database/scripts/zylax-schema.js'

/** information_schema data_type of each field type (see database/scripts/zylax-schema.js). */
const SQL_TYPE = {
  text: 'character varying', phone: 'character varying', email: 'character varying', select: 'character varying',
  textarea: 'text', number: 'numeric', money: 'numeric', percent: 'numeric', integer: 'integer', user: 'integer',
  rating: 'smallint', boolean: 'boolean', month: 'character', date: 'date', datetime: 'timestamp with time zone',
  org: 'uuid', product: 'uuid', ref: 'uuid', quote: 'uuid', list: 'jsonb',
}

describe('ZYLAX storage: one table per record type, matching definitions.js', () => {
  it('has a table with a typed column for every stored field, and nothing else', async () => {
    const { rows } = await query(
      `SELECT table_name, column_name, data_type, is_nullable FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name LIKE 'zx\\_%'`,
    )
    const byTable = new Map()
    for (const row of rows) {
      if (!byTable.has(row.table_name)) byTable.set(row.table_name, new Map())
      byTable.get(row.table_name).set(row.column_name, row)
    }
    const problems = []
    for (const { module, def, table } of RECORD_TYPES) {
      const columns = byTable.get(table)
      if (!columns) { problems.push(`${table}: table missing (write a migration with database/scripts/zylax-schema.js)`); continue }
      const expected = storedColumns(module.key, def)
      for (const field of expected) {
        const column = columns.get(field.key)
        if (!column) { problems.push(`${table}.${field.key}: column missing`); continue }
        if (column.data_type !== SQL_TYPE[field.type]) problems.push(`${table}.${field.key}: ${column.data_type}, expected ${SQL_TYPE[field.type]}`)
        const nullable = field.type === 'list' ? 'NO' : isRequired(def, field) ? 'NO' : 'YES'
        if (column.is_nullable !== nullable) problems.push(`${table}.${field.key}: nullable ${column.is_nullable}, expected ${nullable}`)
      }
      const known = new Set(['record_id', 'created_at', ...expected.map((field) => field.key)])
      for (const name of columns.keys()) if (!known.has(name)) problems.push(`${table}.${name}: column not in definitions.js`)
    }
    assert.deepEqual(problems, [])
    assert.equal(RECORD_TYPES.length, 63)
  })

  it('keeps no details in zx_records itself', async () => {
    const { rowCount } = await query(
      `SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'zx_records' AND column_name = 'data'`,
    )
    assert.equal(rowCount, 0)
  })

  it('lets the database reject bad values, not only the app', async () => {
    const header = async (module, entity) => (await query(
      `INSERT INTO zx_records (ref_no, module, entity, title, status) VALUES ($1, $2, $3, 'Schema check', 'SUBMITTED') RETURNING record_id`,
      [`SCHEMA-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, module, entity],
    )).rows[0].record_id
    const id = await header('attendance', 'leave')
    try {
      const insert = (values) => query(
        'INSERT INTO zx_attendance_leave (record_id, leave_type, start_date, end_date) VALUES ($1, $2, $3, $4)',
        [id, ...values],
      )
      await assert.rejects(insert(['HOLIDAY', '2026-01-05', '2026-01-06']), /check constraint/)
      await assert.rejects(insert([null, '2026-01-05', '2026-01-06']), /null value/)
      await assert.rejects(insert(['ANNUAL', 'not a date', '2026-01-06']), /invalid input syntax/)
      await insert(['ANNUAL', '2026-01-05', '2026-01-06'])
      const profile = await header('people', 'profiles')
      await assert.rejects(
        query('INSERT INTO zx_people_profiles (record_id, "user", job_title) VALUES ($1, $2, $3)', [profile, 2147483000, 'Ghost']),
        /foreign key/,
      )
      await query('DELETE FROM zx_records WHERE record_id = $1', [profile])
    } finally {
      await query('DELETE FROM zx_records WHERE record_id = $1', [id])
    }
    assert.equal((await query('SELECT 1 FROM zx_attendance_leave WHERE record_id = $1', [id])).rowCount, 0)
  })
})
