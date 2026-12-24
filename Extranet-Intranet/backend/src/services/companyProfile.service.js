import path from 'node:path'
import { fileURLToPath } from 'node:url'
import PDFDocument from 'pdfkit'
import { query } from '../config/database.js'
import { SECTOR_NAMES } from '../config/sectors.js'

/**
 * One-page company profile (client meeting, 11 Dec 2026). Built automatically from what the company
 * entered when it registered (company, membership survey, directors, contact), so every member has a
 * standard profile without preparing documents by hand.
 *
 * Who sees what:
 * - the company itself and Grupo Global staff see everything;
 * - other verified members see it only when the company chose to share it, and only the parts it
 *   switched on (contact, directors and revenue are hidden unless the company turns them on).
 */

export const PROFILE_DEFAULTS = { summary: '', shared: false, show_contact: false, show_people: false, show_size: true, show_revenue: false }
export const SUMMARY_MAX = 600

export function profileSettings(stored) {
  const value = stored && typeof stored === 'object' ? stored : {}
  return {
    summary: typeof value.summary === 'string' ? value.summary.slice(0, SUMMARY_MAX) : '',
    shared: value.shared === true,
    show_contact: value.show_contact === true,
    show_people: value.show_people === true,
    show_size: value.show_size !== false,
    show_revenue: value.show_revenue === true,
  }
}

/** Everything the profile can show, or null when the organisation does not exist. */
export async function loadCompanyProfile(orgId) {
  const { rows } = await query(
    `SELECT o.org_id, o.legal_name, o.org_type, o.country, o.region_corridor, o.verification_status, o.sectors,
            o.tax_id, o.profile_settings, o.created_at,
            a.contact_name, a.contact_email, a.contact_phone, a.survey, a.membership_track, a.decided_at
     FROM organizations o
     LEFT JOIN LATERAL (
       SELECT contact_name, contact_email, contact_phone, survey, membership_track, decided_at
       FROM kyc_applications WHERE org_id = o.org_id ORDER BY created_at DESC LIMIT 1
     ) a ON true
     WHERE o.org_id = $1`,
    [orgId],
  )
  const org = rows[0]
  if (!org) return null
  const people = await query(
    `SELECT full_name, person_role FROM org_people
     WHERE org_id = $1 AND erased_at IS NULL AND person_role IN ('DIRECTOR', 'REPRESENTATIVE')
     ORDER BY person_role, created_at LIMIT 6`,
    [orgId],
  )
  const survey = org.survey || {}
  return {
    org_id: org.org_id,
    legal_name: org.legal_name,
    org_type: org.org_type,
    country: org.country,
    region: org.region_corridor,
    verified: org.verification_status === 'VERIFIED',
    verified_at: org.verification_status === 'VERIFIED' ? org.decided_at : null,
    member_since: org.created_at,
    tax_id: org.tax_id,
    sectors: org.sectors || [],
    interests: Array.isArray(survey.interests) ? survey.interests : [],
    countries: typeof survey.countries === 'string' ? survey.countries : '',
    company_size: survey.company_size || null,
    annual_revenue: survey.annual_revenue || null,
    goals: typeof survey.goals === 'string' ? survey.goals : '',
    contact: { name: org.contact_name, email: org.contact_email, phone: org.contact_phone },
    people: people.rows.map((person) => ({ name: person.full_name, role: person.person_role })),
    settings: profileSettings(org.profile_settings),
  }
}

/** The profile as this viewer may see it. `full` is for the company itself and Grupo Global staff. */
export function visibleProfile(profile, full) {
  if (full) return { ...profile, full: true }
  const { settings } = profile
  return {
    org_id: profile.org_id,
    legal_name: profile.legal_name,
    org_type: profile.org_type,
    country: profile.country,
    region: profile.region,
    verified: profile.verified,
    verified_at: profile.verified_at,
    member_since: profile.member_since,
    sectors: profile.sectors,
    interests: profile.interests,
    countries: profile.countries,
    company_size: settings.show_size ? profile.company_size : null,
    annual_revenue: settings.show_revenue ? profile.annual_revenue : null,
    contact: settings.show_contact ? profile.contact : null,
    people: settings.show_people ? profile.people : [],
    settings: { summary: settings.summary },
    full: false,
  }
}

