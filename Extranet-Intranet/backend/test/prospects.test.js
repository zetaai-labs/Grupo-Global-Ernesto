import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import {
  parseTicket, parseScore, parseContacts, emailIssues, baseDomain, readProspectRows, rankProspect, ticketBand,
  parseParallelContacts, activityText,
} from '../src/services/prospects.service.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

const HEADERS = ['Firm Name', 'Match Score', 'Verdict', 'Location', 'Website', 'LinkedIn', 'Matched Stages', 'Matched Sectors',
  'Investment Focus', 'Ticket Size', 'Target Locations', 'Description', 'Investment Thesis', 'Related Portfolio Companies',
  'Portfolio Companies', 'Why Match', 'Evidence', 'Possible Competitor', 'Primary Contact', 'Primary Title', 'Primary Email',
  'Primary LinkedIn', 'All Contacts', 'Draft Outreach']

/** A small file in the same shape as Gatsbie's "Match Results" export: two title lines, a blank line, then the table. */
async function matchFile(stamp) {
  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet('Match Results')
  sheet.addRow(['Created by Gatsbie · gatsbie.net'])
  sheet.addRow(['Questions or need more? Contact us'])
  sheet.addRow([])
  sheet.addRow(HEADERS)
  const row = (values) => sheet.addRow(HEADERS.map((header) => values[header] ?? null))
  row({
    'Firm Name': `Costa Hotel Capital ${stamp}`, 'Match Score': '74%', Verdict: 'Strong Buy', Location: 'Madrid, Spain',
    Website: 'https://www.costahotel.example', 'Matched Sectors': 'Hospitality, Real estate, Lodging', 'Ticket Size': '€5M - €25M',
    'Target Locations': 'Spain, Portugal', 'Why Match': 'Invests in hotels in southern Spain.',
    'Primary Contact': 'Lucia Ruiz', 'Primary Title': 'Partner', 'Primary Email': 'lucia.ruiz@costahotel.example',
    'All Contacts': 'Lucia Ruiz (Partner) - lucia.ruiz@costahotel.example | Marc Vidal (Analyst (Hotels)) - marc.vidal@costahotel.example',
    'Draft Outreach': 'To: lucia.ruiz@costahotel.example\nSubject: Torremolinos hotel',
  })
  row({
    'Firm Name': `Nordic Fintech Fund ${stamp}`, 'Match Score': '33% (quick score)', Location: 'Oslo, Norway',
    Website: 'nordicfin.example', 'Matched Sectors': 'Fintech, Payments', 'Ticket Size': '$500K - $2M', 'Target Locations': 'Nordics',
    'All Contacts': 'Dr. Ola Berg (Partner) - dr..berg@nordicfin.example | The Team (Investment Team) - the@nordicfin.example',
  })
  row({ 'Firm Name': `Unknown Ticket Partners ${stamp}`, 'Match Score': '50% (quick score)', 'Ticket Size': 'Not specified', Website: 'utp.example' })
  row({ 'Firm Name': null, 'Match Score': '40%' })
  return Buffer.from(await workbook.xlsx.writeBuffer())
}

