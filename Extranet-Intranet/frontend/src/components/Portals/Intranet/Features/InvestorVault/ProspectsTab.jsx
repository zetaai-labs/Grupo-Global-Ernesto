import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../../../../api/client'
import { dateLocale } from '../../../../../i18n'
import { money } from './prospectFormat'
import { translateServer } from '../../../../../i18n/serverMessages'
import './Prospects.css'
import LivePanel from './LivePanel'
import InviteMessageCard from '../../../Shared/invite/InviteMessageCard'
import { SECTOR_LABELS, SECTOR_OPTIONS, SPACE_LABELS, SPACE_OPTIONS } from '../../../Shared/sectors'
import { ok } from '../../../../../utils/notice'

const STAGE_LABELS = {
  NOT_CONTACTED: 'Not contacted',
  CONTACTED: 'Contacted',
  MEETING: 'Meeting',
  INTERESTED: 'Interested',
  NDA_SIGNED: 'NDA signed',
  IN_DEAL_ROOM: 'In deal room',
  NOT_INTERESTED: 'Not interested',
  OPTED_OUT: 'Opted out (do not contact)',
}

// Follow-up from the Intranet: first wave, second wave, reserve.
const PRIORITY_LABELS = { P1: 'P1 · First wave', P2: 'P2 · Second wave', P3: 'P3 · Reserve' }
const PRIORITY_RANK = { P1: 1, P2: 2, P3: 3 }
const CLOSED_STAGES = ['NOT_INTERESTED', 'OPTED_OUT']
/** Today as YYYY-MM-DD in the user's own time zone. */
const todayLocal = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
const followUpDue = (item) => Boolean(item.follow_up_on) && !CLOSED_STAGES.includes(item.stage) && item.follow_up_on <= todayLocal()
const formatDay = (day) => new Date(`${day}T00:00:00`).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short', year: 'numeric' })

const ISSUE_LABELS = {
  NO_EMAIL: 'No email',
  BAD_EMAIL: 'Broken email',
  GUESSED_EMAIL: 'Email looks guessed',
  OTHER_DOMAIN: 'Email on another website',
  NO_CONTACT: 'No contact person',
  NO_TICKET: 'No investment size',
}

const REASON_LABELS = {
  SECTOR: 'Sector fits',
  TICKET_FITS: 'Investment size fits',
  TICKET_NEAR: 'Investment size is close',
  TICKET_OFF: 'Investment size does not fit',
  TICKET_UNKNOWN: 'Investment size unknown',
  REGION: 'Invests in this region',
  GLOBAL: 'Invests globally',
}

// Information filter: what the list says is not trusted until Grupo Global checks it.
const VERIFY_LABELS = {
  UNVERIFIED: 'Not verified',
  VERIFIED: 'Verified',
  MISMATCH: 'Does not match',
}

const SCORE_FILTERS = [0, 40, 50, 60, 70]
const EMPTY_FILTERS = { search: '', minScore: 0, stage: '', category: '', verification: '', amount: '', sector: '', region: '' }

// The list is split into sections, so each kind of work has its own short list.
const IN_PROGRESS = ['CONTACTED', 'MEETING', 'INTERESTED', 'NDA_SIGNED', 'IN_DEAL_ROOM']
const SECTIONS = [
  ['ALL', 'All', () => true],
  ['READY', 'Ready to contact', (item) => !item.data_issues.length && item.stage === 'NOT_CONTACTED'],
  ['FOLLOW_UP', 'Follow-up due', followUpDue],
  ['CHECK', 'Needs checking', (item) => item.data_issues.length > 0],
  ['VERIFIED', 'Verified', (item) => item.verification_status === 'VERIFIED'],
  ['ACTIVE', 'In progress', (item) => IN_PROGRESS.includes(item.stage)],
  ['CLOSED', 'Not interested', (item) => item.stage === 'NOT_INTERESTED'],
  ['OPTED_OUT', 'Opted out', (item) => item.stage === 'OPTED_OUT'],
]
const SORTS = {
  score: ['Best match first', (a, b) => (b.match_score ?? -1) - (a.match_score ?? -1)],
  priority: ['Priority first', (a, b) => (PRIORITY_RANK[a.priority] || 9) - (PRIORITY_RANK[b.priority] || 9) || (b.match_score ?? -1) - (a.match_score ?? -1)],
  followUp: ['Next follow-up first', (a, b) => (a.follow_up_on || '9999').localeCompare(b.follow_up_on || '9999')],
  name: ['Name A–Z', (a, b) => a.firm_name.localeCompare(b.firm_name)],
  ticket: ['Biggest investment first', (a, b) => (b.ticket_max_eur || b.ticket_min_eur || 0) - (a.ticket_max_eur || a.ticket_min_eur || 0)],
}
const PAGE_SIZES = [20, 50]

/** Page numbers to show: first, last, and the ones around the current page. */
function pageList(page, pages) {
  const wanted = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))
  const sorted = [...wanted].sort((a, b) => a - b)
  return sorted.flatMap((n, index) => (index && n - sorted[index - 1] > 1 ? ['…', n] : [n]))
}