// ---------------------------------------------------------------------------
// PDF (one A4 page)
// ---------------------------------------------------------------------------

const LABELS = {
  en: {
    facts: 'Key facts', title: 'COMPANY PROFILE', verified: 'Verified by Grupo Global', pending: 'Verification in progress', since: 'Member since', verifiedOn: 'Verified on',
    about: 'About', sectors: 'Sectors', interests: 'Interested in', countries: 'Operates in', size: 'Employees', revenue: 'Annual revenue',
    people: 'Directors and representatives', contact: 'Contact', taxId: 'Tax ID', country: 'Country', type: 'Type',
    DIRECTOR: 'Director', REPRESENTATIVE: 'Legal representative', none: 'Not provided',
    footer: 'Generated by the Grupo Global platform on {date}. Confidential: share only with people the company approves.',
    CLIENT: 'Client company', STRATEGIC_PARTNER: 'Strategic partner', VENDOR: 'Vendor / supplier', INVESTOR: 'Investor / fund', DELEGATION_NODE: 'International delegation', PARENT: 'Grupo Global', BUSINESS_UNIT: 'Business unit',
  },
  es: {
    facts: 'Datos clave', title: 'PERFIL DE EMPRESA',
    answers: { 'Business matchmaking': 'Contactos de negocio', 'Investment opportunities': 'Oportunidades de inversión', 'Projects and tenders': 'Proyectos y licitaciones', 'International expansion': 'Expansión internacional', 'Training and events': 'Formación y eventos', 'Under €1M': 'Menos de 1 M€', '€1M-€10M': '1-10 M€', '€10M-€50M': '10-50 M€', 'Over €50M': 'Más de 50 M€', 'Prefer not to say': 'Prefiere no decirlo' },
    sectorNames: { FINTECH: 'Fintech', REAL_ESTATE: 'Inmobiliario', HEALTHCARE: 'Salud, biología y ecología', CYBERSECURITY: 'Ciberseguridad', CROSS_BORDER_TRADE: 'Comercio internacional', AEROSPACE_DEFENCE: 'Aeroespacial y defensa', CLIMATE_ENERGY: 'Clima y energía', LATAM_IBERIA: 'LATAM Iberia', FAMILY_OFFICES: 'Family offices' }, verified: 'Verificada por Grupo Global', pending: 'Verificación en curso', since: 'Miembro desde', verifiedOn: 'Verificada el',
    about: 'Quiénes somos', sectors: 'Sectores', interests: 'Le interesa', countries: 'Opera en', size: 'Empleados', revenue: 'Facturación anual',
    people: 'Administradores y representantes', contact: 'Contacto', taxId: 'NIF/CIF', country: 'País', type: 'Tipo',
    DIRECTOR: 'Administrador/a', REPRESENTATIVE: 'Representante legal', none: 'No indicado',
    footer: 'Generado por la plataforma Grupo Global el {date}. Confidencial: compártelo solo con quien la empresa autorice.',
    CLIENT: 'Empresa cliente', STRATEGIC_PARTNER: 'Socio estratégico', VENDOR: 'Proveedor', INVESTOR: 'Inversor / fondo', DELEGATION_NODE: 'Delegación internacional', PARENT: 'Grupo Global', BUSINESS_UNIT: 'Unidad de negocio',
  },
  fr: {
    facts: 'Chiffres clés', title: 'PROFIL D’ENTREPRISE',
    answers: { 'Business matchmaking': 'Mise en relation d’affaires', 'Investment opportunities': 'Opportunités d’investissement', 'Projects and tenders': 'Projets et appels d’offres', 'International expansion': 'Expansion internationale', 'Training and events': 'Formations et événements', 'Under €1M': 'Moins de 1 M€', '€1M-€10M': '1-10 M€', '€10M-€50M': '10-50 M€', 'Over €50M': 'Plus de 50 M€', 'Prefer not to say': 'Préfère ne pas le dire' },
    sectorNames: { FINTECH: 'Fintech', REAL_ESTATE: 'Immobilier', HEALTHCARE: 'Santé, biologie et écologie', CYBERSECURITY: 'Cybersécurité', CROSS_BORDER_TRADE: 'Commerce international', AEROSPACE_DEFENCE: 'Aérospatiale et défense', CLIMATE_ENERGY: 'Climat et énergie', LATAM_IBERIA: 'LATAM Ibérie', FAMILY_OFFICES: 'Family offices' }, verified: 'Vérifiée par Grupo Global', pending: 'Vérification en cours', since: 'Membre depuis', verifiedOn: 'Vérifiée le',
    about: 'À propos', sectors: 'Secteurs', interests: 'Intéressée par', countries: 'Présente en', size: 'Employés', revenue: 'Chiffre d’affaires annuel',
    people: 'Dirigeants et représentants', contact: 'Contact', taxId: 'N° fiscal', country: 'Pays', type: 'Type',
    DIRECTOR: 'Dirigeant', REPRESENTATIVE: 'Représentant légal', none: 'Non renseigné',
    footer: 'Généré par la plateforme Grupo Global le {date}. Confidentiel : à partager uniquement avec les personnes autorisées par l’entreprise.',
    CLIENT: 'Entreprise cliente', STRATEGIC_PARTNER: 'Partenaire stratégique', VENDOR: 'Fournisseur', INVESTOR: 'Investisseur / fonds', DELEGATION_NODE: 'Délégation internationale', PARENT: 'Grupo Global', BUSINESS_UNIT: 'Unité commerciale',
  },
  ru: {
    facts: 'Ключевые данные', title: 'ПРОФИЛЬ КОМПАНИИ',
    answers: { 'Business matchmaking': 'Деловые контакты', 'Investment opportunities': 'Инвестиционные возможности', 'Projects and tenders': 'Проекты и тендеры', 'International expansion': 'Международное расширение', 'Training and events': 'Обучение и мероприятия', 'Under €1M': 'До 1 млн €', '€1M-€10M': '1-10 млн €', '€10M-€50M': '10-50 млн €', 'Over €50M': 'Более 50 млн €', 'Prefer not to say': 'Не указано' },
    sectorNames: { FINTECH: 'Финтех', REAL_ESTATE: 'Недвижимость', HEALTHCARE: 'Здравоохранение, биология и экология', CYBERSECURITY: 'Кибербезопасность', CROSS_BORDER_TRADE: 'Международная торговля', AEROSPACE_DEFENCE: 'Аэрокосмос и оборона', CLIMATE_ENERGY: 'Климат и энергетика', LATAM_IBERIA: 'Латинская Америка и Иберия', FAMILY_OFFICES: 'Семейные офисы' }, verified: 'Проверено Grupo Global', pending: 'Идёт проверка', since: 'Участник с', verifiedOn: 'Проверено',
    about: 'О компании', sectors: 'Отрасли', interests: 'Интересы', countries: 'Работает в', size: 'Сотрудники', revenue: 'Годовая выручка',
    people: 'Директора и представители', contact: 'Контакт', taxId: 'ИНН', country: 'Страна', type: 'Тип',
    DIRECTOR: 'Директор', REPRESENTATIVE: 'Законный представитель', none: 'Не указано',
    footer: 'Создано платформой Grupo Global {date}. Конфиденциально: передавайте только лицам, одобренным компанией.',
    CLIENT: 'Компания-клиент', STRATEGIC_PARTNER: 'Стратегический партнёр', VENDOR: 'Поставщик', INVESTOR: 'Инвестор / фонд', DELEGATION_NODE: 'Международное представительство', PARENT: 'Grupo Global', BUSINESS_UNIT: 'Бизнес-подразделение',
  },
}
const LOCALES = { en: 'en-GB', es: 'es-ES', fr: 'fr-FR', ru: 'ru-RU' }
const FONT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../assets/fonts')
const INK = '#0f172a'
const MUTED = '#64748b'
const LINE = '#e2e8f0'
const ACCENT = '#312e81'
const GREEN = '#15803d'

