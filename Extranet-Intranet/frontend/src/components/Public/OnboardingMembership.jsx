import { useEffect, useState } from 'react'
import api from '../../api/client'
import { useT } from '../../i18n'
import { euro } from '../Portals/Shared/Zylax/zylaxFormat'

const YEARS = { YEAR: 1, YEARS_2: 2, YEARS_3: 3 }

/**
 * Membership step on the private registration page: new members choose a plan and answer the survey; existing direct
 * partners of Grupo Global answer the survey and name their contact (no fee). The survey and plans come
 * from the server, so Finance can change prices without a new release.
 */
function OnboardingMembership({ form, setForm, children }) {
  const t = useT()
  const [info, setInfo] = useState(null)

  const load = () => {
    setInfo(null)
    api.get('/public/onboarding/membership').then((response) => setInfo(response.data.data)).catch(() => setInfo({ failed: true, plans: [], survey: [] }))
  }
  useEffect(load, [])

  const set = (patch) => setForm((current) => ({ ...current, ...patch }))
  const answer = (key, value) => setForm((current) => ({ ...current, survey: { ...current.survey, [key]: value } }))
  // Investors and funds bring the capital, so they join free (client meeting, 11 Dec 2026).
  const investor = form.org_type === 'INVESTOR'
  const member = !investor && form.membership_track === 'MEMBER'

  // Which questions this company must answer: members answer the required ones, existing partners name
  // their contact at Grupo Global, investors answer nothing.
  const asked = (info?.survey || []).filter((question) => (investor ? false : member || question.key === 'referred_by'))
  const isRequired = (question) => (member ? question.required : question.key === 'referred_by')
  const required = asked.filter(isRequired)
  const optional = asked.filter((question) => !isRequired(question))

  const renderQuestion = (question, mandatory) => {
    const value = form.survey[question.key]
    const base = !member && question.key === 'referred_by' ? t('Your contact at Grupo Global') : t(question.label)
    const label = mandatory || question.label.includes('(optional)') ? base : `${base} ${t('(optional)')}`
    if (question.type === 'select') {
      return (
        <label key={question.key}>{label}
          <select value={value || ''} onChange={(event) => answer(question.key, event.target.value)} required={mandatory}>
            <option value="">{t('Choose…')}</option>
            {question.options.map((option) => <option key={option} value={option}>{t(option)}</option>)}
          </select>
        </label>
      )
    }
    if (question.type === 'multi') {
      const chosen = value || []
      return (
        <div key={question.key} className="om-multi" role="group" aria-label={label}>
          <span>{label}{mandatory ? ` — ${t('choose at least one')}` : ''}</span>
          {question.options.map((option, index) => (
            <label key={option}>
              <input type="checkbox" checked={chosen.includes(option)}
                // The browser stops the form and points here until one option is ticked.
                ref={index === 0 ? (element) => element?.setCustomValidity(mandatory && !chosen.length ? t('Choose at least one option.') : '') : undefined}
                onChange={(event) => answer(question.key, event.target.checked ? [...chosen, option] : chosen.filter((item) => item !== option))} />
              {t(option)}
            </label>
          ))}
        </div>
      )
    }
    const Field = question.type === 'textarea' ? 'textarea' : 'input'
    return (
      <label key={question.key} className={question.type === 'textarea' ? 'om-wide' : ''}>{label}
        <Field value={value || ''} maxLength={question.max} rows={question.type === 'textarea' ? 3 : undefined}
          onChange={(event) => answer(question.key, event.target.value)} required={mandatory} />
      </label>
    )
  }

  if (!info) return <p className="onboarding-muted">{t('Loading membership options…')}</p>
  if (info.failed) {
    // The server may be starting up: never show an empty plan list or survey.
    return (
      <section className="onboarding-membership">
        <div className="cloud-notice" role="alert">
          {t('The membership options could not be loaded. The server may be starting up; this can take up to a minute.')}
          {' '}<button type="button" className="onboarding-link" onClick={load}>{t('Try again')}</button>
        </div>
      </section>
    )
  }

  return (
    <section className="onboarding-membership">
      {investor ? (
        <p className="om-free">{t('Investors and funds join Grupo Global free of charge. Your company still goes through the usual verification before access is granted.')}</p>
      ) : (
      <div className="om-track" role="radiogroup" aria-label={t('Membership')}>
        <label className={member ? 'on' : ''}>
          <input type="radio" name="membership_track" checked={member} onChange={() => set({ membership_track: 'MEMBER' })} />
          <span><strong>{t('New member')}</strong><small>{t('Join the Grupo Global network with a paid membership.')}</small></span>
        </label>
        <label className={!member ? 'on' : ''}>
          <input type="radio" name="membership_track" checked={!member} onChange={() => set({ membership_track: 'EXISTING_PARTNER' })} />
          <span><strong>{t('Existing Grupo Global partner')}</strong><small>{t('Already a direct partner: no membership fee. Compliance confirms it.')}</small></span>
        </label>
      </div>
      )}

      {member && (
        <>
          <div className="om-plans" role="radiogroup" aria-label={t('Membership plan')}>
            {info.plans.map((plan) => (
              <label key={plan.code} className={form.membership_plan_code === plan.code ? 'on' : ''}>
                <input type="radio" name="membership_plan" checked={form.membership_plan_code === plan.code} onChange={() => set({ membership_plan_code: plan.code })} />
                <strong>{t(YEARS[plan.billing_interval] === 1 ? '1 year' : '{n} years', { n: YEARS[plan.billing_interval] || 1 })}</strong>
                <span className="om-price">{euro(plan.amount_eur)}</span>
                <small>{t('+ {rate}% VAT = {total}', { rate: plan.tax_rate, total: euro(plan.total_eur) })}</small>
              </label>
            ))}
          </div>
          <label className="om-address">{t('Invoicing address')}
            <textarea rows="2" value={form.billing_address} onChange={(event) => set({ billing_address: event.target.value })} required placeholder={t('Street, number, postcode, city, country')} />
          </label>
          <p className="onboarding-muted">{t('You pay only after Compliance approves your company: the invoice appears in your portal, payable by card (Stripe) or PayPal.')}</p>
        </>
      )}

      {required.length > 0 && (
        <fieldset className="om-survey">
          <legend>{t('About your company')}</legend>
          {required.map((question) => renderQuestion(question, true))}
        </fieldset>
      )}
      {/* Optional questions stay out of the way: open them only if you want to tell us more. */}
      <details className="om-more">
        <summary>{t('Tell us more about your company (optional)')}</summary>
        <div className="om-survey">
          {children}
          {optional.map((question) => renderQuestion(question, false))}
        </div>
      </details>
    </section>
  )
}

export default OnboardingMembership