describe('Investor prospects: reading the matching list', () => {
  it('reads ticket sizes in several formats as euros', () => {
    assert.deepEqual(parseTicket('€5M - €25M'), { min: 5_000_000, max: 25_000_000 })
    assert.deepEqual(parseTicket('$10-50 m'), { min: 9_200_000, max: 46_000_000 })
    assert.deepEqual(parseTicket('$500,000 to $10 million'), { min: 460_000, max: 9_200_000 })
    assert.deepEqual(parseTicket('200.000 Euro'), { min: 200_000, max: 200_000 })
    assert.deepEqual(parseTicket('$25 – $250+ million'), { min: 23_000_000, max: 230_000_000 })
    assert.equal(parseTicket('Typical deals of $10-50 million; valuation $500M-$1B').max, 46_000_000)
    assert.equal(parseTicket('Unknown'), null)
    assert.equal(parseTicket(null), null)
  })

  it('reads scores and contacts, and flags broken or guessed emails', () => {
    assert.deepEqual(parseScore('33% (quick score)'), { score: 33, quick: true })
    assert.deepEqual(parseScore('62%'), { score: 62, quick: false })
    assert.deepEqual(parseScore(0.7), { score: 70, quick: false })
    assert.deepEqual(parseContacts('Ana (Head (RE)) - ana@x.com | Bo - bo@x.com'), [
      { name: 'Ana', title: 'Head (RE)', email: 'ana@x.com' }, { name: 'Bo', title: null, email: 'bo@x.com' },
    ])
    assert.equal(baseDomain('https://www.grosvenor.co.uk/en'), 'grosvenor.co.uk')
    assert.deepEqual(emailIssues('dr..henke@corecam.com', 'corecam.com'), ['BAD_EMAIL'])
    assert.deepEqual(emailIssues('s( )@atinuminvest.co.kr', null), ['BAD_EMAIL'])
    assert.deepEqual(emailIssues('the@bfbelmont.com', 'bfbelmont.com'), ['GUESSED_EMAIL'])
    assert.deepEqual(emailIssues('g.k@other.com', 'fabisman.com'), ['OTHER_DOMAIN'])
    assert.deepEqual(emailIssues('ana@capitaland.com', 'capitaland.com'), [])
    assert.equal(ticketBand(11_000_000), 'EUR 5M+')
    assert.equal(ticketBand(null), 'EUR 100K-500K')
  })

  it('pairs separate contact columns safely: never one person\'s email on another person', () => {
    // Same length: paired in order.
    assert.deepEqual(parseParallelContacts({ names: 'Ana Gil; Bo Lund', titles: 'Partner; Analyst', emails: 'ana@x.com; bo@x.com' }), [
      { name: 'Ana Gil', title: 'Partner', email: 'ana@x.com' }, { name: 'Bo Lund', title: 'Analyst', email: 'bo@x.com' },
    ])
    // Gaps are skipped in the export, so lengths differ: emails go to the person they clearly belong to.
    const people = parseParallelContacts({
      names: 'Marco Villasenor; Lucia Ruiz; Peter Smith', titles: 'Partner; Associate',
      emails: 'lruiz@fund.com; info@fund.com', linkedins: 'https://linkedin.com/in/marco-villasenor-12',
    })
    assert.deepEqual(people.map((p) => [p.name, p.title, p.email, p.linkedin ?? null]), [
      ['Marco Villasenor', null, null, 'https://linkedin.com/in/marco-villasenor-12'],
      ['Lucia Ruiz', null, 'lruiz@fund.com', null],
      ['Peter Smith', null, null, null],
      [null, null, 'info@fund.com', null],
    ])
    assert.equal(activityText('Yes'), 'Actively investing')
    assert.equal(activityText('No'), 'Not actively investing')
    assert.equal(activityText('Unknown'), 'Activity unconfirmed')
    assert.equal(activityText(''), null)
  })

  it('finds the header under the title lines and ranks a hotel fund first for a hotel room', async () => {
    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(await matchFile('unit'))
    const rows = []
    workbook.worksheets[0].eachRow({ includeEmpty: false }, (row) => rows.push({ rowNumber: row.number, cells: row.values.slice(1) }))
    const parsed = await readProspectRows(rows)
    assert.equal(parsed.source, 'GATSBIE')
    assert.equal(parsed.headerRow, 4)
    assert.equal(parsed.prospects.length, 3)
    assert.equal(parsed.skipped.length, 1)
    const [hotel, fintech] = parsed.prospects
    assert.equal(hotel.contacts.length, 2)
    assert.equal(hotel.contacts[0].primary, true)
    assert.deepEqual(hotel.data_issues, [])
    assert.deepEqual(fintech.data_issues.sort(), ['BAD_EMAIL', 'GUESSED_EMAIL'])

    const room = { sector: 'REAL_ESTATE', target_amount_eur: 11_790_000, location: 'Spain, Europe', keywords: 'hotel, hospitality' }
    const hotelFit = rankProspect(hotel, room)
    const fintechFit = rankProspect(fintech, room)
    assert.ok(hotelFit.fit > fintechFit.fit)
    assert.deepEqual(hotelFit.reasons.map((reason) => reason.code), ['SECTOR', 'TICKET_FITS', 'REGION'])
    assert.ok(fintechFit.reasons.some((reason) => reason.code === 'TICKET_OFF'))
  })
})

