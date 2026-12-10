/**
 * Investor prospects: reading an investor-matching export (such as Gatsbie's "Match Results"),
 * checking its contact data, and ranking prospects for a deal room. Pure functions, no database.
 */

const MAX_TEXT = 8000

// Rough rates to compare ticket sizes written in other currencies. Ranking only, never money.
const TO_EUR = { EUR: 1, USD: 0.92, GBP: 1.17, CHF: 1.05, AED: 0.25, JPY: 0.0062, INR: 0.011 }

/** Keywords that describe each deal-room sector, used when a room has no keywords of its own. */
export const SECTOR_KEYWORDS = {
  REAL_ESTATE: ['real estate', 'property', 'hotel', 'hospitality', 'lodging', 'residential', 'housing', 'land', 'proptech', 'real asset'],
  FINTECH: ['fintech', 'payments', 'banking', 'financial services', 'insurtech'],
  HEALTHCARE: ['health', 'medical', 'biotech', 'pharma', 'medtech', 'life science', 'biology', 'hospital', 'ecology'],
  CYBERSECURITY: ['cyber', 'security', 'identity'],
  CROSS_BORDER_TRADE: ['trade', 'logistics', 'supply chain', 'export', 'import'],
  // Gatsbie categories (client meeting, 8 Dec 2026).
  AEROSPACE_DEFENCE: ['aerospace', 'defense', 'defence', 'aviation', 'space tech', 'satellite', 'drone'],
  CLIMATE_ENERGY: ['climate', 'energy', 'renewable', 'solar', 'wind power', 'cleantech', 'clean tech', 'hydrogen', 'carbon', 'battery'],
  LATAM_IBERIA: ['latam', 'latin america', 'iberia', 'iberian'],
  FAMILY_OFFICES: ['family office'],
}

/** Column names in the export, matched without regard to case or spacing. */
const COLUMNS = {
  firm_name: ['firm name', 'fund name', 'investor name', 'investor', 'firm', 'fund', 'name'],
  // Kind of investor and activity (investor spaces, 10 Dec 2026).
  fund_type: ['firm types', 'investor type', 'fund type', 'firm type', 'type'],
  activity: ['actively investing', 'activity', 'investing status', 'activity status', 'status'],
  match_score: ['match score', 'score'],
  verdict: ['verdict'],
  location: ['location', 'hq'],
  website: ['website'],
  linkedin: ['linkedin'],
  stages: ['matched stages', 'preferred stages', 'stages'],
  sectors: ['matched sectors', 'investment sectors', 'sectors'],
  focus: ['investment focus'],
  ticket: ['ticket size', 'check size', 'ticket'],
  target_locations: ['target locations', 'regions'],
  description: ['description'],
  thesis: ['investment thesis', 'thesis'],
  related_portfolio: ['related portfolio companies'],
  portfolio: ['portfolio companies', 'portfolio', 'backed companies', 'backed'],
  why_match: ['why match', 'fit reasons'],
  evidence: ['evidence', 'investment activity notes'],
  primary_contact: ['primary contact', 'contact name', 'partner'],
  primary_title: ['primary title'],
  primary_email: ['primary email', 'contact email', 'email'],
  primary_linkedin: ['primary linkedin'],
  all_contacts: ['all contacts', 'contacts'],
  // "Browse funds" exports: one column per contact fact, values separated by ";".
  contact_names: ['contact names'],
  contact_titles: ['contact titles'],
  contact_emails: ['contact emails'],
  contact_linkedins: ['contact linkedin'],
  contact_phones: ['contact phones'],
  draft_outreach: ['draft outreach'],
}

const normalizeHeader = (value) => String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

/** A cell as trimmed text, or null for empty and placeholder values. */
export function text(value, max = MAX_TEXT) {
  if (value === null || value === undefined) return null
  const result = String(value).replace(/\r\n/g, '\n').trim()
  if (!result || /^(none|null|n\/a|na|-|—)$/i.test(result)) return null
  return result.slice(0, max)
}

