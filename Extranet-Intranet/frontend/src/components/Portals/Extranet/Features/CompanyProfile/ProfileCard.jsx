import { dateLocale, useT } from '../../../../../i18n'
import { SECTOR_LABELS } from '../../../Shared/sectors'
import './CompanyProfile.css'

const TYPE_LABELS = {
  CLIENT: 'Client company', STRATEGIC_PARTNER: 'Strategic partner', VENDOR: 'Vendor / supplier',
  INVESTOR: 'Investor / fund', DELEGATION_NODE: 'International delegation', PARENT: 'Grupo Global', BUSINESS_UNIT: 'Business unit',
}
const ROLE_LABELS = { DIRECTOR: 'Director', REPRESENTATIVE: 'Legal representative' }

/** The one-page company profile, as it appears on screen (the PDF has the same content). */
function ProfileCard({ profile }) {
  const t = useT()
  const day = (value) => (value ? new Date(value).toLocaleDateString(dateLocale(), { dateStyle: 'long' }) : '')
  const about = profile.settings?.summary || profile.goals
  const facts = [
    profile.company_size && `${t('Employees')}: ${t(profile.company_size)}`,
    profile.annual_revenue && `${t('Annual revenue')}: ${t(profile.annual_revenue)}`,
    profile.full && profile.tax_id && `${t('Tax ID')}: ${profile.tax_id}`,
  ].filter(Boolean)
  const rows = [
    [t('About'), about],
    [t('Sectors'), profile.sectors?.map((code) => t(SECTOR_LABELS[code] || code)).join(' · ')],
    [t('Interested in'), profile.interests?.map((item) => t(item)).join(' · ')],
    [t('Operates in'), profile.countries],
    [t('Key facts'), facts.join(' · ')],
    [t('Directors and representatives'), profile.people?.map((person) => `${person.name} (${t(ROLE_LABELS[person.role] || person.role)})`).join(' · ')],
    [t('Contact'), profile.contact && [profile.contact.name, profile.contact.email, profile.contact.phone].filter(Boolean).join(' · ')],
  ].filter(([, value]) => value)

  return (
    <article className="cp-card">
      <header className="cp-band">
        <span className="cp-eyebrow">GRUPO GLOBAL · {t('COMPANY PROFILE')}</span>
        <h2>{profile.legal_name}</h2>
        <p>{[t(TYPE_LABELS[profile.org_type] || profile.org_type), profile.country].filter(Boolean).join(' · ')}</p>
        <span className={`cp-badge ${profile.verified ? 'ok' : 'wait'}`}>{profile.verified ? t('Verified by Grupo Global') : t('Verification in progress')}</span>
        <small>
          {profile.verified_at ? `${t('Verified on')} ${day(profile.verified_at)} · ` : ''}
          {t('Member since')} {day(profile.member_since)}
        </small>
      </header>
      <dl className="cp-rows">
        {rows.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}
        {!rows.length && <p className="cp-empty">{t('This company has not added details yet.')}</p>}
      </dl>
    </article>
  )
}

export default ProfileCard