/** The PDF language: Spanish, English, French or Russian (Arabic and Hindi readers get English). */
export function profileLanguage(value) {
  const code = String(value || '').slice(0, 2).toLowerCase()
  return LABELS[code] ? code : 'en'
}

/** Renders the one-page profile and resolves to a PDF buffer. */
export function renderProfilePdf(profile, lang = 'en') {
  const L = LABELS[profileLanguage(lang)]
  const locale = LOCALES[profileLanguage(lang)]
  const day = (value) => (value ? new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(new Date(value)) : '')
  const doc = new PDFDocument({ size: 'A4', margin: 0, info: { Title: `${profile.legal_name} — ${L.title}`, Author: 'Grupo Global' } })
  doc.registerFont('r', path.join(FONT_DIR, 'NotoSans-Regular.ttf'))
  doc.registerFont('b', path.join(FONT_DIR, 'NotoSans-Bold.ttf'))
  const chunks = []
  doc.on('data', (chunk) => chunks.push(chunk))
  const done = new Promise((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject) })

  const LEFT = 48
  const WIDTH = 499
  // Header band
  doc.rect(0, 0, 595.28, 164).fill(ACCENT)
  doc.fillColor('#c7d2fe').font('b').fontSize(9).text(`GRUPO GLOBAL · ${L.title}`, LEFT, 36, { characterSpacing: 1 })
  doc.fillColor('#ffffff').font('b').fontSize(22).text(profile.legal_name, LEFT, 54, { width: WIDTH, height: 60, ellipsis: true })
  const subtitle = [L[profile.org_type] || profile.org_type, profile.country].filter(Boolean).join(' · ')
  doc.fillColor('#e0e7ff').font('r').fontSize(11).text(subtitle, LEFT, doc.y + 2, { width: WIDTH })
  const badge = profile.verified ? L.verified : L.pending
  doc.font('b').fontSize(9)
  const badgeWidth = doc.widthOfString(badge) + 20
  doc.roundedRect(LEFT, 112, badgeWidth, 20, 10).fill(profile.verified ? '#dcfce7' : '#fef3c7')
  doc.fillColor(profile.verified ? GREEN : '#92400e').text(badge, LEFT + 10, 117)
  const dates = [profile.verified_at && `${L.verifiedOn} ${day(profile.verified_at)}`, `${L.since} ${day(profile.member_since)}`].filter(Boolean).join('   ·   ')
  doc.fillColor('#e0e7ff').font('r').fontSize(9).text(dates, LEFT, 140, { width: WIDTH })

  let y = 190
  const answer = (value) => L.answers?.[value] || value
  const section = (label, body) => {
    if (!body || (Array.isArray(body) && !body.length)) return
    if (y > 730) return
    doc.fillColor(MUTED).font('b').fontSize(8.5).text(label.toUpperCase(), LEFT, y, { characterSpacing: 0.6 })
    y = doc.y + 4
    doc.fillColor(INK).font('r').fontSize(10.5)
    const text = Array.isArray(body) ? body.join('  ·  ') : String(body)
    doc.text(text, LEFT, y, { width: WIDTH, height: 760 - y, ellipsis: true, lineGap: 2 })
    y = doc.y + 10
    doc.moveTo(LEFT, y).lineTo(LEFT + WIDTH, y).lineWidth(0.6).strokeColor(LINE).stroke()
    y += 12
  }

  section(L.about, profile.settings?.summary || profile.goals)
  section(L.sectors, profile.sectors.map((code) => L.sectorNames?.[code] || SECTOR_NAMES[code] || code))
  section(L.interests, profile.interests.map(answer))
  section(L.countries, profile.countries)
  const facts = [
    profile.company_size && `${L.size}: ${profile.company_size}`,
    profile.annual_revenue && `${L.revenue}: ${answer(profile.annual_revenue)}`,
    profile.full && profile.tax_id && `${L.taxId}: ${profile.tax_id}`,
  ].filter(Boolean)
  section(L.facts, facts)
  section(L.people, profile.people.map((person) => `${person.name} (${L[person.role] || person.role})`))
  if (profile.contact) {
    section(L.contact, [profile.contact.name, profile.contact.email, profile.contact.phone].filter(Boolean))
  }

  doc.fillColor(MUTED).font('r').fontSize(8)
    .text(L.footer.replace('{date}', day(new Date())), LEFT, 800, { width: WIDTH, align: 'center' })
  doc.end()
  return done
}

export async function saveProfileSettings(orgId, settings) {
  await query('UPDATE organizations SET profile_settings = $2 WHERE org_id = $1', [orgId, JSON.stringify(profileSettings(settings))])
}
