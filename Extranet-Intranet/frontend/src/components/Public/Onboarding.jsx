import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import api from '../../api/client'
import { useLanguage, useT } from '../../i18n'
import LanguageSwitch from '../../i18n/LanguageSwitch'
import OnboardingPeople from './OnboardingPeople'
import OnboardingMembership from './OnboardingMembership'
import './ReceivedFileUpload.css'
import './Onboarding.css'
import { translateServer } from '../../i18n/serverMessages'
import AssistantWidget from '../Portals/Shared/assistant/AssistantWidget'
import { COUNTRY_CORRIDOR, countryOptions } from './countries'
import { SECTOR_OPTIONS } from '../Portals/Shared/sectors'
import { PROVIDER_LOGOS } from '../Login/ProviderLogos'

const SIGNUP_ERRORS = {
  not_verified: 'Your Google or Microsoft account has no verified email. Fill in the form instead.',
  unavailable: 'Registering with Google or Microsoft is not available right now. Fill in the form instead.',
}

// Region chosen on the /access page (?corridor=...): a starting country the applicant can change.
const CORRIDOR_COUNTRY = { SPAIN_EU: 'ESP', INDIA: 'IND', UAE_DUBAI: 'ARE', LATAM: 'MEX', USA_CAN: 'USA', MOROCCO: 'MAR', AFRICA: 'ZAF' }

const ORG_TYPES = [
  ['CLIENT', 'Client company'],
  ['STRATEGIC_PARTNER', 'Strategic partner'],
  ['VENDOR', 'Vendor / supplier'],
  ['INVESTOR', 'Investor / fund'],
  ['DELEGATION_NODE', 'International delegation'],
]
const DOCUMENTS = [
  ['INCORPORATION_CERTIFICATE', 'Incorporation certificate', true],
  ['LEGAL_REPRESENTATION', 'Proof of legal representation', true],
  ['DIRECTOR_ID', 'Director identity document', true],
  ['OPERATING_LICENSE', 'Operating licence', false],
]
// An individual delegate (personal DNI/NIE) has no company papers: the server then asks only for these two.
const DELEGATE_LABELS = {
  LEGAL_REPRESENTATION: 'Signed delegation letter from Grupo Global',
  DIRECTOR_ID: 'Identity document (DNI or passport)',
}
const SECTORS = SECTOR_OPTIONS
const STAGES = ['Register', 'Membership & documents', 'Automatic checks', 'Compliance review', 'Access']
// Registering asks only for the company and the contact; everything else comes after, on the private page.
const EMPTY = {
  legal_name: '', tax_id: '', pic_code: '', country: 'ESP', region_corridor: 'SPAIN_EU', org_type: 'CLIENT',
  contact_name: '', contact_email: '', contact_phone: '', privacy_accepted: false,
}

/** The membership step's form, filled from what the application already holds. */
const membershipForm = (status) => ({
  org_type: status.org_type,
  membership_track: status.membership?.track === 'EXISTING_PARTNER' ? 'EXISTING_PARTNER' : 'MEMBER',
  membership_plan_code: status.membership?.plan_code || '',
  billing_address: status.membership?.billing_address || '',
  survey: status.membership?.survey || {},
  sectors: status.membership?.sectors || [],
})