/** "62%", "33% (quick score)", 0.62 or 62 -> { score, quick }. */
export function parseScore(value) {
  if (value === null || value === undefined || value === '') return { score: null, quick: false }
  const quick = /quick/i.test(String(value))
  let number = typeof value === 'number' ? value : Number.parseFloat(String(value).replace(',', '.'))
  if (!Number.isFinite(number)) return { score: null, quick }
  if (typeof value === 'number' && number > 0 && number <= 1) number *= 100
  return { score: Math.max(0, Math.min(100, Math.round(number))), quick }
}

function currencyOf(lower) {
  if (/£|gbp|pound/.test(lower)) return 'GBP'
  if (/€|eur|euro/.test(lower)) return 'EUR'
  if (/chf/.test(lower)) return 'CHF'
  if (/aed|dirham/.test(lower)) return 'AED'
  if (/¥|jpy|yen/.test(lower)) return 'JPY'
  if (/₹|inr|rupee/.test(lower)) return 'INR'
  return 'USD' // "$" or no symbol: the matching exports are written in US dollars by default.
}

const UNIT = { k: 1e3, thousand: 1e3, cr: 1e7, crore: 1e7, crores: 1e7, m: 1e6, mm: 1e6, mn: 1e6, mio: 1e6, million: 1e6, millions: 1e6, b: 1e9, bn: 1e9, billion: 1e9 }

function plainNumber(raw) {
  // "200.000" and "666,667" are thousands separators; "2.5" and "2,5" are decimals.
  if (/^\d{1,3}([.,]\d{3})+$/.test(raw)) return Number(raw.replace(/[.,]/g, ''))
  return Number(raw.replace(',', '.'))
}

/** "$5M - $25M", "€15m-€100m", "$10-50 m", "200.000 Euro" -> { min, max } in euros, or null. */
export function parseTicket(value) {
  const source = text(value, 255)
  if (!source) return null
  // Only the first statement counts: later ones are usually fund sizes or valuations. Drop citations like [2].
  const lower = source.toLowerCase().split(';')[0].replace(/\[\d+\]/g, '')
  const matches = [...lower.matchAll(/(\d+(?:[.,]\d+)*)\+?\s*(thousand|millions?|billion|crores?|cr|mio|mm|mn|bn|k|m|b)?(?![a-z])/g)].slice(0, 2)
  if (!matches.length) return null
  const lastUnit = [...matches].reverse().find((match) => match[2])?.[2]
  const values = matches
    .map((match) => {
      const number = plainNumber(match[1])
      // "$10-50 m": a bare small number shares the unit written after the range.
      return number * (UNIT[match[2] || (number < 1000 ? lastUnit : '')] || 1)
    })
    .filter((number) => Number.isFinite(number) && number >= 1000)
  if (!values.length) return null
  const rate = TO_EUR[currencyOf(lower)]
  return { min: Math.round(Math.min(...values) * rate), max: Math.round(Math.max(...values) * rate) }
}

/** The deal-room ticket band that best describes a fund's usual cheque. */
export function ticketBand(minEur) {
  if (!minEur || minEur < 500_000) return 'EUR 100K-500K'
  if (minEur < 1_000_000) return 'EUR 500K-1M'
  if (minEur < 5_000_000) return 'EUR 1M-5M'
  return 'EUR 5M+'
}

/** "Name (Title) - email | Name (Title) - email" -> [{ name, title, email }]. */
export function parseContacts(value) {
  const source = text(value, 50_000)
  if (!source) return []
  return source.split(/\s*\|\s*/).map((part) => {
    const dash = part.lastIndexOf(' - ')
    const person = dash >= 0 ? part.slice(0, dash) : part
    const email = dash >= 0 ? part.slice(dash + 3).trim() : null
    const open = person.indexOf('(')
    const close = person.lastIndexOf(')')
    const name = (open > 0 ? person.slice(0, open) : person).trim()
    const title = open > 0 && close > open ? person.slice(open + 1, close).trim() : null
    return { name: name.slice(0, 255), title: title ? title.slice(0, 255) : null, email: email ? email.slice(0, 255) : null }
  }).filter((contact) => contact.name || contact.email)
}

