import { withTransaction } from '../config/database.js'
import { sealProfile } from './vault.service.js'

/**
 * Saves parsed investor prospects (readProspectRows) into the Investor Vault. Used by the
 * "Import list" screen and by the prospects:import command. Contacts and the outreach draft are
 * encrypted before they are written; a firm already imported from the same source is updated.
 * With a space (one of INVESTOR_SPACES), every fund in the file is added to that space; a fund
 * already in other spaces keeps them, so the same fund can be in Climate and in LatAm.
 */
export async function saveProspects(parsed, userId, space = null) {
  const spaces = space ? [space] : []
  // Encrypt first (a key service may be remote), then write everything in one transaction.
  const sealed = []
  for (let index = 0; index < parsed.prospects.length; index += 10) {
    const batch = parsed.prospects.slice(index, index + 10)
    sealed.push(...await Promise.all(batch.map(async (item) => ({
      ...item,
      encrypted_contacts: await sealProfile({ contacts: item.contacts, draft_outreach: item.draft_outreach }),
    }))))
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
                  IS DISTINCT FROM (EXCLUDED.ticket_text, EXCLUDED.location, EXCLUDED.website) THEN 'UNVERIFIED'
             ELSE vault_prospects.verification_status END,
           firm_name = EXCLUDED.firm_name, match_score = EXCLUDED.match_score, quick_score = EXCLUDED.quick_score,
           verdict = EXCLUDED.verdict, location = EXCLUDED.location, website = EXCLUDED.website, linkedin = EXCLUDED.linkedin,
           stages = EXCLUDED.stages, sectors = EXCLUDED.sectors, ticket_text = EXCLUDED.ticket_text,
           ticket_min_eur = EXCLUDED.ticket_min_eur, ticket_max_eur = EXCLUDED.ticket_max_eur,
           target_locations = EXCLUDED.target_locations, description = EXCLUDED.description, thesis = EXCLUDED.thesis,
           why_match = EXCLUDED.why_match, evidence = EXCLUDED.evidence, portfolio = EXCLUDED.portfolio,
           contact_count = EXCLUDED.contact_count, encrypted_contacts = EXCLUDED.encrypted_contacts,
           data_issues = EXCLUDED.data_issues,
           spaces = ARRAY(SELECT DISTINCT unnest(vault_prospects.spaces || EXCLUDED.spaces) ORDER BY 1),
           fund_type = COALESCE(EXCLUDED.fund_type, vault_prospects.fund_type),
           activity = COALESCE(EXCLUDED.activity, vault_prospects.activity),
           updated_at = now()
         RETURNING (xmax = 0) AS inserted`,
        [parsed.source, item.firm_name, item.match_score, item.quick_score, item.verdict, item.location, item.website, item.linkedin,
          item.stages, item.sectors, item.ticket_text, item.ticket_min_eur, item.ticket_max_eur, item.target_locations,
          item.description, item.thesis, item.why_match, item.evidence, item.portfolio, item.contacts.length,
          item.encrypted_contacts, JSON.stringify(item.data_issues), userId, spaces, item.fund_type ?? null, item.activity ?? null],
      )
      if (rows[0].inserted) inserted += 1
    }
    return { inserted, updated: sealed.length - inserted }
  })
}
