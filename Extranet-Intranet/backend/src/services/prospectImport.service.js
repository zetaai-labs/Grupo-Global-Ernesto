import { query, withTransaction } from '../config/database.js'
import { openProfile, sealProfile } from './vault.service.js'

/**
 * Saves parsed investor prospects (readProspectRows) into the Investor Vault. Used by the
 * "Import list" screen and by the prospects:import command. Contacts and the outreach draft are
 * encrypted before they are written; a firm already imported from the same source is updated.
 * With a space (one of INVESTOR_SPACES), every fund in the file is added to that space; a fund
 * already in other spaces keeps them, so the same fund can be in Climate and in LatAm.
 *
 * Lists differ: a "match results" file has a score and reasons, a sector list has activity and
 * more people. Importing one never erases what another one added: empty values keep the stored
 * ones, and contacts are merged (same email or name = same person).
 */

const contactKey = (contact) => (contact.email ? `e:${contact.email.toLowerCase()}` : `n:${String(contact.name || '').toLowerCase()}`)

/** New contacts first, then the stored ones the new list does not have. */
export function mergeContacts(fresh, stored) {
  const seen = new Set(fresh.map(contactKey))
  return [...fresh, ...stored.filter((contact) => !seen.has(contactKey(contact)))]
}

function issuesFor(contacts, hasTicket) {
  const issues = new Set()
  if (!contacts.length) issues.add('NO_CONTACT')
  for (const contact of contacts) (contact.issues || []).filter((code) => code !== 'NO_EMAIL').forEach((code) => issues.add(code))
  if (contacts.length && !contacts.some((contact) => contact.email)) issues.add('NO_EMAIL')
  if (!hasTicket) issues.add('NO_TICKET')
  return [...issues]
}

async function storedFor(source, names) {
  const { rows } = await query(
    'SELECT lower(firm_name) AS name, encrypted_contacts, ticket_text, activity, spaces FROM vault_prospects WHERE source = $1 AND lower(firm_name) = ANY($2)',
    [source, names],
  )
  return new Map(rows.map((row) => [row.name, row]))
}

async function openStored(row) {
  if (!row?.encrypted_contacts) return {}
  try {
    return await openProfile(row.encrypted_contacts)
  } catch {
    return {} // Unreadable with the current key: the new list's contacts replace it.
  }
}

/** What this import changed for one fund, for the "Live" panel. Fund facts only, never contacts. */
export function importEvents({ inserted, before, activity, space }) {
  if (inserted) return [{ kind: 'NEW_INVESTOR', space, detail: activity || null }]
  const events = []
  if (space && !(before?.spaces || []).includes(space)) events.push({ kind: 'JOINED_SPACE', space, detail: null })
  if (activity && activity !== before?.activity) events.push({ kind: 'ACTIVITY', space: null, detail: activity })
  return events
}

async function recordImportEvents(client, row, item, space, userId) {
  for (const event of importEvents({ inserted: row.inserted, before: item.before, activity: item.activity ?? null, space })) {
    await client.query(
      'INSERT INTO vault_prospect_events (prospect_id, kind, space, detail, created_by) VALUES ($1, $2, $3, $4, $5)',
      [row.prospect_id, event.kind, event.space, event.detail && String(event.detail).slice(0, 255), userId],
    )
  }
}

