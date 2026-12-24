import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../../../../api/client'
import { useT } from '../../../../../i18n'
import { translateServer } from '../../../../../i18n/serverMessages'
import ProfileCard from './ProfileCard'
import { downloadProfilePdf } from './profilePdf'

const SUMMARY_MAX = 600
const SWITCHES = [
  ['shared', 'List my company in the member directory', 'Other verified members can find you and open this profile.'],
  ['show_size', 'Show number of employees', ''],
  ['show_revenue', 'Show annual revenue', ''],
  ['show_people', 'Show directors and representatives', ''],
  ['show_contact', 'Show contact name, email and phone', 'Lets other members contact you directly.'],
]

/**
 * "Company profile": the one-page profile built from the company's registration. The company writes
 * a short description and chooses what other members may see; Grupo Global staff always see it all.
 */
function CompanyProfile() {
  const t = useT()
  const [profile, setProfile] = useState(null)
  const [form, setForm] = useState(null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.get('/organizations/me/profile')
      .then((response) => { setProfile(response.data.data); setForm(response.data.data.settings) })
      .catch((error) => setNotice(error.response?.data?.message || 'Could not load your company profile.'))
  }, [])

  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const response = await api.put('/organizations/me/profile', form)
      setProfile(response.data.data)
      setNotice(response.data.message || 'Profile saved.')
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not save the profile.')
    } finally {
      setBusy(false)
    }
  }

  // The preview shows exactly what other members will see with the current choices.
  const preview = profile && form && {
    ...profile,
    full: false,
    company_size: form.show_size ? profile.company_size : null,
    annual_revenue: form.show_revenue ? profile.annual_revenue : null,
    people: form.show_people ? profile.people : [],
    contact: form.show_contact ? profile.contact : null,
    settings: { summary: form.summary },
  }

  return (
    <section className="feature-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('MY COMPANY')}</div>
          <h1>{t('Company profile')}</h1>
          <p>{t('Your one-page profile, made from your registration. Choose what other members can see, and download it as a PDF.')}</p>
        </div>
        {profile && (
          <div className="cp-actions">
            <Link to="/extranet/members" className="secondary-action">{t('Member directory')}</Link>
            <button type="button" className="primary-action" onClick={() => downloadProfilePdf(profile, true).catch(() => setNotice('Could not create the PDF.'))}>
              {t('Download PDF')}
            </button>
          </div>
        )}
      </div>
      {notice && <div className="cp-notice" role="status"><span>{translateServer(notice)}</span></div>}

      {profile && form && (
        <div className="cp-layout">
          <div>
            <p className="cp-caption">{t('Preview: what other members see')}</p>
            <ProfileCard profile={preview} />
          </div>
          <form className="feature-panel cp-settings" onSubmit={save}>
            <h3>{t('What other members see')}</h3>
            {!profile.verified && <p className="cp-hint">{t('Your profile can be shared once Grupo Global has verified your company.')}</p>}
            <label className="cp-summary">
              <span>{t('About your company')}</span>
              <textarea
                rows="5"
                maxLength={SUMMARY_MAX}
                value={form.summary}
                onChange={(event) => setForm((current) => ({ ...current, summary: event.target.value }))}
                placeholder={t('What you do, where you work and what you are looking for.')}
              />
              <small>{form.summary.length} / {SUMMARY_MAX}</small>
            </label>
            {SWITCHES.map(([key, label, hint]) => (
              <label key={key} className="cp-switch">
                <input type="checkbox" checked={form[key]} onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.checked }))} />
                <span><strong>{t(label)}</strong>{hint && <small>{t(hint)}</small>}</span>
              </label>
            ))}
            <p className="cp-hint">{t('Your tax ID is never shown to other members. Grupo Global staff can always see your full profile.')}</p>
            <button type="submit" className="primary-action" disabled={busy}>{busy ? t('Saving…') : t('Save')}</button>
          </form>
        </div>
      )}
    </section>
  )
}

export default CompanyProfile