describe('Investor prospects in the vault', { skip: !process.env.VAULT_ENCRYPTION_KEY && 'VAULT_ENCRYPTION_KEY not set' }, () => {
  it('previews, imports encrypted, tracks, ranks per deal room, promotes and deletes; admin only', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const stamp = Date.now()
    const file = await matchFile(stamp)
    let roomId
    let investorId

    try {
      // Staff other than the Super Admin cannot see or import prospects.
      assert.equal((await request(app).get('/api/vault/prospects').set(auth(employee))).status, 403)
      assert.equal((await request(app).post('/api/vault/prospects/import').set(auth(employee)).attach('file', file, 'matches.xlsx')).status, 403)

      // Preview: nothing is saved, problems are counted.
      const preview = await request(app).post('/api/vault/prospects/import').set(auth(admin))
        .field('dry_run', 'true').attach('file', file, 'investor_matches.xlsx')
      assert.equal(preview.status, 200, JSON.stringify(preview.body))
      assert.equal(preview.body.data.dry_run, true)
      assert.equal(preview.body.data.total, 3)
      assert.equal(preview.body.data.ready, 1)
      assert.equal(preview.body.data.needs_check, 2)
      assert.equal(preview.body.data.skipped, 1)
      assert.equal(preview.body.data.issue_counts.BAD_EMAIL, 1)
      const notSaved = await query('SELECT COUNT(*)::int AS n FROM vault_prospects WHERE firm_name LIKE $1', [`%${stamp}`])
      assert.equal(notSaved.rows[0].n, 0)

      // Import: contacts are encrypted at rest.
      const imported = await request(app).post('/api/vault/prospects/import').set(auth(admin)).attach('file', file, 'investor_matches.xlsx')
      assert.equal(imported.status, 201, JSON.stringify(imported.body))
      assert.equal(imported.body.data.inserted, 3)
      const stored = await query('SELECT prospect_id, encrypted_contacts, ticket_min_eur FROM vault_prospects WHERE firm_name = $1', [`Costa Hotel Capital ${stamp}`])
      assert.equal(stored.rows[0].encrypted_contacts.includes('lucia'), false, 'no plaintext contacts in the database')
      assert.equal(Number(stored.rows[0].ticket_min_eur), 5_000_000)
      const prospectId = stored.rows[0].prospect_id

      // Importing the same file again updates instead of duplicating, and keeps the stage.
      await request(app).patch(`/api/vault/prospects/${prospectId}`).set(auth(admin)).send({ stage: 'CONTACTED' })
      const again = await request(app).post('/api/vault/prospects/import').set(auth(admin)).attach('file', file, 'investor_matches.xlsx')
      assert.deepEqual([again.body.data.inserted, again.body.data.updated], [0, 3])

      // The list has no contact details; the detail view decrypts them.
      const list = await request(app).get('/api/vault/prospects').set(auth(admin))
      const listed = list.body.data.find((item) => item.prospect_id === prospectId)
      assert.equal(listed.stage, 'CONTACTED')
      assert.equal(listed.contact_count, 2)
      assert.equal(JSON.stringify(list.body).includes('lucia.ruiz'), false)

      const note = await request(app).post(`/api/vault/prospects/${prospectId}/notes`).set(auth(admin)).send({ body: 'Called Lucia, wants the hotel data room.' })
      assert.equal(note.status, 201)
      const storedNote = await query('SELECT encrypted_body FROM vault_prospect_notes WHERE prospect_id = $1', [prospectId])
      assert.equal(storedNote.rows[0].encrypted_body.includes('Lucia'), false)

      const detail = await request(app).get(`/api/vault/prospects/${prospectId}`).set(auth(admin))
      assert.equal(detail.body.data.contacts[0].email, 'lucia.ruiz@costahotel.example')
      assert.match(detail.body.data.draft_outreach, /Torremolinos/)
      assert.equal(detail.body.data.notes[0].body, 'Called Lucia, wants the hotel data room.')
      assert.equal((await request(app).patch(`/api/vault/prospects/${prospectId}`).set(auth(admin)).send({ stage: 'MAYBE' })).status, 400)

      // A deal room with the project facts ranks the hotel fund first.
      const room = await request(app).post('/api/vault/rooms').set(auth(admin)).send({
        title: `Torremolinos hotel ${stamp}`, sector: 'REAL_ESTATE', target_amount_eur: 11790000, location: 'Spain, Europe', keywords: 'hotel, hospitality',
      })
      assert.equal(room.status, 201, JSON.stringify(room.body))
      roomId = room.body.data.room_id
      const matches = await request(app).get(`/api/vault/rooms/${roomId}/matches`).set(auth(admin)).query({ limit: 200 })
      const mine = matches.body.data.filter((item) => item.firm_name.endsWith(String(stamp)))
      assert.equal(mine[0].firm_name, `Costa Hotel Capital ${stamp}`)
      assert.ok(mine[0].reasons.some((reason) => reason.code === 'TICKET_FITS'))
      assert.equal((await request(app).patch(`/api/vault/rooms/${roomId}`).set(auth(admin)).send({ location: 'Andalucia' })).status, 200)

      // Information filter: list data must be checked before it becomes an investor record.
      assert.equal(listed.verification_status, 'UNVERIFIED')
      assert.equal((await request(app).post(`/api/vault/prospects/${prospectId}/investor`).set(auth(admin)).send({})).status, 409)
      const patchProspect = (body) => request(app).patch(`/api/vault/prospects/${prospectId}`).set(auth(admin)).send(body)
      assert.equal((await patchProspect({ verification_status: 'MISMATCH' })).status, 400, 'a mismatch needs a reason')
      assert.equal((await patchProspect({ verification_status: 'MISMATCH', verification_note: 'Ticket on call: €2M, not €5M.' })).status, 200)
      assert.equal((await request(app).post(`/api/vault/prospects/${prospectId}/investor`).set(auth(admin)).send({})).status, 409)
      assert.equal((await patchProspect({ verification_status: 'VERIFIED', verification_note: 'Confirmed by video call.' })).status, 200)
      const checked = (await request(app).get(`/api/vault/prospects/${prospectId}`).set(auth(admin))).body.data
      assert.equal(checked.verification_status, 'VERIFIED')
      assert.ok(checked.verified_at)
      assert.equal(checked.notes[0].body, 'Verified: Confirmed by video call.')

      // An interested, verified prospect becomes an investor record that can get deal-room access.
      const promoted = await request(app).post(`/api/vault/prospects/${prospectId}/investor`).set(auth(admin)).send({})
      assert.equal(promoted.status, 201, JSON.stringify(promoted.body))
      investorId = promoted.body.data.investor_id
      const investor = await request(app).get(`/api/vault/investors/${investorId}`).set(auth(admin))
      assert.equal(investor.body.data.profile.email, 'lucia.ruiz@costahotel.example')
      assert.equal(investor.body.data.investment_ticket_range, 'EUR 5M+')
      assert.equal((await request(app).post(`/api/vault/prospects/${prospectId}/investor`).set(auth(admin)).send({})).status, 409)
      assert.equal((await request(app).post(`/api/vault/rooms/${roomId}/access`).set(auth(admin)).send({ investor_id: investorId })).status, 201)

      // Erasure removes the prospect and its notes.
      assert.equal((await request(app).delete(`/api/vault/prospects/${prospectId}`).set(auth(admin))).status, 200)
      const gone = await query('SELECT COUNT(*)::int AS n FROM vault_prospect_notes WHERE prospect_id = $1', [prospectId])
      assert.equal(gone.rows[0].n, 0)

      const audit = await query("SELECT action FROM audit_logs WHERE action IN ('VAULT_IMPORT_PROSPECTS', 'VAULT_VIEW_PROSPECT', 'VAULT_DELETE_PROSPECT') AND created_at > now() - interval '5 minutes'")
      assert.equal(new Set(audit.rows.map((row) => row.action)).size, 3)
    } finally {
      await query('DELETE FROM vault_prospects WHERE firm_name LIKE $1', [`%${stamp}`])
      if (roomId) await query('DELETE FROM vault_deal_rooms WHERE room_id = $1', [roomId])
      if (investorId) await query('DELETE FROM investors_vault WHERE investor_id = $1', [investorId])
      await query("DELETE FROM notifications WHERE title LIKE 'Security alert: unauthorised Investor Vault%'")
    }
  })

  it('sorts imported lists into investor spaces; a fund can be in several; admin only', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const stamp = Date.now()
    // A sector list in the shape of a "browse funds" export: type, check size, backed companies, activity.
    const sectorList = async (firms) => {
      const workbook = new ExcelJS.Workbook()
      const sheet = workbook.addWorksheet('Funds')
      sheet.addRow(['Investor Name', 'Type', 'Location', 'Website', 'LinkedIn', 'Check Size', 'Stages', 'Sectors', 'Backed', 'Activity', 'Contact Name', 'Contact Email'])
      for (const [name, sectors] of firms) {
        sheet.addRow([name, 'VC', 'Guadalajara, Mexico', 'https://redwood.example', 'https://linkedin.com/company/redwood', '$300K-$1M',
          'Series A, Seed', sectors, 'GMI Cloud, MiSalud', 'Actively investing', 'Marco Villasenor', 'marco@redwood.example'])
      }
      return Buffer.from(await workbook.xlsx.writeBuffer())
    }
    const both = `Redwood Ventures ${stamp}`
    const importInto = (file, space) => request(app).post('/api/vault/prospects/import').set(auth(admin))
      .field('space', space).attach('file', file, 'funds.xlsx')

    try {
      assert.equal((await importInto(await sectorList([[both, 'Technology']]), 'MARS')).status, 400, 'unknown space')

      const latam = await importInto(await sectorList([[both, 'Technology'], [`Andes Capital ${stamp}`, 'Fintech']]), 'LATAM_IBERIA')
      assert.equal(latam.status, 201, JSON.stringify(latam.body))
      assert.equal(latam.body.data.space, 'LATAM_IBERIA')
      assert.equal(latam.body.data.inserted, 2)

      // The same fund in a second list joins that space too, without a duplicate row.
      const climate = await importInto(await sectorList([[both, 'Energy']]), 'CLIMATE_ENERGY')
      assert.deepEqual([climate.body.data.inserted, climate.body.data.updated], [0, 1])

      const list = await request(app).get('/api/vault/prospects').set(auth(admin))
      assert.deepEqual(list.body.meta.spaces, ['AEROSPACE_DEFENCE', 'CLIMATE_ENERGY', 'HEALTHCARE', 'LATAM_IBERIA'])
      const fund = list.body.data.find((item) => item.firm_name === both)
      assert.deepEqual(fund.spaces, ['CLIMATE_ENERGY', 'LATAM_IBERIA'])
      assert.equal(fund.fund_type, 'VC')
      assert.equal(fund.activity, 'Actively investing')
      assert.equal(fund.linkedin, 'https://linkedin.com/company/redwood')
      assert.equal(fund.contact_count, 1)
      assert.equal(JSON.stringify(list.body).includes('marco@redwood'), false, 'contacts stay out of the list')
      const detail = await request(app).get(`/api/vault/prospects/${fund.prospect_id}`).set(auth(admin))
      assert.equal(detail.body.data.portfolio, 'GMI Cloud, MiSalud')
      assert.equal(detail.body.data.contacts[0].email, 'marco@redwood.example')

      // The Super Admin can move a fund between spaces; nobody else can.
      const patch = (session, body) => request(app).patch(`/api/vault/prospects/${fund.prospect_id}`).set(auth(session)).send(body)
      assert.equal((await patch(employee, { spaces: ['HEALTHCARE'] })).status, 403)
      assert.equal((await patch(admin, { spaces: ['MARS'] })).status, 400)
      const moved = await patch(admin, { spaces: ['HEALTHCARE', 'AEROSPACE_DEFENCE', 'HEALTHCARE'] })
      assert.equal(moved.status, 200, JSON.stringify(moved.body))
      assert.equal(moved.body.message, 'Spaces updated.')
      const after = await query('SELECT spaces, stage FROM vault_prospects WHERE prospect_id = $1', [fund.prospect_id])
      assert.deepEqual(after.rows[0].spaces, ['AEROSPACE_DEFENCE', 'HEALTHCARE'])
      assert.equal(after.rows[0].stage, 'NOT_CONTACTED', 'moving spaces keeps the stage')
      assert.equal((await patch(admin, { spaces: [] })).status, 200, 'a fund can be taken out of every space')

      // A match list (score, reasons, outreach draft) and a sector list (activity, people) for the same fund:
      // importing one never erases what the other added, and the people are merged.
      const matchList = new ExcelJS.Workbook()
      const sheet = matchList.addWorksheet('Match Results')
      sheet.addRow(['Created by Gatsbie · gatsbie.net'])
      sheet.addRow(HEADERS)
      sheet.addRow(HEADERS.map((header) => ({ 'Firm Name': both, 'Match Score': '81%', 'Why Match': 'Backs Mexican fintech.',
        'Ticket Size': '$300K-$1M', Location: 'Guadalajara, Mexico', Website: 'https://redwood.example',
        'All Contacts': 'Ines Paz (Principal) - ines@redwood.example', 'Draft Outreach': 'Hola Ines' })[header] ?? null))
      const gatsbieList = async () => {
        const workbook = new ExcelJS.Workbook()
        const tab = workbook.addWorksheet('Data')
        tab.addRow(['Created by Gatsbie · gatsbie.net'])
        tab.addRow(['Firm Name', 'Firm Types', 'Location', 'Actively Investing', 'Ticket Size', 'Contact Names', 'Contact Titles', 'Contact Emails'])
        tab.addRow([both, 'VC', 'Guadalajara, Mexico', 'Yes', '', 'Marco Villasenor; Ines Paz', 'Partner', 'marco@redwood.example; ines@redwood.example'])
        return Buffer.from(await workbook.xlsx.writeBuffer())
      }
      assert.equal((await request(app).post('/api/vault/prospects/import').set(auth(admin)).attach('file', Buffer.from(await matchList.xlsx.writeBuffer()), 'm.xlsx')).status, 201)
      assert.equal((await importInto(await gatsbieList(), 'LATAM_IBERIA')).status, 201)
      const merged = (await request(app).get('/api/vault/prospects').set(auth(admin))).body.data.filter((item) => item.firm_name === both)
      const gatsbieFund = merged.find((item) => item.source === 'GATSBIE')
      assert.equal(gatsbieFund.match_score, 81, 'the sector list has no score and keeps the one from the match list')
      assert.equal(gatsbieFund.activity, 'Actively investing')
      assert.equal(gatsbieFund.ticket_text, '$300K-$1M')
      assert.deepEqual(gatsbieFund.spaces, ['LATAM_IBERIA'])
      const mergedDetail = (await request(app).get(`/api/vault/prospects/${gatsbieFund.prospect_id}`).set(auth(admin))).body.data
      assert.equal(mergedDetail.why_match, 'Backs Mexican fintech.')
      assert.equal(mergedDetail.draft_outreach, 'Hola Ines')
      assert.deepEqual(mergedDetail.contacts.map((c) => c.email).sort(), ['ines@redwood.example', 'marco@redwood.example'])
    } finally {
      await query('DELETE FROM vault_prospects WHERE firm_name LIKE $1', [`%${stamp}`])
      await query("DELETE FROM notifications WHERE title LIKE 'Security alert: unauthorised Investor Vault%'")
    }
  })

  it('shows what changed in each space on the "Live" panel, without contacts; admin only', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const stamp = Date.now()
    const list = async (rows) => {
      const workbook = new ExcelJS.Workbook()
      const sheet = workbook.addWorksheet('Funds')
      sheet.addRow(['Investor Name', 'Type', 'Location', 'Activity', 'Contact Name', 'Contact Email'])
      for (const [name, activity] of rows) sheet.addRow([name, 'VC', 'Lisbon, Portugal', activity, 'Rita Sousa', 'rita@tejo.example'])
      return Buffer.from(await workbook.xlsx.writeBuffer())
    }
    const importInto = async (file, space) => request(app).post('/api/vault/prospects/import').set(auth(admin))
      .field('space', space).attach('file', file, 'funds.xlsx')
    const live = (query) => request(app).get('/api/vault/prospects/live').query(query).set(auth(admin))
    const tejo = `Tejo Partners ${stamp}`
    const forTejo = (res) => res.body.data.filter((event) => event.firm_name === tejo)

    try {
      assert.equal((await importInto(await list([[tejo, 'Investing has slowed down']]), 'LATAM_IBERIA')).status, 201)
      let latam = forTejo(await live({ space: 'LATAM_IBERIA' }))
      assert.deepEqual(latam.map((event) => [event.kind, event.detail]), [['NEW_INVESTOR', 'Investing has slowed down']])
      assert.equal(forTejo(await live({ space: 'HEALTHCARE' })).length, 0, 'other spaces do not see it')

      // The same list again changes nothing, so it adds nothing to the panel.
      await importInto(await list([[tejo, 'Investing has slowed down']]), 'LATAM_IBERIA')
      assert.equal(forTejo(await live({ space: 'LATAM_IBERIA' })).length, 1)

      // A newer list: now actively investing, and also in Climate & Energy.
      await importInto(await list([[tejo, 'Actively investing']]), 'CLIMATE_ENERGY')
      const climate = forTejo(await live({ space: 'CLIMATE_ENERGY' }))
      assert.deepEqual(climate.map((event) => event.kind).sort(), ['ACTIVITY', 'JOINED_SPACE'])
      assert.equal(forTejo(await live({ space: 'LATAM_IBERIA' })).some((event) => event.detail === 'Actively investing'), true,
        'a change without a space shows in every space the fund is in')

      // Outreach and checks from the edit screen; tabs split investor news from outreach.
      const id = latam[0].prospect_id
      const patch = (body) => request(app).patch(`/api/vault/prospects/${id}`).set(auth(admin)).send(body)
      assert.equal((await patch({ stage: 'CONTACTED' })).status, 200)
      assert.equal((await patch({ stage: 'CONTACTED' })).status, 200, 'saving the same stage again')
      assert.equal((await patch({ verification_status: 'VERIFIED' })).status, 200)
      const outreach = forTejo(await live({ space: 'LATAM_IBERIA', tab: 'OUTREACH' }))
      assert.deepEqual(outreach.map((event) => event.kind), ['VERIFIED', 'STAGE'], 'newest first, one entry per real change')
      assert.equal(outreach[1].detail, 'CONTACTED')
      assert.equal(forTejo(await live({ space: 'LATAM_IBERIA', tab: 'INVESTORS' })).some((event) => event.kind === 'STAGE'), false)
      assert.ok(forTejo(await live({})).length >= 5, 'all spaces together')

      const everything = await live({})
      assert.equal(JSON.stringify(everything.body).includes('rita'), false, 'contact people never appear')
      assert.equal((await live({ space: 'MARS' })).status, 400)
      assert.equal((await request(app).get('/api/vault/prospects/live').set(auth(employee))).status, 403)

      // GDPR: deleting the fund removes its history too.
      assert.equal((await request(app).delete(`/api/vault/prospects/${id}`).set(auth(admin))).status, 200)
      assert.equal((await query('SELECT count(*)::int AS n FROM vault_prospect_events WHERE prospect_id = $1', [id])).rows[0].n, 0)
    } finally {
      await query('DELETE FROM vault_prospects WHERE firm_name LIKE $1', [`%${stamp}`])
      await query("DELETE FROM notifications WHERE title LIKE 'Security alert: unauthorised Investor Vault%'")
    }
  })
})