const plain = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const listOf = (value) => (text(value, 50_000) || '').split(/\s*;\s*/).map((part) => part.trim()).filter(Boolean)

/** Does this email or profile link clearly belong to this person? ("ana.gil@x.com" -> "Ana Gil") */
function belongsTo(name, handle) {
  const words = plain(name).split(/[^a-z]+/).filter((word) => word.length >= 3)
  const local = plain(handle).replace(/^.*linkedin\.com\/in\//, '').split(/[@/?]/)[0]
  if (!words.length || !local) return false
  const [first, last] = [words[0], words[words.length - 1]]
  return words.length > 1
    ? (local.includes(first) && local.includes(last)) || local === `${first[0]}${last}` || local === `${first}${last[0]}` || local.includes(`${first[0]}.${last}`)
    : local.includes(first)
}

/**
 * Contacts from separate Names / Titles / Emails / LinkedIn / Phones columns. The lists skip
 * missing values instead of leaving gaps, so they are only paired in order when they have the same
 * length; otherwise each email or profile goes to the one person it clearly belongs to, and an
 * email that belongs to nobody is kept without a name. Never a guess that puts one person's email
 * on another person.
 */
export function parseParallelContacts({ names, titles, emails, linkedins, phones }) {
  const people = listOf(names).map((name) => ({ name: name.slice(0, 255), title: null, email: null }))
  const attach = (values, field, max, matchByName) => {
    const list = listOf(values)
    if (!list.length) return []
    if (list.length === people.length) {
      list.forEach((value, index) => { people[index][field] = value.slice(0, max) })
      return []
    }
    if (!matchByName) return []
    const left = []
    for (const value of list) {
      const owners = people.filter((person) => !person[field] && belongsTo(person.name, value))
      if (owners.length === 1) owners[0][field] = value.slice(0, max)
      else left.push(value)
    }
    return left
  }
  attach(titles, 'title', 255, false)
  const looseEmails = attach(emails, 'email', 255, true)
  attach(linkedins, 'linkedin', 500, true)
  attach(phones, 'phone', 60, false)
  return [...people, ...looseEmails.map((email) => ({ name: null, title: null, email: email.slice(0, 255) }))]
}

/** "Yes" / "No" / "Unknown" in an "Actively Investing" column -> words the screen shows. */
export function activityText(value) {
  const source = text(value, 255)
  if (!source) return null
  if (/^(yes|y|true|si|sí)$/i.test(source)) return 'Actively investing'
  if (/^(no|n|false)$/i.test(source)) return 'Not actively investing'
  if (/^(unknown|unconfirmed|\?)$/i.test(source)) return 'Activity unconfirmed'
  return source
}

const STRICT_EMAIL = /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]*[A-Za-z0-9_%+-])?@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/
const GUESSED_LOCAL = new Set(['the', 'dr', 'mr', 'mrs', 'ms', 'prof', 'sir', 'a', 'an'])
const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu', 'or', 'ne'])