function VerifyPill({ status, t }) {
  if (status === 'VERIFIED') return <span className="vault-pill ok">✓ {t('Verified')}</span>
  if (status === 'MISMATCH') return <span className="vault-pill warn">≠ {t('Does not match')}</span>
  return null
}

function VerificationBox({ item, t, act, load }) {
  const [status, setStatus] = useState(item.verification_status === 'VERIFIED' ? 'MISMATCH' : 'VERIFIED')
  const [note, setNote] = useState('')
  const save = (event) => {
    event.preventDefault()
    act(() => api.patch(`/vault/prospects/${item.prospect_id}`, { verification_status: status, verification_note: note || undefined }), () => { setNote(''); load() })
  }
  return (
    <div className="prospect-verify">
      <h3>{t('Verification')}</h3>
      <p className="vault-muted">
        <strong>{t(VERIFY_LABELS[item.verification_status] || 'Not verified')}</strong>
        {item.verified_at && ` · ${new Date(item.verified_at).toLocaleDateString(dateLocale())}`}
        {' — '}{t('Check what the list says (investment size, location, people) against what the investor tells you before trusting it.')}
      </p>
      <form className="prospect-note" onSubmit={save}>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label={t('Verification')}>
          {Object.entries(VERIFY_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
        </select>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows="2" maxLength={4000} required={status === 'MISMATCH'}
          placeholder={status === 'MISMATCH' ? t('What did not match? e.g. Says €2M on the call, the list says €5M') : t('How was it checked? (optional) e.g. Video call with the partner on 9 Dec')} />
        <button type="submit">{t('Save check')}</button>
      </form>
    </div>
  )
}

const ticketRange = (item) => {
  const low = money(item.ticket_min_eur)
  const high = money(item.ticket_max_eur)
  if (!low) return null
  return low === high ? low : `${low} – ${high}`
}

/** Coloured dots for the investor spaces a fund is in. */
function SpaceDots({ spaces, t }) {
  if (!spaces?.length) return null
  return (
    <span className="prospect-space-dots">
      {spaces.map((code) => <i key={code} className={`space-dot space-${code}`} title={t(SPACE_LABELS[code] || code)} />)}
    </span>
  )
}

const isActive = (activity) => /actively|active|investing now/i.test(activity || '') && !/slow|not|inactive|unconfirmed/i.test(activity || '')

function IssuePills({ codes, t }) {
  return codes.map((code) => <span key={code} className="vault-pill warn">{t(ISSUE_LABELS[code] || code)}</span>)
}

function ImportPanel({ t, onDone, onCancel, defaultSpace }) {
  const [file, setFile] = useState(null)
  const [space, setSpace] = useState(SPACE_LABELS[defaultSpace] ? defaultSpace : '')
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const send = async (selected, dryRun) => {
    const data = new FormData()
    if (dryRun) data.append('dry_run', 'true')
    if (space) data.append('space', space)
    data.append('file', selected)
    return api.post('/vault/prospects/import', data, { headers: { 'Content-Type': 'multipart/form-data' } })
  }

  const check = async (event) => {
    const selected = event.target.files?.[0]
    event.target.value = ''
    if (!selected) return
    setFile(selected)
    setPreview(null)
    setError('')
    setBusy(true)
    try {
      setPreview((await send(selected, true)).data?.data)
    } catch (failure) {
      setError(failure.response?.data?.message || 'This file could not be read as a spreadsheet.')
    } finally {
      setBusy(false)
    }
  }

  const confirm = async () => {
    setBusy(true)
    try {
      const response = await send(file, false)
      onDone(response.data?.data)
    } catch (failure) {
      setError(failure.response?.data?.message || 'The action could not be completed.')
    } finally {
      setBusy(false)
    }
  }

  const flagged = preview?.preview?.filter((row) => row.data_issues.length) || []
  return (
    <div className="feature-panel prospect-import">
      <h3>{t('Import an investor list')}</h3>
      <p className="vault-muted">{t('Upload the Excel file from the investor-matching service (for example Gatsbie). It is checked first; nothing is saved until you confirm. Contact details are stored encrypted.')}</p>
      <label className="prospect-space-pick">{t('Which investor space is this list for?')}
        <select value={space} onChange={(e) => setSpace(e.target.value)} disabled={busy}>
          <option value="">{t('No space (only add to the list)')}</option>
          {SPACE_OPTIONS.map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
        </select>
      </label>
      <label className="vault-upload">{busy && !preview ? t('Checking the file…') : t('Choose the Excel file (.xlsx or .csv)')}<input type="file" accept=".xlsx,.csv" onChange={check} disabled={busy} /></label>
      {error && <p className="prospect-error" role="alert">{t(error)}</p>}
      {preview?.kind === 'PLAN' && (
        <>
          <div className="prospect-summary">
            {[['Funds in the plan', preview.total], ['Found on the platform', preview.matched], ['Not on the platform yet', preview.not_found.length],
              ['P1 · First wave', preview.priorities.P1], ['P2 · Second wave', preview.priorities.P2], ['P3 · Reserve', preview.priorities.P3]].map(([label, value]) => (
              <div key={label}><strong>{value}</strong><span>{t(label)}</span></div>
            ))}
          </div>
          {preview.not_found.length > 0 && (
            <p className="prospect-error">{t('Not on the platform yet (import the investor list first):')} {preview.not_found.join(', ')}</p>
          )}
          {preview.opted_out.length > 0 && <p className="vault-muted">{t('Opted out, left untouched:')} {preview.opted_out.join(', ')}</p>}
          <p className="vault-muted">{t('This is a follow-up plan: it fills in the priority, next step and prepared messages of funds already on the platform. It creates nothing and sends nothing.')}</p>
          <div className="vault-actions">
            <button type="button" className="primary-action" onClick={confirm} disabled={busy || !preview.matched}>
              {busy ? t('Importing…') : t('Apply the plan to {count} funds', { count: preview.matched })}
            </button>
            <button type="button" onClick={onCancel} disabled={busy}>{t('Cancel')}</button>
          </div>
        </>
      )}
      {preview && preview.kind !== 'PLAN' && (
        <>
          <div className="prospect-summary">
            {[['Investors in the file', preview.total], ['Ready', preview.ready], ['Need checking', preview.needs_check], ['New', preview.new], ['Already imported (will be updated)', preview.already_imported], ['Rows skipped', preview.skipped]].map(([label, value]) => (
              <div key={label}><strong>{value}</strong><span>{t(label)}</span></div>
            ))}
          </div>
          {Object.keys(preview.issue_counts).length > 0 && (
            <p className="prospect-issues">
              {Object.entries(preview.issue_counts).map(([code, count]) => <span key={code} className="vault-pill warn">{t(ISSUE_LABELS[code] || code)}: {count}</span>)}
            </p>
          )}
          {flagged.length > 0 && (
            <details className="prospect-flagged">
              <summary>{t('Show the investors that need checking')} ({flagged.length})</summary>
              <ul className="vault-docs">
                {flagged.map((row) => <li key={row.row}><span>{row.firm_name}</span><span className="prospect-issues"><IssuePills codes={row.data_issues} t={t} /></span></li>)}
              </ul>
            </details>
          )}
          <p className="vault-muted">{t('Investors that need checking are still imported, with a warning, so you can fix them later.')}</p>
          {space && <p className="vault-muted"><SpaceDots spaces={[space]} t={t} /> {t('Every investor in this file will be added to {space}. Funds already in other spaces keep them.', { space: t(SPACE_LABELS[space]) })}</p>}
          <div className="vault-actions">
            <button type="button" className="primary-action" onClick={confirm} disabled={busy}>{busy ? t('Importing…') : `${t('Import')} ${preview.total} ${t('investors')}`}</button>
            <button type="button" onClick={onCancel} disabled={busy}>{t('Cancel')}</button>
          </div>
        </>
      )}
      {!preview && <div className="vault-actions"><button type="button" onClick={onCancel}>{t('Cancel')}</button></div>}
    </div>
  )
}

/** Priority, next step and follow-up date of one fund. An opted-out fund gets no follow-up date. */
function FollowUpBox({ item, t, act, load }) {
  const [priority, setPriority] = useState(item.priority || '')
  const [nextStep, setNextStep] = useState(item.next_step || '')
  const [date, setDate] = useState(item.follow_up_on || '')
  const optedOut = item.stage === 'OPTED_OUT'
  const save = (event) => {
    event.preventDefault()
    act(() => api.patch(`/vault/prospects/${item.prospect_id}`, {
      priority: priority || null,
      next_step: nextStep.trim() || null,
      ...(optedOut ? {} : { follow_up_on: date || null }),
    }), load)
  }
  return (
    <form className="prospect-follow-up" onSubmit={save}>
      <h3>{t('Follow-up')}</h3>
      <label>{t('Priority')}
        <select value={priority} onChange={(e) => setPriority(e.target.value)}>
          <option value="">{t('No priority')}</option>
          {Object.entries(PRIORITY_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
        </select>
      </label>
      <label>{t('Follow-up date')}
        <input type="date" value={optedOut ? '' : date} onChange={(e) => setDate(e.target.value)} disabled={optedOut} />
      </label>
      <label className="wide">{t('Next step')}
        <input value={nextStep} onChange={(e) => setNextStep(e.target.value)} maxLength={500} placeholder={t('e.g. Verify the partner on the official website, then send the first message')} />
      </label>
      {followUpDue(item) && <p className="prospect-due wide">⏰ {t('Follow-up due since {date}', { date: formatDay(item.follow_up_on) })}</p>}
      <button type="submit" className="wide">{t('Save follow-up')}</button>
    </form>
  )
}

// The prepared messages of a follow-up plan, in the order they are used.
const PLAN_MESSAGES = [
  ['subject', 'Subject'],
  ['message_es', 'First message (Spanish)'],
  ['message_es_short', 'Short message (Spanish)'],
  ['message_en', 'First message (English)'],
  ['short_message', 'Short LinkedIn / WhatsApp message'],
  ['follow_up_3', 'Follow-up, day 3'],
  ['follow_up_7', 'Follow-up, day 7'],
  ['follow_up_14', 'Follow-up, day 14'],
]
const PLAN_FACTS = [
  ['suggested_contact', 'Suggested contact'],
  ['verification', 'Verification'],
  ['reason', 'Why it fits'],
  ['attachment', 'What to attach'],
  ['crm_tag', 'CRM tag'],
  ['room_idea', 'Extranet room idea'],
]

/** Messages prepared for this fund (from a follow-up plan). Copied and sent by hand, one by one. */
function PlanMessages({ plan, t, setNotice }) {
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      setNotice(ok('Copied.'))
    } catch {
      setNotice('Copy failed. Select the text and copy it by hand.')
    }
  }
  return (
    <details className="prospect-more prospect-plan" open>
      <summary>{t('Prepared messages')} 🔒</summary>
      <p className="prospect-plan-warn">⚠ {t('Verify the person and the address on the firm’s official website before sending. One by one, never in bulk.')}</p>
      <dl className="prospect-plan-facts">
        {PLAN_FACTS.filter(([key]) => plan[key]).map(([key, label]) => <div key={key}><dt>{t(label)}</dt><dd>{plan[key]}</dd></div>)}
      </dl>
      {PLAN_MESSAGES.filter(([key]) => plan[key]).map(([key, label]) => (
        <div key={key} className="prospect-plan-part">
          <strong>{t(label)}</strong>
          <pre className="prospect-draft">{plan[key]}</pre>
          <button type="button" onClick={() => copy(plan[key])}>{t('Copy')}</button>
        </div>
      ))}
    </details>
  )
}

function ProspectDetail({ id, t, onClose, onChanged, setNotice }) {
  const [item, setItem] = useState(null)
  const [note, setNote] = useState('')
  const [email, setEmail] = useState('')

  const load = useCallback(async () => {
    try {
      setItem((await api.get(`/vault/prospects/${id}`)).data?.data)
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not open this record.')
    }
  }, [id, setNotice])

  useEffect(() => { load() }, [load])

  const act = async (request, after) => {
    try {
      const response = await request()
      if (response.data?.message) setNotice(ok(response.data.message))
      if (after) after()
      await onChanged()
      return true
    } catch (error) {
      setNotice(error.response?.data?.message || 'The action could not be completed.')
      return false
    }
  }

  if (!item) return <aside className="feature-panel vault-detail"><p className="vault-muted">{t('Loading…')}</p></aside>

  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(item.draft_outreach)
      setNotice(ok('Copied.'))
    } catch {
      setNotice('Copy failed. Select the text and copy it by hand.')
    }
  }

  const optedOut = item.stage === 'OPTED_OUT'
  // Opting out is a GDPR objection: confirm it; reopening such a fund needs a written reason.
  const changeStage = (stage) => {
    const body = { stage }
    if (stage === 'OPTED_OUT' && !window.confirm(t('Mark this fund as opted out? It asked not to be contacted again: its follow-up date is removed and nobody should write to it.'))) return
    if (optedOut && stage !== 'OPTED_OUT') {
      const reason = window.prompt(t('This fund asked not to be contacted. Why is it being reopened?'))
      if (!reason?.trim()) return
      body.reason = reason.trim()
    }
    act(() => api.patch(`/vault/prospects/${item.prospect_id}`, body), load)
  }

  return (
    <aside className="feature-panel vault-detail">
      <header><h2>{item.firm_name}</h2><button type="button" onClick={onClose} aria-label={t('Close')}>✕</button></header>
      {optedOut && <p className="prospect-optout" role="alert">⛔ {t('This fund asked not to be contacted again. Do not write to it.')}</p>}
      <p className="prospect-issues">
        {item.match_score !== null && <span className="vault-pill ok">{t('Match score')} {item.match_score}{item.quick_score ? ` (${t('quick')})` : ''}</span>}
        {item.verdict && <span className="vault-pill">{t(item.verdict)}</span>}
        <VerifyPill status={item.verification_status} t={t} />
        <IssuePills codes={item.data_issues} t={t} />
      </p>
      <VerificationBox key={`${item.prospect_id}-${item.verification_status}`} item={item} t={t} act={act} load={load} />
      <fieldset className="prospect-spaces-edit">
        <legend>{t('Investor spaces')}</legend>
        {SPACE_OPTIONS.map(([code, label]) => {
          const on = (item.spaces || []).includes(code)
          const next = on ? item.spaces.filter((value) => value !== code) : [...(item.spaces || []), code]
          return (
            <button key={code} type="button" aria-pressed={on} className={on ? 'on' : ''}
              onClick={() => act(() => api.patch(`/vault/prospects/${item.prospect_id}`, { spaces: next }), load)}>
              <i className={`space-dot space-${code}`} /> {t(label)}
            </button>
          )
        })}
      </fieldset>
      <label className="prospect-stage">{t('Stage')}
        <select value={item.stage} onChange={(e) => changeStage(e.target.value)}>
          {Object.entries(STAGE_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
        </select>
      </label>
      <FollowUpBox key={`${item.prospect_id}-${item.priority}-${item.next_step}-${item.follow_up_on}-${item.stage}`} item={item} t={t} act={act} load={load} />
      {item.plan && !optedOut && <PlanMessages plan={item.plan} t={t} setNotice={setNotice} />}
      <dl className="vault-facts">
        {[['Type', item.fund_type], ['Activity', item.activity], ['Location', item.location], ['Investment size', [item.ticket_text, ticketRange(item) && `(≈ ${ticketRange(item)})`].filter(Boolean).join(' ')],
          ['Stages', item.stages], ['Sectors', item.sectors], ['Regions', item.target_locations]].map(([label, value]) => (
          <div key={label}><dt>{t(label)}</dt><dd>{value || '—'}</dd></div>
        ))}
        {item.linkedin && <div><dt>LinkedIn</dt><dd><a href={/^https?:\/\//i.test(item.linkedin) ? item.linkedin : `https://${item.linkedin}`} target="_blank" rel="noopener noreferrer">{t('Open profile')}</a></dd></div>}
        <div><dt>{t('Website')}</dt><dd>{item.website ? <a href={/^https?:\/\//i.test(item.website) ? item.website : `https://${item.website}`} target="_blank" rel="noopener noreferrer">{item.website}</a> : '—'}</dd></div>
      </dl>
      {item.why_match && <><h3>{t('Why it fits')}</h3><p className="vault-notes">{item.why_match}</p></>}
      {(item.description || item.thesis || item.portfolio) && (
        <details className="prospect-more">
          <summary>{t('More about this fund')}</summary>
          {item.description && <p>{item.description}</p>}
          {item.thesis && <p><strong>{t('Investment thesis')}:</strong> {item.thesis}</p>}
          {item.portfolio && <p><strong>{t('Companies backed')}:</strong> {item.portfolio}</p>}
        </details>
      )}

      <h3>{t('Contacts')} 🔒</h3>
      {item.decrypt_error && <p className="prospect-error">{t(item.decrypt_error)}</p>}
      <ul className="prospect-contacts">
        {item.contacts.map((contact, index) => (
          <li key={`${contact.email}-${index}`}>
            <strong>{contact.name || '—'}{contact.primary ? ` · ${t('main contact')}` : ''}</strong>
            {contact.title && <small>{contact.title}</small>}
            <span className="mono">{contact.email || '—'}</span>
            {contact.issues?.length > 0 && <span className="prospect-issues"><IssuePills codes={contact.issues} t={t} /></span>}
          </li>
        ))}
        {!item.contacts.length && <li className="vault-muted">{t('No contact person in the list.')}</li>}
      </ul>
      {item.draft_outreach && !optedOut && (
        <details className="prospect-more">
          <summary>{t('Ready-made first email')}</summary>
          <pre className="prospect-draft">{item.draft_outreach}</pre>
          <button type="button" onClick={copyDraft}>{t('Copy')}</button>
          <p className="vault-muted">{t('Check the email address and send it yourself, one fund at a time. No mass emails.')}</p>
        </details>
      )}
      {!optedOut && (
        <details className="prospect-more">
          <summary>{t('Invitation to join Grupo Global')}</summary>
          <InviteMessageCard to={(item.contacts.find((contact) => contact.primary) || item.contacts[0])?.email || ''} />
        </details>
      )}

      <h3>{t('Notes')} 🔒</h3>
      <form className="prospect-note" onSubmit={(e) => { e.preventDefault(); act(() => api.post(`/vault/prospects/${item.prospect_id}/notes`, { body: note }), () => { setNote(''); load() }) }}>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows="2" placeholder={t('e.g. Called on 5 Dec, wants the hotel figures')} required maxLength={4000} />
        <button type="submit">{t('Save note')}</button>
      </form>
      <ol className="vault-log">
        {item.notes.map((entry) => <li key={entry.note_id}><span className="mono">{new Date(entry.created_at).toLocaleString(dateLocale())}</span><strong>{translateServer(entry.body)}</strong><small>{entry.author || '—'}</small></li>)}
      </ol>

      <h3>{t('Investor record')}</h3>
      {item.investor_id
        ? <p className="vault-muted">✓ {t('This fund has an investor record. Give it deal-room access from the Deal rooms tab.')}</p>
        : optedOut
          ? <p className="vault-muted">{t('This fund asked not to be contacted, so it cannot get an investor record.')}</p>
        : item.verification_status !== 'VERIFIED'
          ? <p className="vault-muted">{t('Verify this fund first (Verification, above). Only checked investors can get an investor record.')}</p>
          : (
          <form className="prospect-note" onSubmit={(e) => { e.preventDefault(); act(() => api.post(`/vault/prospects/${item.prospect_id}/investor`, email ? { email } : {}), load) }}>
            <p className="vault-muted">{t('When the fund is interested, create an investor record so it can sign the NDA and see a deal room.')}</p>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t('Email to use (optional: main contact by default)')} />
            <button type="submit">{t('Create investor record')}</button>
          </form>
        )}
      <div className="vault-actions prospect-delete">
        <button type="button" onClick={() => window.confirm(t('Delete this fund and its notes? This cannot be undone.')) && act(() => api.delete(`/vault/prospects/${item.prospect_id}`), onClose)}>{t('Delete')}</button>
      </div>
    </aside>
  )
}

/** Prospects tab of the Investor Vault: funds from an investor-matching list. */
export default function ProspectsTab({ t, setNotice, focusId, onFocusDone, onChanged, onCount }) {
  const [items, setItems] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [selected, setSelected] = useState(null)
  const [importing, setImporting] = useState(false)
  const [section, setSection] = useState('ALL')
  const [sort, setSort] = useState('score')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [moreFilters, setMoreFilters] = useState(false)
  // Investor space: '' = all, 'NONE' = funds not in any space yet.
  const [space, setSpace] = useState('')
  // The "Live" panel beside the list; version reloads it after every change.
  const [liveOpen, setLiveOpen] = useState(true)
  const [version, setVersion] = useState(0)

  const load = useCallback(async () => {
    try {
      const data = (await api.get('/vault/prospects')).data?.data || []
      setItems(data)
      setVersion((value) => value + 1)
      onCount?.(data.length)
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not open the vault.')
    } finally {
      setLoaded(true)
    }
  }, [setNotice, onCount])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (focusId) {
      setSelected(focusId)
      onFocusDone?.()
    }
  }, [focusId, onFocusDone])
  useEffect(() => {
    if (!selected) return undefined
    const close = (event) => { if (event.key === 'Escape') setSelected(null) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [selected])

  const filtered = useMemo(() => {
    const has = (value, word) => !word || String(value || '').toLowerCase().includes(word.trim().toLowerCase())
    const amount = Number(filters.amount) * 1e6
    return items.filter((item) => (
      (!space || (space === 'NONE' ? !item.spaces?.length : (item.spaces || []).includes(space)))
      && has([item.firm_name, item.location, item.sectors, item.fund_type].join(' '), filters.search)
      && (item.match_score || 0) >= filters.minScore
      && (!filters.stage || item.stage === filters.stage)
      && (!filters.category || (item.categories || []).includes(filters.category))
      && (!filters.verification || item.verification_status === filters.verification)
      && has(item.sectors, filters.sector)
      && has([item.target_locations, item.location].join(' '), filters.region)
      && (!amount || (item.ticket_min_eur && amount >= item.ticket_min_eur && amount <= (item.ticket_max_eur || item.ticket_min_eur)))
    ))
  }, [items, filters, space])

  const spaceCounts = useMemo(() => {
    const result = { NONE: items.filter((item) => !item.spaces?.length).length }
    for (const [code] of SPACE_OPTIONS) result[code] = items.filter((item) => (item.spaces || []).includes(code)).length
    return result
  }, [items])

  const counts = useMemo(() => Object.fromEntries(SECTIONS.map(([key, , test]) => [key, filtered.filter(test).length])), [filtered])
  const inSection = useMemo(() => {
    const test = SECTIONS.find(([key]) => key === section)[2]
    return filtered.filter(test).sort(SORTS[sort][1])
  }, [filtered, section, sort])
  const pages = Math.max(1, Math.ceil(inSection.length / pageSize))
  const current = Math.min(page, pages)
  const pageItems = inSection.slice((current - 1) * pageSize, current * pageSize)
  const filtersOn = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS)

  const update = (next) => { setFilters(next); setPage(1) }
  const set = (key) => (event) => update({ ...filters, [key]: event.target.value })
  const changed = async () => {
    await load()
    await onChanged?.()
  }

  return (
    <>
      <div className="prospect-toolbar">
        <p className="vault-muted">{t('Funds from an investor-matching list. They are not platform users: contact them one by one, and create an investor record only when they are interested.')}</p>
        <button type="button" onClick={() => setImporting(true)}>⤒ {t('Import list')}</button>
      </div>

      {(importing || (loaded && !items.length)) && (
        <ImportPanel t={t} defaultSpace={space} onCancel={() => setImporting(false)} onDone={async (result) => {
          setImporting(false)
          setNotice(ok(result.kind === 'PLAN'
            ? t('Follow-up plan imported: {count} funds updated.', { count: result.updated })
            : `${t('Imported')}: ${result.inserted} ${t('new')}, ${result.updated} ${t('updated')}.`))
          await load()
        }} />
      )}

      {items.length > 0 && (
        <>
          <div className="prospect-spaces" role="tablist" aria-label={t('Investor spaces')}>
            <button type="button" role="tab" aria-selected={!space} className={!space ? 'active' : ''} onClick={() => { setSpace(''); setPage(1) }}>
              {t('All spaces')} <b>{items.length}</b>
            </button>
            {SPACE_OPTIONS.map(([code, label]) => (
              <button key={code} type="button" role="tab" aria-selected={space === code} className={space === code ? 'active' : ''} onClick={() => { setSpace(code); setPage(1) }}>
                <i className={`space-dot space-${code}`} /> {t(label)} <b>{spaceCounts[code]}</b>
              </button>
            ))}
            {spaceCounts.NONE > 0 && (
              <button type="button" role="tab" aria-selected={space === 'NONE'} className={space === 'NONE' ? 'active' : ''} onClick={() => { setSpace('NONE'); setPage(1) }}>
                {t('Not in a space')} <b>{spaceCounts.NONE}</b>
              </button>
            )}
            {!liveOpen && (
              <button type="button" className="prospect-live-open" onClick={() => setLiveOpen(true)}>
                <span className="prospect-live-signal" aria-hidden="true">((•))</span> {t('Live')}
              </button>
            )}
          </div>

          <div className="prospect-sections" role="tablist" aria-label={t('Sections')}>
            {SECTIONS.map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={section === key} className={section === key ? 'active' : ''} onClick={() => { setSection(key); setPage(1) }}>
                {t(label)} <b>{counts[key]}</b>
              </button>
            ))}
          </div>

          <div className={liveOpen ? 'prospect-body with-live' : 'prospect-body'}>
          <div className="prospect-main">
          <div className="feature-panel prospect-filters" role="search">
            <div className="prospect-filter-row">
              <input className="prospect-search" value={filters.search} onChange={set('search')} placeholder={t('Search name, city or sector')} aria-label={t('Search')} />
              <select value={filters.category} onChange={set('category')} aria-label={t('Category')}>
                <option value="">{t('All categories')}</option>
                {SECTOR_OPTIONS.map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
              </select>
              <select value={filters.minScore} onChange={(e) => update({ ...filters, minScore: Number(e.target.value) })} aria-label={t('Match score')}>
                {SCORE_FILTERS.map((score) => <option key={score} value={score}>{score ? `${t('Score')} ${score}+` : t('Any score')}</option>)}
              </select>
              <select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1) }} aria-label={t('Sort')}>
                {Object.entries(SORTS).map(([key, [label]]) => <option key={key} value={key}>{t(label)}</option>)}
              </select>
              <button type="button" aria-expanded={moreFilters} onClick={() => setMoreFilters((open) => !open)}>
                {moreFilters ? t('Fewer filters') : t('More filters')}
              </button>
              {filtersOn && <button type="button" onClick={() => update(EMPTY_FILTERS)}>{t('Clear filters')}</button>}
            </div>
            {moreFilters && (
              <div className="prospect-filter-row">
                <select value={filters.stage} onChange={set('stage')} aria-label={t('Stage')}>
                  <option value="">{t('All stages')}</option>
                  {Object.entries(STAGE_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
                </select>
                <select value={filters.verification} onChange={set('verification')} aria-label={t('Verification')}>
                  <option value="">{t('Any check')}</option>
                  {Object.entries(VERIFY_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
                </select>
                <input type="number" min="0" step="0.1" value={filters.amount} onChange={set('amount')} placeholder={t('Can invest (€ millions)')} aria-label={t('Can invest (€ millions)')} />
                <input value={filters.sector} onChange={set('sector')} placeholder={t('Sector, e.g. hotel')} aria-label={t('Sector')} />
                <input value={filters.region} onChange={set('region')} placeholder={t('Region, e.g. Spain')} aria-label={t('Region')} />
              </div>
            )}
          </div>

          <div className="feature-panel prospect-table-wrap">
            {pageItems.length ? (
              <table className="prospect-table">
                <thead>
                  <tr>
                    <th scope="col">{t('Fund')}</th>
                    <th scope="col">{t('Based in')}</th>
                    <th scope="col">{t('Can invest')}</th>
                    <th scope="col">{t('Categories')}</th>
                    <th scope="col">{t('Stage')}</th>
                    <th scope="col">{t('Check')}</th>
                    <th scope="col" className="num">{t('Score')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((item) => (
                    <tr key={item.prospect_id} className={selected === item.prospect_id ? 'selected' : ''} onClick={() => setSelected(item.prospect_id)}>
                      <td data-label={t('Fund')}>
                        <button type="button" className="prospect-name" onClick={(event) => { event.stopPropagation(); setSelected(item.prospect_id) }}>{item.firm_name}</button>
                        {item.priority && <span className={`prospect-priority prospect-priority-${item.priority}`} title={t(PRIORITY_LABELS[item.priority])}>{item.priority}</span>}
                        {(item.fund_type || item.activity || item.spaces?.length > 0) && (
                          <span className="prospect-sub">
                            <SpaceDots spaces={item.spaces} t={t} />
                            {item.fund_type && <small>{item.fund_type}</small>}
                            {item.activity && <small className={isActive(item.activity) ? 'prospect-active' : ''}>{isActive(item.activity) ? '● ' : ''}{item.activity}</small>}
                          </span>
                        )}
                      </td>
                      <td data-label={t('Based in')}>{item.location || '—'}</td>
                      <td data-label={t('Can invest')}>{item.ticket_text || <span className="vault-muted">{t('size unknown')}</span>}</td>
                      <td data-label={t('Categories')}>
                        <span className="prospect-tags">
                          {(item.categories || []).slice(0, 2).map((code) => <em key={code}>{t(SECTOR_LABELS[code] || code)}</em>)}
                          {(item.categories || []).length > 2 && <em>+{item.categories.length - 2}</em>}
                        </span>
                      </td>
                      <td data-label={t('Stage')} title={item.next_step || undefined}>
                        <span className={item.stage === 'OPTED_OUT' ? 'prospect-optout-label' : ''}>{t(STAGE_LABELS[item.stage])}</span>
                        {item.follow_up_on && !CLOSED_STAGES.includes(item.stage) && (
                          <small className={followUpDue(item) ? 'prospect-due' : 'prospect-date'}>{followUpDue(item) ? '⏰ ' : ''}{formatDay(item.follow_up_on)}</small>
                        )}
                        {item.next_step && <small className="prospect-next">→ {item.next_step}</small>}
                      </td>
                      <td data-label={t('Check')}>
                        <span className="prospect-pills">
                          <VerifyPill status={item.verification_status} t={t} />
                          {item.data_issues.length > 0 && <span className="vault-pill warn" title={item.data_issues.map((code) => t(ISSUE_LABELS[code] || code)).join(', ')}>⚠ {item.data_issues.length}</span>}
                          {item.verification_status === 'UNVERIFIED' && !item.data_issues.length && <span className="vault-muted">{t('Not verified')}</span>}
                        </span>
                      </td>
                      <td data-label={t('Score')} className="num"><span className={`vault-pill ${(item.match_score || 0) >= 60 ? 'ok' : ''}`}>{item.match_score ?? '—'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="vault-muted prospect-empty">{t('No funds match these filters.')}</p>
            )}

            {inSection.length > 0 && (
              <nav className="prospect-pager" aria-label={t('Pages')}>
                <span className="vault-muted">
                  {t('Showing {from}–{to} of {total}', { from: (current - 1) * pageSize + 1, to: Math.min(current * pageSize, inSection.length), total: inSection.length })}
                </span>
                <span className="prospect-pages">
                  <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)}>← {t('Previous')}</button>
                  {pageList(current, pages).map((n, index) => (n === '…'
                    ? <span key={`gap${index}`} className="prospect-gap">…</span>
                    : <button key={n} type="button" className={n === current ? 'active' : ''} aria-current={n === current ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>))}
                  <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)}>{t('Next')} →</button>
                </span>
                <label className="vault-muted">
                  {t('Per page')}{' '}
                  <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}>
                    {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
                  </select>
                </label>
              </nav>
            )}
          </div>
          </div>
          {liveOpen && <LivePanel t={t} space={space} version={version} onOpen={setSelected} onClose={() => setLiveOpen(false)} />}
          </div>

          {selected && (
            <div className="prospect-drawer" role="dialog" aria-modal="true" aria-label={t('Fund details')}>
              <button type="button" className="prospect-drawer-backdrop" aria-label={t('Close')} onClick={() => { setSelected(null); load() }} />
              <ProspectDetail key={selected} id={selected} t={t} setNotice={setNotice} onChanged={changed} onClose={() => { setSelected(null); load() }} />
            </div>
          )}
        </>
      )}
    </>
  )
}

/** Best-fit prospects for a deal room, with the reasons. */
export function RoomMatches({ room, t, onOpen }) {
  const [matches, setMatches] = useState(null)

  useEffect(() => {
    let live = true
    api.get(`/vault/rooms/${room.room_id}/matches`, { params: { limit: 15 } })
      .then((response) => live && setMatches(response.data?.data || []))
      .catch(() => live && setMatches([]))
    return () => { live = false }
  }, [room.room_id, room.target_amount_eur, room.location, room.keywords, room.sector])

  if (!matches) return <p className="vault-muted">{t('Loading…')}</p>
  if (!matches.length) return <p className="vault-muted">{t('No prospects yet. Import an investor list on the Prospects tab.')}</p>
  return (
    <ol className="prospect-matches">
      {matches.map((item) => (
        <li key={item.prospect_id}>
          <button type="button" onClick={() => onOpen(item.prospect_id)}>
            <span className="prospect-fit">{item.fit}</span>
            <span>
              <strong>{item.firm_name}</strong>
              <small>{[item.location, item.ticket_text, t(STAGE_LABELS[item.stage])].filter(Boolean).join(' · ')}</small>
              <span className="prospect-issues">
                {item.reasons.map((reason) => (
                  <span key={reason.code} className={`vault-pill ${['TICKET_OFF', 'TICKET_UNKNOWN'].includes(reason.code) ? 'warn' : 'ok'}`}>
                    {t(REASON_LABELS[reason.code] || reason.code)}{reason.words ? `: ${reason.words.join(', ')}` : ''}
                  </span>
                ))}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ol>
  )
}