export async function saveProspects(parsed, userId, space = null) {
  const spaces = space ? [space] : []
  const stored = await storedFor(parsed.source, parsed.prospects.map((item) => item.firm_name.toLowerCase()))
  // Merge with what is stored and encrypt first (a key service may be remote), then write in one transaction.
  const sealed = []
  for (let index = 0; index < parsed.prospects.length; index += 10) {
    const batch = parsed.prospects.slice(index, index + 10)
    sealed.push(...await Promise.all(batch.map(async (item) => {
      const before = stored.get(item.firm_name.toLowerCase())
      const old = await openStored(before)
      const contacts = before ? mergeContacts(item.contacts, old.contacts || []) : item.contacts
      const draft = item.draft_outreach || old.draft_outreach || null
      return {
        ...item,
        before,
        contacts,
        data_issues: before ? issuesFor(contacts, Boolean(item.ticket_text || before.ticket_text)) : item.data_issues,
        encrypted_contacts: await sealProfile({ contacts, draft_outreach: draft }),
      }
    })))
  }
  return withTransaction(async (client) => {
    let inserted = 0
    for (const item of sealed) {
      const { rows } = await client.query(
        `INSERT INTO vault_prospects (source, firm_name, match_score, quick_score, verdict, location, website, linkedin, stages, sectors,
           ticket_text, ticket_min_eur, ticket_max_eur, target_locations, description, thesis, why_match, evidence, portfolio,
           contact_count, encrypted_contacts, data_issues, created_by, spaces, fund_type, activity)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26)
         ON CONFLICT (source, lower(firm_name)) DO UPDATE SET
           -- Information filter: if the list now says something different, the check must be done again.
           verification_status = CASE
             WHEN (vault_prospects.ticket_text, vault_prospects.location, vault_prospects.website)
                  IS DISTINCT FROM (COALESCE(EXCLUDED.ticket_text, vault_prospects.ticket_text),
                                    COALESCE(EXCLUDED.location, vault_prospects.location),
                                    COALESCE(EXCLUDED.website, vault_prospects.website)) THEN 'UNVERIFIED'
             ELSE vault_prospects.verification_status END,
           firm_name = EXCLUDED.firm_name,
           -- A list without scores (a sector list) keeps the score from the match list.
           quick_score = CASE WHEN EXCLUDED.match_score IS NULL THEN vault_prospects.quick_score ELSE EXCLUDED.quick_score END,
           match_score = COALESCE(EXCLUDED.match_score, vault_prospects.match_score),
           verdict = COALESCE(EXCLUDED.verdict, vault_prospects.verdict),
           location = COALESCE(EXCLUDED.location, vault_prospects.location),
           website = COALESCE(EXCLUDED.website, vault_prospects.website),
           linkedin = COALESCE(EXCLUDED.linkedin, vault_prospects.linkedin),
           stages = COALESCE(EXCLUDED.stages, vault_prospects.stages),
           sectors = COALESCE(EXCLUDED.sectors, vault_prospects.sectors),
           ticket_min_eur = CASE WHEN EXCLUDED.ticket_text IS NULL THEN vault_prospects.ticket_min_eur ELSE EXCLUDED.ticket_min_eur END,
           ticket_max_eur = CASE WHEN EXCLUDED.ticket_text IS NULL THEN vault_prospects.ticket_max_eur ELSE EXCLUDED.ticket_max_eur END,
           ticket_text = COALESCE(EXCLUDED.ticket_text, vault_prospects.ticket_text),
           target_locations = COALESCE(EXCLUDED.target_locations, vault_prospects.target_locations),
           description = COALESCE(EXCLUDED.description, vault_prospects.description),
           thesis = COALESCE(EXCLUDED.thesis, vault_prospects.thesis),
           why_match = COALESCE(EXCLUDED.why_match, vault_prospects.why_match),
           evidence = COALESCE(EXCLUDED.evidence, vault_prospects.evidence),
           portfolio = COALESCE(EXCLUDED.portfolio, vault_prospects.portfolio),
           contact_count = EXCLUDED.contact_count, encrypted_contacts = EXCLUDED.encrypted_contacts,
           data_issues = EXCLUDED.data_issues,
           spaces = ARRAY(SELECT DISTINCT unnest(vault_prospects.spaces || EXCLUDED.spaces) ORDER BY 1),
           fund_type = COALESCE(EXCLUDED.fund_type, vault_prospects.fund_type),
           activity = COALESCE(EXCLUDED.activity, vault_prospects.activity),
           updated_at = now()
         RETURNING prospect_id, (xmax = 0) AS inserted`,
        [parsed.source, item.firm_name, item.match_score, item.quick_score, item.verdict, item.location, item.website, item.linkedin,
          item.stages, item.sectors, item.ticket_text, item.ticket_min_eur, item.ticket_max_eur, item.target_locations,
          item.description, item.thesis, item.why_match, item.evidence, item.portfolio, item.contacts.length,
          item.encrypted_contacts, JSON.stringify(item.data_issues), userId, spaces, item.fund_type ?? null, item.activity ?? null],
      )
      if (rows[0].inserted) inserted += 1
      await recordImportEvents(client, rows[0], item, space, userId)
    }
    return { inserted, updated: sealed.length - inserted }
  })
}