/** "https://www.capitaland.com/sg" -> "capitaland.com"; "x.co.uk" -> "x.co.uk". */
export function baseDomain(value) {
  const source = text(value, 500)
  if (!source) return null
  let host = source.toLowerCase()
  if (host.includes('@')) host = host.slice(host.lastIndexOf('@') + 1)
  host = host.replace(/^[a-z]+:\/\//, '').split(/[/?#:]/)[0].replace(/^www\./, '')
  const labels = host.split('.').filter(Boolean)
  if (labels.length < 2) return null
  const keep = labels.length > 2 && SECOND_LEVEL.has(labels[labels.length - 2]) ? 3 : 2
  return labels.slice(-keep).join('.')
}

/** Problems with one contact's email address, as codes the screen explains. */
export function emailIssues(email, websiteDomain) {
  if (!email) return ['NO_EMAIL']
  if (!STRICT_EMAIL.test(email) || email.includes('..')) return ['BAD_EMAIL']
  const issues = []
  const local = email.slice(0, email.indexOf('@')).toLowerCase()
  if (GUESSED_LOCAL.has(local.replace(/\.$/, ''))) issues.push('GUESSED_EMAIL')
  const domain = baseDomain(email)
  if (websiteDomain && domain && domain !== websiteDomain) issues.push('OTHER_DOMAIN')
  return issues
}

function columnIndex(headerCells) {
  const names = headerCells.map(normalizeHeader)
  const index = {}
  for (const [field, aliases] of Object.entries(COLUMNS)) {
    const position = aliases.map((alias) => names.indexOf(alias)).find((value) => value >= 0)
    if (position !== undefined) index[field] = position
  }
  return index
}

function joinText(...values) {
  const parts = values.map((value) => text(value)).filter(Boolean)
  return parts.length ? parts.join(', ').slice(0, MAX_TEXT) : null
}

/** One spreadsheet row -> a prospect with its (still unencrypted) contacts and data issues. */
function toProspect(cells, index) {
  const get = (field) => (index[field] === undefined ? null : cells[index[field]])
  const firmName = text(get('firm_name'), 255)
  if (!firmName) return null
  const website = text(get('website'), 500)
  const domain = baseDomain(website)
  const { score, quick } = parseScore(get('match_score'))
  const ticketText = text(get('ticket'), 255)
  const ticket = parseTicket(ticketText)

  let contacts = parseContacts(get('all_contacts'))
  if (!contacts.length && index.contact_names !== undefined) {
    contacts = parseParallelContacts({
      names: get('contact_names'), titles: get('contact_titles'), emails: get('contact_emails'),
      linkedins: get('contact_linkedins'), phones: get('contact_phones'),
    })
  }
  const primary = {
    name: text(get('primary_contact'), 255),
    title: text(get('primary_title'), 255),
    email: text(get('primary_email'), 255),
    linkedin: text(get('primary_linkedin'), 500),
  }
  if (primary.name || primary.email) {
    const same = contacts.find((contact) => (primary.email && contact.email === primary.email) || (primary.name && contact.name === primary.name))
    if (same) Object.assign(same, { ...same, linkedin: primary.linkedin, primary: true, email: same.email || primary.email, title: same.title || primary.title })
    else contacts.unshift({ ...primary, primary: true })
    contacts.sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary)))
  }
  for (const contact of contacts) contact.issues = emailIssues(contact.email, domain)

  const issues = new Set()
  if (!contacts.length) issues.add('NO_CONTACT')
  // A person without an email is normal when others at the fund have one: flag it only when nobody has.
  for (const contact of contacts) contact.issues.filter((code) => code !== 'NO_EMAIL').forEach((code) => issues.add(code))
  if (contacts.length && !contacts.some((contact) => contact.email)) issues.add('NO_EMAIL')
  if (!ticket) issues.add('NO_TICKET')

  return {
    firm_name: firmName,
    match_score: score,
    quick_score: quick,
    verdict: text(get('verdict'), 60),
    fund_type: text(get('fund_type'), 120),
    activity: activityText(get('activity')),
    location: text(get('location'), 255),
    website,
    linkedin: text(get('linkedin'), 500),
    stages: text(get('stages')),
    sectors: joinText(get('sectors'), get('focus')),
    ticket_text: ticketText,
    ticket_min_eur: ticket?.min ?? null,
    ticket_max_eur: ticket?.max ?? null,
    target_locations: text(get('target_locations')),
    description: text(get('description')),
    thesis: text(get('thesis')),
    why_match: text(get('why_match')),
    evidence: text(get('evidence')),
    portfolio: text(get('related_portfolio')) || text(get('portfolio')),
    contacts,
    draft_outreach: text(get('draft_outreach'), 20_000),
    data_issues: [...issues],
  }
}

