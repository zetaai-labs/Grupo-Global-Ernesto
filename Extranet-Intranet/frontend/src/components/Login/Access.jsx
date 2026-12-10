import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useT } from '../../i18n'
import LanguageSwitch from '../../i18n/LanguageSwitch'
import ThemeSwitch from '../../theme/ThemeSwitch'
import api from '../../api/client'
import { PORTALS, readPortalChoice, savePortalChoice } from './portalChoice'
import { PROVIDER_LOGOS } from './ProviderLogos'
import './Access.css'

/**
 * The page before sign-in: Intranet (employees) or Extranet (partners, clients, suppliers,
 * investors, members), then the country or region, then the sign-in page with the matching options.
 */
function Access() {
  const t = useT()
  const navigate = useNavigate()
  const saved = readPortalChoice()
  const [workspace, setWorkspace] = useState(saved?.workspace || '')
  const [region, setRegion] = useState(saved?.region || '')
  const [providers, setProviders] = useState([])

  useEffect(() => {
    api.get('/auth/oidc/status')
      .then((response) => setProviders(response.data?.data?.providers || []))
      .catch(() => {})
  }, [])

  const choose = (value) => {
    if (value === workspace) return
    setWorkspace(value)
    setRegion('')
  }

  const go = () => {
    savePortalChoice(workspace, region)
    navigate(`/login?workspace=${workspace}`)
  }

  const portal = PORTALS[workspace]
  const ways = portal ? providers.filter((p) => portal.providers.includes(p.id)) : []

  return (
    <main className="access-page">
      <ThemeSwitch className="theme-switch--login" />
      <LanguageSwitch className="language-switch--login" />
      <div className="access-glow" aria-hidden="true" />

      <header className="access-head">
        <Link to="/" className="access-logo" aria-label="Global Group">
          <span>G</span>
          <strong>GLOBAL GROUP</strong>
        </Link>
        <h1>{t('Welcome to Grupo Global')}</h1>
        <p>{t('Choose where you want to go.')}</p>
      </header>

      <section className="access-portals" aria-label={t('Choose where you want to go.')}>
        {Object.entries(PORTALS).map(([key, value]) => (
          <button
            key={key}
            type="button"
            className={`access-portal${workspace === key ? ' is-active' : ''}`}
            aria-pressed={workspace === key}
            onClick={() => choose(key)}
          >
            <span className="access-portal-tag">{t(value.title)}</span>
            <strong>{t(value.audience)}</strong>
            <span className="access-portal-text">{t(value.summary)}</span>
            <span className="access-portal-regions">
              {value.regions.map(([code, label]) => <em key={code}>{t(label)}</em>)}
            </span>
          </button>
        ))}
      </section>

      {portal && (
        <section className="access-step" aria-live="polite">
          <h2>{t('Where are you based?')}</h2>
          <div className="access-regions" role="radiogroup" aria-label={t('Where are you based?')}>
            {portal.regions.map(([code, label, badge]) => (
              <button
                key={code}
                type="button"
                role="radio"
                aria-checked={region === code}
                className={`access-region${region === code ? ' is-active' : ''}`}
                onClick={() => setRegion(code)}
              >
                <b aria-hidden="true">{badge}</b> {t(label)}
              </button>
            ))}
          </div>

          <button type="button" className="access-go" disabled={!region} onClick={go}>
            {t('Continue to sign in')} <span aria-hidden="true">→</span>
          </button>

          <p className="access-ways">
            {ways.length > 0 && (
              <span className="access-way-logos" aria-hidden="true">
                {ways.map(({ id }) => {
                  const Logo = PROVIDER_LOGOS[id]
                  return Logo ? <i key={id}><Logo /></i> : null
                })}
              </span>
            )}
            {ways.length > 0
              ? t('Sign in with {ways} or with your email.', { ways: ways.map((p) => p.label).join(', ') })
              : t('Sign in with your email and password.')}
          </p>

          {workspace === 'extranet' ? (
            <p className="access-note">
              {t('New company?')}{' '}
              <Link to={`/onboarding${region && region !== 'GLOBAL' ? `?corridor=${region}` : ''}`}>{t('Register your company')}</Link>
            </p>
          ) : (
            <p className="access-note">{t('Employees get their account from HR.')}</p>
          )}
        </section>
      )}

      <footer className="access-foot">
        <Link to="/legal/privacy">{t('Privacy policy')}</Link>
        <Link to="/legal/terms">{t('Terms of use')}</Link>
        <Link to="/legal/cookies">{t('Cookie policy')}</Link>
      </footer>
    </main>
  )
}

export default Access