describe('Investor prospects: follow-up from the Intranet', { skip: !process.env.VAULT_ENCRYPTION_KEY && 'VAULT_ENCRYPTION_KEY not set' }, () => {
  it('tracks priority, next step and follow-up date; an opted-out fund is never followed up', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const stamp = Date.now()
    const name = `Follow Up Ventures ${stamp}`
    const { rows } = await query("INSERT INTO vault_prospects (source, firm_name, verification_status) VALUES ('MANUAL', $1, 'VERIFIED') RETURNING prospect_id", [name])
    const id = rows[0].prospect_id
    const patch = (body, session = admin) => request(app).patch(`/api/vault/prospects/${id}`).set(auth(session)).send(body)
    const fund = async () => (await request(app).get('/api/vault/prospects').set(auth(admin))).body.data.find((item) => item.firm_name === name)
    try {
      assert.equal((await patch({ priority: 'P1' }, employee)).status, 403)
      const saved = await patch({ priority: 'P1', next_step: 'Verify the partner on the official website', follow_up_on: '2026-12-25' })
      assert.equal(saved.status, 200, JSON.stringify(saved.body))
      assert.equal(saved.body.message, 'Follow-up saved.')
      let item = await fund()
      assert.deepEqual([item.priority, item.next_step, item.follow_up_on], ['P1', 'Verify the partner on the official website', '2026-12-25'])

      assert.equal((await patch({ priority: 'P9' })).body.message, 'Choose a valid priority.')
      assert.equal((await patch({ follow_up_on: '25/12/2026' })).body.message, 'Choose a valid follow-up date.')
      assert.equal((await patch({ next_step: 'x'.repeat(501) })).status, 400)
      assert.equal((await patch({ stage: 'MEETING' })).status, 200, 'meeting is a stage')
      assert.equal((await request(app).get('/api/vault/prospects').set(auth(admin))).body.meta.priorities.join(), 'P1,P2,P3')

      // Clearing a field with null; the other fields stay.
      assert.equal((await patch({ next_step: null })).status, 200)
      item = await fund()
      assert.deepEqual([item.priority, item.next_step, item.follow_up_on], ['P1', null, '2026-12-25'])

      // Opting out: the follow-up date goes, it is noted, and no follow-up or investor record is allowed.
      assert.equal((await patch({ stage: 'OPTED_OUT' })).status, 200)
      item = await fund()
      assert.equal(item.stage, 'OPTED_OUT')
      assert.equal(item.follow_up_on, null)
      assert.ok(item.opted_out_at)
      assert.equal((await patch({ follow_up_on: '2027-01-10' })).status, 409)
      assert.equal((await request(app).post(`/api/vault/prospects/${id}/investor`).set(auth(admin)).send({ email: 'x@example.test' })).status, 409)
      // Reopening needs a written reason, which is kept as a note.
      assert.equal((await patch({ stage: 'CONTACTED' })).status, 400)
      assert.equal((await patch({ stage: 'CONTACTED', reason: 'Marked by mistake; they asked for a call' })).status, 200)
      item = await fund()
      assert.equal(item.opted_out_at, null)
      const notes = (await request(app).get(`/api/vault/prospects/${id}`).set(auth(admin))).body.data.notes.map((note) => note.body)
      assert.ok(notes.includes('Opted out: asked not to be contacted again.'))
      assert.ok(notes.includes('Reopened after opting out: Marked by mistake; they asked for a call'))
    } finally {
      await query('DELETE FROM vault_prospects WHERE prospect_id = $1', [id])
      await query("DELETE FROM notifications WHERE title LIKE 'Security alert: unauthorised Investor Vault%'")
    }
  })
})