/**
 * Reads rows ({ rowNumber, cells }) from an investor-matching export. The header row is found
 * by its "Firm Name" column, so title lines above it are skipped.
 */
export async function readProspectRows(rows) {
  let index = null
  let headerRow = null
  const prospects = new Map()
  const skipped = []
  let duplicates = 0
  let source = 'IMPORT'
  for await (const row of rows) {
    if (!index) {
      if (row.cells.some((cell) => /gatsbie/i.test(String(cell ?? '')))) source = 'GATSBIE'
      const found = columnIndex(row.cells)
      if (found.firm_name !== undefined && Object.keys(found).length >= 3) {
        index = found
        headerRow = row.rowNumber
      } else if (row.rowNumber > 25) {
        break
      }
      continue
    }
    if (!row.cells.some((cell) => text(cell))) continue
    const prospect = toProspect(row.cells, index)
    if (!prospect) {
      skipped.push({ row: row.rowNumber, reason: 'NO_FIRM_NAME' })
      continue
    }
    const key = prospect.firm_name.toLowerCase()
    const earlier = prospects.get(key)
    if (earlier) {
      duplicates += 1
      if ((prospect.match_score ?? -1) <= (earlier.match_score ?? -1)) continue
    }
    prospects.set(key, { ...prospect, row: row.rowNumber })
    if (prospects.size > 5000) break
  }
  return { source, headerRow, prospects: [...prospects.values()], skipped, duplicates }
}

const lowerText = (...values) => values.filter(Boolean).join(' \n ').toLowerCase()
const splitWords = (value) => String(value || '').split(',').map((word) => word.trim().toLowerCase()).filter((word) => word.length > 1)

/** Room keywords, or the defaults for its sector. */
export function roomKeywords(room) {
  const own = splitWords(room.keywords)
  return own.length ? own : SECTOR_KEYWORDS[room.sector] || []
}

/** Platform sectors that a prospect's text mentions, for its investor record. */
export function sectorsFor(prospect) {
  const haystack = lowerText(prospect.sectors, prospect.thesis, prospect.description)
  return Object.entries(SECTOR_KEYWORDS)
    .filter(([, words]) => words.some((word) => haystack.includes(word)))
    .map(([code]) => code)
}

/**
 * How well a prospect fits a deal room, 0-100, with the reasons:
 * matching-service score (40) + sector words (30) + ticket size (20) + region (10).
 */
export function rankProspect(prospect, room) {
  const reasons = []
  let total = Math.round((prospect.match_score || 0) * 0.4)

  const haystack = lowerText(prospect.sectors, prospect.thesis, prospect.description, prospect.why_match)
  const hits = roomKeywords(room).filter((word) => haystack.includes(word))
  total += Math.min(30, hits.length * 10)
  if (hits.length) reasons.push({ code: 'SECTOR', words: hits.slice(0, 4) })

  const amount = Number(room.target_amount_eur) || null
  const min = Number(prospect.ticket_min_eur) || null
  const max = Number(prospect.ticket_max_eur) || null
  if (!amount) total += 10
  else if (!min && !max) {
    total += 5
    reasons.push({ code: 'TICKET_UNKNOWN' })
  } else if (amount >= (min || 0) && amount <= (max || min)) {
    total += 20
    reasons.push({ code: 'TICKET_FITS' })
  } else if (amount >= (min || 0) / 2 && amount <= (max || min) * 2) {
    total += 10
    reasons.push({ code: 'TICKET_NEAR' })
  } else {
    reasons.push({ code: 'TICKET_OFF' })
  }

  const places = lowerText(prospect.target_locations, prospect.location)
  const wanted = splitWords(room.location)
  const placeHits = wanted.filter((word) => places.includes(word))
  if (placeHits.length) {
    total += 10
    reasons.push({ code: 'REGION', words: placeHits.slice(0, 3) })
  } else if (/global|worldwide|international/.test(places)) {
    total += 7
    reasons.push({ code: 'GLOBAL' })
  }
  return { fit: Math.min(100, total), reasons }
}
