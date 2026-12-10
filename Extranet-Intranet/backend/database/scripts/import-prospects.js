// Loads an investor-matching list (such as Gatsbie's "investor_matches_200_results.xlsx") into the
// Investor Vault → Prospects, the same way as the "Import list" button. Safe on production: it adds
// no demo data, and running it again updates the same firms instead of duplicating them.
//
//   npm run prospects:import -- --file "C:\path\investor_matches_200_results.xlsx"
//   npm run prospects:import -- --file list.xlsx --dry-run yes     (check the file, save nothing)
//   npm run prospects:import -- --file climate.xlsx --space CLIMATE_ENERGY   (put the list in an investor space)
//   Spaces: AEROSPACE_DEFENCE, CLIMATE_ENERGY, HEALTHCARE, LATAM_IBERIA
//
// The file holds personal data: keep it out of Git and delete server copies after the import.
// Contacts are encrypted with VAULT_ENCRYPTION_KEY (or the KMS key), so set that first.
import fs from 'node:fs'
import path from 'node:path'
import pool, { query } from '../../src/config/database.js'
import { readSpreadsheet } from '../../src/imports/parser.js'
import { readProspectRows } from '../../src/services/prospects.service.js'
import { saveProspects } from '../../src/services/prospectImport.service.js'
import { writeAudit } from '../../src/services/audit.js'
import { parseArgs } from './create-admin.js'
import { INVESTOR_SPACES } from '../../src/config/spaces.js'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  const file = args.file && path.resolve(args.file)
  if (!file || !fs.existsSync(file)) throw new Error('Give the list with --file "path\\to\\file.xlsx".')
  if (!/\.(xlsx|csv)$/i.test(file)) throw new Error('The list must be an .xlsx or .csv file.')
  const space = args.space ? String(args.space).toUpperCase() : null
  if (space && !INVESTOR_SPACES.includes(space)) throw new Error(`--space must be one of: ${INVESTOR_SPACES.join(', ')}.`)

  const parsed = await readProspectRows(readSpreadsheet(file, path.basename(file)))
  if (!parsed.headerRow) throw new Error('No "Firm Name" column was found. Use the investor match results file.')
  if (!parsed.prospects.length) throw new Error('The file has no investors to import.')
  const needsCheck = parsed.prospects.filter((item) => item.data_issues.length).length
  console.log(`[READ] ${parsed.prospects.length} investors (${parsed.prospects.length - needsCheck} ready, ${needsCheck} need checking), ${parsed.skipped.length} rows skipped.`)
  if (args['dry-run'] === 'yes') return console.log('[DRY RUN] Nothing was saved.')

  // Imported in the name of the Super Administrator, who is the only one who can open the list.
  const admin = (await query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id WHERE r.name = 'admin' AND u.status = 'active' ORDER BY u.created_at LIMIT 1`,
  )).rows[0]
  if (!admin) throw new Error('Create the Super Administrator first (npm run admin:create).')

  const counts = await saveProspects(parsed, admin.id, space)
  await writeAudit(admin.id, 'VAULT_IMPORT_PROSPECTS', 'investors_vault', null, { file: path.basename(file), source: parsed.source, space, via: 'command', ...counts })
  console.log(`[OK] Investor Vault → Prospects${space ? ` (space ${space})` : ''}: ${counts.inserted} new, ${counts.updated} updated.`)
}

try {
  await main()
} catch (error) {
  console.error(`[FAILED] ${error.message}`)
  process.exitCode = 1
} finally {
  await pool.end()
}