/** Public KYC/KYB onboarding (Schema Document §2.4): steps 1–3 for applicants, no account required. */
function Onboarding() {
  const t = useT()
  const language = useLanguage()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('ref')

  const [form, setForm] = useState(() => {
    const corridor = searchParams.get('corridor')
    return CORRIDOR_COUNTRY[corridor] ? { ...EMPTY, region_corridor: corridor, country: CORRIDOR_COUNTRY[corridor] } : EMPTY
  })
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(() => SIGNUP_ERRORS[searchParams.get('sso_error')] || '')
  const [providers, setProviders] = useState([])
  const [verified, setVerified] = useState(null)
  const [notice, setNotice] = useState('')
  const [showPic, setShowPic] = useState(false)
  const [otherCountry, setOtherCountry] = useState(false)
  const [membership, setMembership] = useState(null)
  const [editMembership, setEditMembership] = useState(false)

  const loadStatus = useCallback(async () => {
    if (!token) return
    try {
      const response = await api.get(`/public/onboarding/${token}`)
      const data = response.data?.data
      setStatus(data)
      setMembership((current) => current || (data ? membershipForm(data) : null))
    } catch (err) {
      setError(err.response?.data?.message || 'Application not found. Check your link.')
    }
  }, [token])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  // "Continue with Google / Microsoft": the provider fills in and proves the contact's name and email.
  useEffect(() => {
    if (token) return
    api.get('/auth/oidc/status')
      .then((response) => setProviders((response.data?.data?.providers || []).filter((item) => item.id !== 'sso' && PROVIDER_LOGOS[item.id])))
      .catch(() => {})
    if (searchParams.get('sso') === '1' || searchParams.get('sso_error')) {
      window.history.replaceState(null, '', '/onboarding')
    }
    if (searchParams.get('sso') === '1') {
      api.post('/auth/oidc/signup')
        .then((response) => {
          const profile = response.data?.data
          setVerified(profile)
          setForm((current) => ({ ...current, contact_email: profile.email, contact_name: current.contact_name || profile.name || '' }))
        })
        .catch((err) => setError(err.response?.data?.message || 'Your Google or Microsoft sign-in expired. Please try again.'))
    }
    // Runs once when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))
  // The corridor is not asked: it follows the country chosen (or the region picked on /access).
  const chooseCountry = (event) => {
    const code = event.target.value
    if (code === 'OTHER') { setOtherCountry(true); setForm((current) => ({ ...current, country: '' })); return }
    setForm((current) => ({ ...current, country: code, region_corridor: COUNTRY_CORRIDOR[code] || current.region_corridor }))
  }
  const sectorsField = membership && (
    <div className="om-multi" role="group" aria-label={t('Sectors you work in (optional)')}>
      <span>{t('Sectors you work in (optional)')}</span>
      {SECTORS.map(([code, label]) => (
        <label key={code}>
          <input
            type="checkbox"
            checked={membership.sectors.includes(code)}
            onChange={(event) => setMembership((current) => ({ ...current, sectors: event.target.checked ? [...current.sectors, code] : current.sectors.filter((item) => item !== code) }))}
          />
          {t(label)}
        </label>
      ))}
    </div>
  )

  const register = async (event) => {
    event.preventDefault()
    setBusy('register')
    setError('')
    try {
      const response = await api.post('/public/onboarding', {
        ...form,
        country: form.country.trim().toUpperCase(),
        pic_code: form.pic_code || null,
        contact_phone: form.contact_phone || null,
        language,
      })
      setNotice(t('Registration received. We have emailed you this page’s private link, so you can stop and continue later.'))
      navigate(`/onboarding?ref=${response.data.data.token}`, { replace: true })
    } catch (err) {
      setError(t(err.response?.data?.message || 'Registration failed. Please check the form.'))
    } finally {
      setBusy('')
    }
  }

  const uploadDocument = async (docType, file) => {
    if (!file) return
    setBusy(docType)
    setError('')
    const data = new FormData()
    data.append('doc_type', docType)
    data.append('file', file)
    try {
      await api.post(`/public/onboarding/${token}/documents`, data, { headers: { 'Content-Type': 'multipart/form-data' } })
      await loadStatus()
    } catch (err) {
      setError(t(err.response?.data?.message || 'Upload failed. Use PDF, Word or image files up to 25 MB.'))
    } finally {
      setBusy('')
    }
  }

  const saveMembership = async (event) => {
    event.preventDefault()
    setBusy('membership')
    setError('')
    const paying = membership.org_type !== 'INVESTOR' && membership.membership_track === 'MEMBER'
    try {
      await api.put(`/public/onboarding/${token}/membership`, {
        membership_track: membership.org_type === 'INVESTOR' ? 'INVESTOR' : membership.membership_track,
        membership_plan_code: paying ? membership.membership_plan_code || null : null,
        billing_address: paying ? membership.billing_address : null,
        survey: Object.fromEntries(Object.entries(membership.survey).filter(([, value]) => (Array.isArray(value) ? value.length : String(value).trim()))),
        sectors: membership.sectors,
      })
      setEditMembership(false)
      setNotice(t('Membership saved.'))
      await loadStatus()
    } catch (err) {
      setError(t(err.response?.data?.message || 'Could not save the membership.'))
    } finally {
      setBusy('')
    }
  }

  const submit = async () => {
    setBusy('submit')
    setError('')
    try {
      const response = await api.post(`/public/onboarding/${token}/submit`)
      setNotice(t(response.data?.message))
      await loadStatus()
    } catch (err) {
      setError(t(err.response?.data?.message || 'Could not submit the application.'))
    } finally {
      setBusy('')
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setNotice(t('Link copied. Keep it private — anyone with it can upload documents to your application.'))
    } catch {
      setNotice(window.location.href)
    }
  }

  const uploaded = new Set((status?.documents || []).map((doc) => doc.doc_type))
  const canEdit = status && status.verification_status === 'PENDING' && status.onboarding_stage <= 3
  // What is left before the application can be sent, in plain words.
  // The server decides which documents this applicant needs (fewer for an individual delegate).
  const requiredCodes = new Set(status?.required_documents || DOCUMENTS.filter(([, , required]) => required).map(([code]) => code))
  const individual = !requiredCodes.has('INCORPORATION_CERTIFICATE')
  const documentRows = DOCUMENTS.map(([code, label]) => [code, (individual && DELEGATE_LABELS[code]) || label, requiredCodes.has(code)])
  const missingDocs = documentRows.filter(([code, , required]) => required && !uploaded.has(code))
  const membershipMissing = status?.membership?.missing || null
  const todo = [
    { id: 'onboarding-membership', done: !membershipMissing, label: status?.org_type === 'INVESTOR' ? t('About your company (optional)') : t('Choose your membership') },
    { id: 'onboarding-documents', done: !missingDocs.length, label: t('Upload the required documents ({count})', { count: requiredCodes.size }) },
    { id: 'onboarding-people', done: (status?.people || []).length > 0, label: t('Add your directors and owners'), optional: true },
  ]
  const ready = !membershipMissing && !missingDocs.length
  const showMembershipForm = canEdit && membership && (membershipMissing || editMembership)

  return (
    <main className="public-upload-page onboarding-page">
      <LanguageSwitch className="language-switch--login" />
      <div className="public-upload-card onboarding-card">
        <div className="feature-eyebrow">{t('JOIN GRUPO GLOBAL')}</div>
        <h1>{t('Register your company')}</h1>
        <p>{t('It takes two minutes to start. You can finish the rest later from the private link we email you. Every company is checked by our Compliance Office before it gets access.')}</p>

        <ol className="onboarding-stages" aria-label={t('Verification steps')}>
          {STAGES.map((label, index) => {
            const step = index + 1
            const current = status ? status.onboarding_stage : 1
            const state = status?.verification_status === 'VERIFIED' || step < current ? 'done' : step === current ? 'current' : ''
            return <li key={label} className={state}><span>{state === 'done' ? '✓' : step}</span>{t(label)}</li>
          })}
        </ol>

        {error && <div className="cloud-notice" role="alert">{translateServer(error)}</div>}
        {notice && <div className="public-upload-success" role="status">{translateServer(notice)}</div>}

        {!token && (
          <form onSubmit={register} className="onboarding-form">
            {verified ? (
              <p className="onboarding-done">✓ {t('Signed in with {provider} as {email}. Now tell us about your company.', { provider: verified.label, email: verified.email })}</p>
            ) : providers.length > 0 && (
              <div className="onboarding-providers">
                {providers.map(({ id, label }) => {
                  const Logo = PROVIDER_LOGOS[id]
                  return (
                    <a key={id} className="onboarding-provider" href={`${api.defaults.baseURL}/auth/oidc/${id}/start?purpose=register`}>
                      <Logo />
                      <span>{t('Continue with {provider}', { provider: label })}</span>
                    </a>
                  )
                })}
                <div className="onboarding-or"><span /> {t('or fill in the form')} <span /></div>
              </div>
            )}
            <h2>{t('Your company')}</h2>
            <label>{t('Legal name')}
              <input value={form.legal_name} onChange={change('legal_name')} required placeholder="Iberia Retail S.L." />
            </label>
            <div className="onboarding-grid">
              <label>{t('Tax ID (NIF / VAT / PAN)')}
                <input value={form.tax_id} onChange={change('tax_id')} required placeholder="B12345678" />
              </label>
              <label>{t('Country')}
                {otherCountry ? (
                  <input value={form.country} onChange={change('country')} required maxLength={3} placeholder={t('3-letter code, e.g. JPN')} aria-label={t('Country')} />
                ) : (
                  <select value={form.country} onChange={chooseCountry} required>
                    {countryOptions(language).map((country) => <option key={country.code} value={country.code}>{country.name}</option>)}
                    <option value="OTHER">{t('Other country…')}</option>
                  </select>
                )}
              </label>
              <label>{t('Organisation type')}
                <select value={form.org_type} onChange={change('org_type')}>
                  {ORG_TYPES.map(([code, name]) => <option key={code} value={code}>{t(name)}</option>)}
                </select>
              </label>
              {showPic ? (
                <label>{t('EU PIC (optional, 9 digits)')}
                  <input value={form.pic_code} onChange={change('pic_code')} inputMode="numeric" placeholder="861161733" autoFocus />
                </label>
              ) : (
                <button type="button" className="onboarding-link" onClick={() => setShowPic(true)}>+ {t('I have an EU PIC number')}</button>
              )}
            </div>
            <h2>{t('You (main contact)')}</h2>
            <div className="onboarding-grid">
              <label>{t('Full name')}
                <input value={form.contact_name} onChange={change('contact_name')} required />
              </label>
              <label>{t('Email')}
                <input type="email" value={form.contact_email} onChange={change('contact_email')} required placeholder="you@company.com" readOnly={Boolean(verified)} />
              </label>
              <label>{t('Phone (optional)')}
                <input value={form.contact_phone} onChange={change('contact_phone')} />
              </label>
            </div>
            <label className="onboarding-consent">
              <input type="checkbox" checked={form.privacy_accepted} onChange={(event) => setForm((current) => ({ ...current, privacy_accepted: event.target.checked }))} required />
              <span>
                {t('I have read and accept the privacy policy, the terms of use and the cookie policy.')}{' '}
                <Link to="/legal/privacy" target="_blank" rel="noopener">{t('Privacy policy')}</Link>
                {' · '}<Link to="/legal/terms" target="_blank" rel="noopener">{t('Terms of use')}</Link>
              </span>
            </label>
            <button type="submit" className="primary-action" disabled={busy === 'register' || !form.privacy_accepted}>
              {busy === 'register' ? t('Registering…') : t('Register')}
            </button>
          </form>
        )}

        {token && status && (
          <div className="onboarding-status">
            <div className="onboarding-summary">
              <strong>{status.legal_name}</strong>
              <span className={`onboarding-pill onboarding-${status.verification_status.toLowerCase()}`}>{t(status.verification_status)}</span>
              <button type="button" onClick={copyLink}>{t('Copy private link')}</button>
            </div>

            {canEdit && (
              <div className="onboarding-todo">
                <strong>{ready ? t('All done. Send your application below.') : t('To send your application:')}</strong>
                <ul>
                  {todo.map((item) => (
                    <li key={item.id} className={item.done ? 'done' : ''}>
                      <span aria-hidden="true">{item.done ? '✓' : '○'}</span>
                      <a href={`#${item.id}`}>{item.label}</a>
                      {item.optional && !item.done && <small>{t('(recommended)')}</small>}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <section id="onboarding-membership" className="onboarding-step">
              <h2>{status.org_type === 'INVESTOR' ? t('About your company') : t('Membership')}</h2>
              {showMembershipForm ? (
                <form onSubmit={saveMembership} className="onboarding-form">
                  <OnboardingMembership form={membership} setForm={setMembership}>{sectorsField}</OnboardingMembership>
                  <button type="submit" className="primary-action" disabled={busy === 'membership'}>
                    {busy === 'membership' ? t('Saving…') : t('Save')}
                  </button>
                </form>
              ) : (
                <p className="onboarding-done">
                  ✓ {status.org_type === 'INVESTOR'
                    ? t('Investors and funds join free of charge.')
                    : status.membership?.track === 'EXISTING_PARTNER' ? t('Existing Grupo Global partner (no fee).') : t('Membership chosen.')}
                  {canEdit && <button type="button" className="onboarding-link" onClick={() => setEditMembership(true)}>{t('Change')}</button>}
                </p>
              )}
            </section>

            <h2 id="onboarding-documents">{t('Legal documents')}</h2>
            <ul className="onboarding-docs">
              {documentRows.map(([code, label, required]) => (
                <li key={code} className={uploaded.has(code) ? 'uploaded' : ''}>
                  <span>
                    <strong>{uploaded.has(code) ? '✓ ' : ''}{t(label)}</strong>
                    <small>{required ? t('Required') : t('Optional')}</small>
                  </span>
                  {canEdit && (
                    <label className="onboarding-file">
                      {busy === code ? t('Uploading…') : uploaded.has(code) ? t('Replace') : t('Upload')}
                      <input type="file" accept=".pdf,.doc,.docx,.png,.jpg,.jpeg" onChange={(event) => uploadDocument(code, event.target.files?.[0])} />
                    </label>
                  )}
                </li>
              ))}
            </ul>

            <div id="onboarding-people">
              <OnboardingPeople token={token} people={status.people || []} canEdit={canEdit} onChange={loadStatus} onError={setError} />
            </div>

            <h2>{t('Send your application')}</h2>
            {status.validation && (
              <div className={`onboarding-check ${status.validation.result === 'PASS' ? 'ok' : 'bad'}`}>
                <strong>{status.validation.result === 'PASS' ? t('Automatic checks passed') : t('Please fix the following')}</strong>
                {status.validation.issues.map((issue) => <span key={issue}>• {issue}</span>)}
              </div>
            )}
            {canEdit ? (
              <button type="button" className="primary-action" onClick={submit} disabled={busy === 'submit' || !ready}>
                {busy === 'submit' ? t('Sending…') : status.submitted_at ? t('Send again') : t('Send application')}
              </button>
            ) : (
              <p className="onboarding-next">
                {status.verification_status === 'VERIFIED' && t('Your company is verified. Check your email for your sign-in link. If it has not arrived, contact Grupo Global and we will send it again.')}
                {status.verification_status === 'REJECTED' && t('Your application was not approved. Our team will contact you.')}
                {status.verification_status === 'PENDING' && t('Your application is with our Compliance Office for screening and approval. We will email you.')}
              </p>
            )}
          </div>
        )}

        <p className="onboarding-footer"><Link to="/login">{t('Already have an account? Sign in')}</Link></p>
      </div>
      <AssistantWidget />
    </main>
  )
}

export default Onboarding
