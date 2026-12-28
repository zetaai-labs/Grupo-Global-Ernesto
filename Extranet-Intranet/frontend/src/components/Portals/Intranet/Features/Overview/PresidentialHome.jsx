import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../../../../api/client'
import { useT, dateLocale } from '../../../../../i18n'
import StatTiles from './StatTiles'
import { roleLabel } from '../../../../../utils/roles'
import './PresidentialHome.css'

const QUICK_ACTIONS = [
  { label: 'Add a user', path: '/intranet/user-management', icon: '♙' },
  { label: 'Upload a document', path: '/intranet/cloud-folders', icon: '▤' },
  { label: 'Post an announcement', path: '/intranet/system-web-page', icon: '▣' },
]

const FLAG_LABELS = { VPN: 'VPN', PROXY: 'Proxy', TOR: 'Tor', HOSTING: 'Data centre', NEW_COUNTRY: 'New country' }

/** "ES" → "Spain" in the reader's language (the code itself if the browser cannot name it). */
function countryName(code) {
  if (!code) return ''
  try {
    return new Intl.DisplayNames([dateLocale()], { type: 'region' }).of(code) || code
  } catch {
    return code
  }
}

const shortTime = (value) => new Date(value).toLocaleString(dateLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// The four numbers on the home page; the rest stay on their own screens.
const MAIN_CARDS = ['Member companies', 'Membership revenue this year', 'Active projects', 'Investors in vault']

/**
 * The Super Admin's home page, kept simple: four numbers, the top three things to do,
 * quick actions and the last five things that happened.
 */
function PresidentialHome({ name }) {
  const t = useT()
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const load = () => {
    setFailed(false)
    api.get('/dashboard/console')
      .then((response) => setData(response.data?.data || null))
      .catch((error) => { if (error.response?.data?.code !== 'MFA_SETUP_REQUIRED') setFailed(true) })
  }
  useEffect(load, [])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning, {name}' : hour < 19 ? 'Good afternoon, {name}' : 'Good evening, {name}'
  const today = new Date().toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' })
  const attention = data?.attention || []
  const shown = showAll ? attention : attention.slice(0, 3)
  const cards = MAIN_CARDS.map((label) => data?.cards?.find((card) => card.label === label)).filter(Boolean)

  return (
    <section className="feature-page presidential">
      <div className="feature-heading">
        <div>
          <h1>{t(greeting, { name: (name || '').split(' ')[0] })}</h1>
          <p className="ph-date">{today}</p>
        </div>
      </div>

      {failed && (
        <div className="cloud-notice ph-retry">
          {t('The server is waking up. This can take up to a minute.')}
          <button type="button" className="secondary-action" onClick={load}>{t('Try again')}</button>
        </div>
      )}

      {!data && !failed && <p className="ph-muted">{t('Loading…')}</p>}
      {data && <StatTiles cards={cards} />}

      <div className="ph-layout">
        <div className="feature-panel ph-attention">
          <div className="panel-heading">
            <div><h3>{t('Needs your attention')}</h3></div>
            {attention.length > 3 && (
              <button type="button" className="ph-link" onClick={() => setShowAll(!showAll)}>
                {showAll ? t('Show less') : `${t('See all')} (${attention.length})`}
              </button>
            )}
          </div>
          {data && !attention.length && <p className="ph-clear">✓ {t('All clear. Nothing is waiting for you.')}</p>}
          <ul>
            {shown.map((item) => (
              <li key={item.key} className={item.alert ? 'is-alert' : ''}>
                <strong>{item.count}</strong>
                <span>{t(item.label)}</span>
                <Link to={item.link} className="secondary-action">{t(item.action)}</Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="feature-panel ph-actions">
          <div className="panel-heading"><div><h3>{t('Quick actions')}</h3></div></div>
          <div className="ph-action-grid">
            {QUICK_ACTIONS.map((action) => (
              <Link key={action.path} to={action.path}><span aria-hidden="true">{action.icon}</span>{t(action.label)}</Link>
            ))}
          </div>
        </div>
      </div>

      {/* Who signed in and from where (client, 22 Dec 2026): people may pretend to be someone else. */}
      <div className="feature-panel">
        <div className="panel-heading">
          <div><h3>{t('Recent sign-ins')}</h3></div>
          <Link to="/intranet/login-map" className="ph-link">{t('Open the login map')} →</Link>
        </div>
        {data && !data.signins?.length && <p className="ph-muted">{t('No sign-ins yet.')}</p>}
        <ul className="ph-recent ph-signins">
          {data?.signins?.map((entry) => {
            const place = [entry.city, countryName(entry.country_code)].filter(Boolean).join(', ')
            const flags = (entry.flags || []).map((flag) => t(FLAG_LABELS[flag] || flag)).join(', ')
            return (
              <li key={entry.id} className={flags ? 'is-alert' : ''}>
                <span>
                  <strong>{entry.user_name}</strong> <em className="ph-role">({t(roleLabel(entry.role))})</em> · {place || <em>{t('Location unknown')}</em>}
                  {flags && <b className="ph-flag">⚠ {flags}</b>}
                </span>
                <time dateTime={entry.created_at}>{shortTime(entry.created_at)}</time>
              </li>
            )
          })}
        </ul>
      </div>

      <div className="feature-panel">
        <div className="panel-heading">
          <div><h3>{t('Recent activity')}</h3></div>
          <Link to="/intranet/audit-log" className="ph-link">{t('See all')} →</Link>
        </div>
        {data && !data.recent?.length && <p className="ph-muted">{t('No activity yet.')}</p>}
        <ul className="ph-recent">
          {data?.recent?.map((entry) => (
            <li key={entry.id}>
              <span><strong>{entry.user_name || t('System')}</strong> · {t(entry.label || entry.action)}</span>
              <time dateTime={entry.created_at}>{shortTime(entry.created_at)}</time>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

export default PresidentialHome
