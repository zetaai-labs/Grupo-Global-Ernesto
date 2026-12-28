import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import api from '../../api/client'
import { useLanguage, useT } from '../../i18n'
import LanguageSwitch from '../../i18n/LanguageSwitch'
import './ReceivedFileUpload.css'
import './Onboarding.css'
import { translateServer } from '../../i18n/serverMessages'
import AssistantWidget from '../Portals/Shared/assistant/AssistantWidget'
import { COUNTRY_CORRIDOR, countryOptions, guessCountry } from './countries'
import { PROVIDER_LOGOS } from '../Login/ProviderLogos'
import StatusPopup from './StatusPopup'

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
// The pop-ups shown after registering and after sending the application (English keys, translated).
const POPUPS = {
  registered: {
    title: 'You have registered successfully',
    lines: [
      'We have emailed you a private link to this page, so you can continue later.',
      'Next step: upload the documents below and press “Send application”. Our administrator will then review it.',
    ],
    button: 'Continue',
  },
  submitted: {
    icon: '⏳',
    tone: 'waiting',
    title: 'Your application has been sent for approval',
    lines: [
      'Thank you. Our administrator will now review your company and documents.',
      'Please be patient: you cannot sign in yet. As soon as your company is approved, we will email you the link to sign in.',
    ],
    button: 'Understood',
  },
  resume: {
    icon: '📝',
    tone: 'waiting',
    title: 'Your registration is not finished yet',
    lines: [
      'Complete the missing details and upload your documents below, then press “Send application”.',
      'Our administrator can only review your company after you send it.',
    ],
    button: 'Continue',
  },
}

// Three steps for the applicant. The server keeps its five stages (1 register, 2–3 documents and automatic
// checks, 4–5 screening and approval); this maps them onto what the applicant does. No membership plan or
// fee is asked (17 Dec 2026: the fees are not confirmed by the client).
const STAGES = ['Register', 'Documents', 'Compliance review']
const applicantStep = (stage) => (stage <= 1 ? 1 : stage <= 3 ? 2 : 3)
// Registering asks only for the company and the contact; everything else comes after, on the private page.
const EMPTY = {
  legal_name: '', tax_id: '', pic_code: '', country: 'ESP', region_corridor: 'SPAIN_EU', org_type: 'CLIENT',
  contact_name: '', contact_email: '', contact_phone: '', privacy_accepted: false,
}