describe('Investor prospects: follow-up plan import', { skip: !process.env.VAULT_ENCRYPTION_KEY && 'VAULT_ENCRYPTION_KEY not set' }, () => {
  it('fills priority, next step and encrypted messages of funds already imported; creates and sends nothing', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const stamp = Date.now()
    const insert = async (name, stage = 'NOT_CONTACTED') => (await query(
      "INSERT INTO vault_prospects (source, firm_name, stage) VALUES ('GATSBIE', $1, $2) RETURNING prospect_id", [name, stage],
    )).rows[0].prospect_id
    const plain = await insert(`Plan Fund ${stamp}`)
    const short = await insert(`NIF${stamp}`)
    const optedOut = await insert(`Quiet Fund ${stamp}`, 'OPTED_OUT')

    // Ernesto's workbook: an instructions sheet first, then two sheets with title lines above the header.
    const workbook = new ExcelJS.Workbook()
    workbook.addWorksheet('INICIO Y AVISOS').addRow(['Mensajes personalizados — uno por uno'])
    const messages = workbook.addWorksheet('MENSAJES UNO POR UNO')
    messages.addRow(['Mensajes uno por uno — 3 firmas'])
    messages.addRow([])
    messages.addRow(['Prioridad', 'Firma', 'Contacto sugerido (nombre y cargo)', 'Estado de verificación', 'Asunto', 'Mensaje inicial en español', 'Mensaje inicial en inglés', 'Seguimiento día 3'])
    messages.addRow(['P1 — Primera oleada', `Plan Fund ${stamp}`, 'Ana Ruiz — Partner', 'NO validado', 'Hola', 'Hola, Ana: …', 'Hello Ana …', 'Retomo mi mensaje'])
    messages.addRow(['P2 — Segunda oleada', `NIF${stamp} (Innovation Fund)`, null, null, 'Asunto NIF', 'Hola NIF', null, null])
    messages.addRow(['P3 — Reserva', `Quiet Fund ${stamp}`, null, null, 'x', 'x', null, null])
    messages.addRow(['P1 — Primera oleada', `Missing Fund ${stamp}`, null, null, 'x', 'x', null, null])
    const plan = workbook.addWorksheet('IMPORTACIÓN PLATAFORMA')
    plan.addRow(['ID', 'Firma', 'Prioridad', 'Etiqueta CRM', 'Próximo paso'])
    plan.addRow(['GG-1', `Plan Fund ${stamp}`, 'P1 — Primera oleada', 'VC-MADRID / P1', 'Verificar a Ana en la web oficial'])
    const file = Buffer.from(await workbook.xlsx.writeBuffer())
    const upload = (session, dryRun) => {
      const call = request(app).post('/api/vault/prospects/import').set(auth(session))
      if (dryRun) call.field('dry_run', 'true')
      return call.attach('file', file, 'mensajes.xlsx')
    }
    try {
      assert.equal((await upload(employee, true)).status, 403)
      const preview = await upload(admin, true)
      assert.equal(preview.status, 200, JSON.stringify(preview.body))
      assert.equal(preview.body.data.kind, 'PLAN')
      assert.equal(preview.body.data.total, 4)
      assert.equal(preview.body.data.matched, 3)
      assert.deepEqual(preview.body.data.not_found, [`Missing Fund ${stamp}`])
      assert.deepEqual(preview.body.data.opted_out, [`Quiet Fund ${stamp}`])
      assert.equal((await query('SELECT priority FROM vault_prospects WHERE prospect_id = $1', [plain])).rows[0].priority, null, 'a preview saves nothing')

      const done = await upload(admin, false)
      assert.equal(done.status, 201, JSON.stringify(done.body))
      assert.deepEqual([done.body.data.updated, done.body.data.opted_out_skipped], [2, 1])
      const { rows } = await query('SELECT prospect_id, priority, next_step, encrypted_plan FROM vault_prospects WHERE prospect_id = ANY($1)', [[plain, short, optedOut]])
      const byId = Object.fromEntries(rows.map((row) => [row.prospect_id, row]))
      assert.deepEqual([byId[plain].priority, byId[plain].next_step], ['P1', 'Verificar a Ana en la web oficial'])
      assert.equal(byId[short].priority, 'P2', 'a bracketed part of the name is ignored when matching')
      assert.deepEqual([byId[optedOut].priority, byId[optedOut].encrypted_plan], [null, null], 'an opted-out fund is left untouched')
      assert.ok(!byId[plain].encrypted_plan.includes('Ana'), 'messages are stored encrypted')
      assert.equal((await query('SELECT count(*)::int AS total FROM vault_prospects WHERE firm_name = $1', [`Missing Fund ${stamp}`])).rows[0].total, 0)

      const detail = (await request(app).get(`/api/vault/prospects/${plain}`).set(auth(admin))).body.data
      assert.equal(detail.plan.message_es, 'Hola, Ana: …')
      assert.equal(detail.plan.message_en, 'Hello Ana …')
      assert.equal(detail.plan.follow_up_3, 'Retomo mi mensaje')
      assert.equal(detail.plan.suggested_contact, 'Ana Ruiz — Partner')
      assert.equal(detail.plan.crm_tag, 'VC-MADRID / P1')
      assert.equal(JSON.stringify((await request(app).get('/api/vault/prospects').set(auth(admin))).body).includes('Hola, Ana'), false, 'messages stay out of the list')
    } finally {
      await query('DELETE FROM vault_prospects WHERE prospect_id = ANY($1)', [[plain, short, optedOut]])
      await query("DELETE FROM notifications WHERE title LIKE 'Security alert: unauthorised Investor Vault%'")
    }
  })
})
