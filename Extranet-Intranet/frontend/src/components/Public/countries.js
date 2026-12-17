// Countries offered on the registration form (ISO 3166-1 alpha-3) and the corridor each belongs to
// (Schema Document §2.2). Names are shown in the visitor's language by Intl.DisplayNames.
const EU = ['ESP', 'PRT', 'FRA', 'ITA', 'DEU', 'NLD', 'BEL', 'LUX', 'IRL', 'AUT', 'POL', 'CZE', 'SVK', 'HUN', 'ROU', 'BGR', 'GRC', 'CYP', 'MLT', 'HRV', 'SVN', 'DNK', 'SWE', 'FIN', 'EST', 'LVA', 'LTU']
const OTHER_EUROPE = ['GBR', 'CHE', 'NOR']
const GULF = ['ARE', 'SAU', 'QAT', 'KWT', 'BHR', 'OMN']
const AFRICA = ['ZAF', 'NGA', 'KEN', 'EGY', 'GHA', 'ETH', 'TZA', 'SEN', 'CIV', 'TUN', 'DZA', 'RWA', 'UGA', 'AGO', 'MUS']
const LATAM = ['MEX', 'COL', 'ARG', 'BRA', 'CHL', 'PER', 'ECU', 'URY', 'PAN', 'CRI', 'DOM', 'VEN', 'BOL', 'PRY', 'GTM']

export const COUNTRY_CORRIDOR = {
  ...Object.fromEntries([...EU, ...OTHER_EUROPE].map((code) => [code, 'SPAIN_EU'])),
  IND: 'INDIA',
  ...Object.fromEntries(GULF.map((code) => [code, 'UAE_DUBAI'])),
  ...Object.fromEntries(LATAM.map((code) => [code, 'LATAM'])),
  USA: 'USA_CAN',
  CAN: 'USA_CAN',
  MAR: 'MOROCCO',
  ...Object.fromEntries(AFRICA.map((code) => [code, 'AFRICA'])),
}

// ISO alpha-3 → alpha-2, only to look up the country's name in the browser's language.
const ALPHA2 = {
  ESP: 'ES', PRT: 'PT', FRA: 'FR', ITA: 'IT', DEU: 'DE', NLD: 'NL', BEL: 'BE', LUX: 'LU', IRL: 'IE', AUT: 'AT', POL: 'PL', CZE: 'CZ', SVK: 'SK',
  HUN: 'HU', ROU: 'RO', BGR: 'BG', GRC: 'GR', CYP: 'CY', MLT: 'MT', HRV: 'HR', SVN: 'SI', DNK: 'DK', SWE: 'SE', FIN: 'FI', EST: 'EE', LVA: 'LV',
  LTU: 'LT', GBR: 'GB', CHE: 'CH', NOR: 'NO', IND: 'IN', ARE: 'AE', SAU: 'SA', QAT: 'QA', KWT: 'KW', BHR: 'BH', OMN: 'OM', MEX: 'MX', COL: 'CO',
  ARG: 'AR', BRA: 'BR', CHL: 'CL', PER: 'PE', ECU: 'EC', URY: 'UY', PAN: 'PA', CRI: 'CR', DOM: 'DO', VEN: 'VE', BOL: 'BO', PRY: 'PY', GTM: 'GT',
  USA: 'US', CAN: 'CA', MAR: 'MA', ZAF: 'ZA', NGA: 'NG', KEN: 'KE', EGY: 'EG', GHA: 'GH', ETH: 'ET', TZA: 'TZ', SEN: 'SN',
  CIV: 'CI', TUN: 'TN', DZA: 'DZ', RWA: 'RW', UGA: 'UG', AGO: 'AO', MUS: 'MU',
}

/** [{ code, name }] sorted by name in `language`, with Spain and India first. */
export function countryOptions(language = 'en') {
  let names
  try { names = new Intl.DisplayNames([language], { type: 'region' }) } catch { names = null }
  const named = Object.keys(COUNTRY_CORRIDOR).map((code) => ({ code, name: names?.of(ALPHA2[code]) || code }))
  const first = ['ESP', 'IND']
  return [
    ...first.map((code) => named.find((item) => item.code === code)),
    ...named.filter((item) => !first.includes(item.code)).sort((a, b) => a.name.localeCompare(b.name, language)),
  ]
}

// Time zone → country, for the zones most applicants come from. Read from the browser clock: no location
// permission, no IP lookup, nothing sent anywhere.
const ZONE_COUNTRY = {
  'Europe/Madrid': 'ESP', 'Atlantic/Canary': 'ESP', 'Africa/Ceuta': 'ESP', 'Europe/Lisbon': 'PRT', 'Europe/Paris': 'FRA',
  'Europe/Rome': 'ITA', 'Europe/Berlin': 'DEU', 'Europe/Amsterdam': 'NLD', 'Europe/Brussels': 'BEL', 'Europe/London': 'GBR',
  'Asia/Kolkata': 'IND', 'Asia/Calcutta': 'IND', 'Asia/Dubai': 'ARE', 'Asia/Riyadh': 'SAU', 'Asia/Qatar': 'QAT',
  'Asia/Kuwait': 'KWT', 'Asia/Bahrain': 'BHR', 'Asia/Muscat': 'OMN', 'Africa/Casablanca': 'MAR',
  'Africa/Johannesburg': 'ZAF', 'Africa/Lagos': 'NGA', 'Africa/Nairobi': 'KEN', 'Africa/Cairo': 'EGY',
  'America/Mexico_City': 'MEX', 'America/Bogota': 'COL', 'America/Argentina/Buenos_Aires': 'ARG', 'America/Sao_Paulo': 'BRA',
  'America/Santiago': 'CHL', 'America/Lima': 'PER', 'America/New_York': 'USA', 'America/Chicago': 'USA',
  'America/Denver': 'USA', 'America/Los_Angeles': 'USA', 'America/Toronto': 'CAN', 'America/Vancouver': 'CAN',
}

/**
 * A starting country for the registration form, guessed from the browser's time zone, then its language
 * region (e.g. "es-MX"). Only a default: the applicant can change it. Falls back to Spain.
 */
export function guessCountry() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (ZONE_COUNTRY[zone]) return ZONE_COUNTRY[zone]
  } catch { /* old browser: try the language */ }
  const fromAlpha2 = Object.fromEntries(Object.entries(ALPHA2).map(([three, two]) => [two, three]))
  for (const tag of navigator.languages || [navigator.language]) {
    const region = String(tag || '').split('-')[1]?.toUpperCase()
    if (region && fromAlpha2[region]) return fromAlpha2[region]
  }
  return 'ESP'
}