/** Public KYC/KYB onboarding (Schema Document §2.4): steps 1–3 for applicants, no account required. */
function Onboarding() {
  const t = useT()
  const language = useLanguage()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('ref')

  const [form, setForm] = useState(() => {
    const corridor = searchParams.get('corridor')
    if (CORRIDOR_COUNTRY[corridor]) return { ...EMPTY, region_corridor: corridor, country: CORRIDOR_COUNTRY[corridor] }
    // No region asked anywhere: start from the country the browser suggests; the applicant can change it.
    const country = guessCountry()
    return { ...EMPTY, country, region_corridor: COUNTRY_CORRIDOR[country] || EMPTY.region_corridor }
  })
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(() => SIGNUP_ERRORS[searchParams.get('sso_error')] || '')
  const [providers, setProviders] = useState([])
  const [verified, setVerified] = useState(null)
  const [notice, setNotice] = useState('')
  const [otherCountry, setOtherCountry] = useState(false)
  // Back from Google/Microsoft sign-in with an application that was never sent: say what is still missing.
  const [popup, setPopup] = useState(() => (token && searchParams.get('resume') === '1' ? 'resume' : null))
  const [taxId, setTaxId] = useState('')

  const loadStatus = useCallback(async () => {
    if (!token) return
    try {
      const response = await api.get(`/public/onboarding/${token}`)
      const data = response.data?.data
      setStatus(data)
    } catch (err) {
      setError(err.response?.data?.message || 'Application not found. Check your link.')
    }
  }, [token])

  useEffect(() => {
    loadStatus()
  }, [loadStatus])

  useEffect(() => {
    if (token && searchParams.get('resume')) window.history.replaceState(null, '', `/onboarding?ref=${token}`)
  }, [token, searchParams])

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
      setPopup('registered')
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

  const submit = async () => {
    setBusy('submit')
    setError('')
    try {
      const response = await api.post(`/public/onboarding/${token}/submit`)
      // A send that fails the automatic checks is not a success: it shows as a problem to fix.
      if (response.data?.data?.passed) {
        setNotice(response.data?.message)
        setPopup('submitted')
      } else {
        setNotice('')
        setError(response.data?.message)
      }
      await loadStatus()
    } catch (err) {
      setError(t(err.response?.data?.message || 'Could not submit the application.'))
    } finally {
      setBusy('')
    }
  }

  const saveTaxId = async (event) => {
    event.preventDefault()
    setBusy('tax')
    setError('')
    try {
      const response = await api.put(`/public/onboarding/${token}/tax-id`, { tax_id: taxId })
      setNotice(response.data?.message)
      setTaxId('')
      await loadStatus()
    } catch (err) {
      setError(err.response?.data?.message || 'Could not save the tax ID.')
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
  // Only the documents this applicant must send are shown; optional papers can be sent later to Compliance.
  const documentRows = DOCUMENTS.filter(([code]) => requiredCodes.has(code)).map(([code, label]) => [code, (individual && DELEGATE_LABELS[code]) || label, true])
  const missingDocs = documentRows.filter(([code, , required]) => required && !uploaded.has(code))
  const todo = [
    { id: 'onboarding-documents', done: !missingDocs.length, label: t('Upload the required documents ({count})', { count: requiredCodes.size }) },
  ]
  const ready = !missingDocs.length
  const checkFailed = Boolean(status?.submitted_at && status?.validation && status.validation.result !== 'PASS')
  const taxIdWrong = Boolean(status?.validation?.issues?.some((issue) => issue.startsWith('Tax ID format')))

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
            const current = status ? applicantStep(status.onboarding_stage) : 1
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
                <strong>
                  {!ready ? t('To send your application:') : checkFailed ? t('Fix the items below, then send your application again.') : t('All done. Send your application below.')}
                </strong>
                <ul>
                  {todo.map((item) => (
                    <li key={item.id} className={item.done ? 'done' : ''}>
                      <span aria-hidden="true">{item.done ? '✓' : '○'}</span>
                      <a href={`#${item.id}`}>{item.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <h2 id="onboarding-documents">{t('Legal documents')}</h2>
            <ul className="onboarding-docs">
              {documentRows.map(([code, label, required]) => (
                <li key={code} className={uploaded.has(code) ? 'uploaded' : ''}>
                  <span>
                    <strong>{uploaded.has(code) ? '✓ ' : ''}{t(label)}</strong>
                    {required && <small>{t('Required')}</small>}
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

            <h2>{t('Send your application')}</h2>
            {status.validation && (
              <div className={`onboarding-check ${status.validation.result === 'PASS' ? 'ok' : 'bad'}`}>
                <strong>{status.validation.result === 'PASS' ? t('Automatic checks passed') : t('Please fix the following')}</strong>
                {status.validation.issues.map((issue) => <span key={issue}>• {translateServer(issue)}</span>)}
              </div>
            )}
            {canEdit && taxIdWrong && (
              <form className="onboarding-tax-fix" onSubmit={saveTaxId}>
                <label>
                  <span>{t('Correct the tax ID')}</span>
                  <input value={taxId} onChange={(event) => setTaxId(event.target.value)} required minLength={3} maxLength={64} />
                </label>
                <button type="submit" className="primary-action" disabled={busy === 'tax' || taxId.trim().length < 3}>{busy === 'tax' ? t('Saving…') : t('Save')}</button>
              </form>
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
      {popup && <StatusPopup {...POPUPS[popup]} onClose={() => setPopup(null)} />}
    </main>
  )
}

export default Onboarding
