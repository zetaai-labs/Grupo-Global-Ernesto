import { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../../../../api/client'
import { dateLocale } from '../../../../../i18n'
import { money } from './prospectFormat'
import './Prospects.css'

const STAGE_LABELS = {
  NOT_CONTACTED: 'Not contacted',
  CONTACTED: 'Contacted',
  INTERESTED: 'Interested',
  NDA_SIGNED: 'NDA signed',
  IN_DEAL_ROOM: 'In deal room',
  NOT_INTERESTED: 'Not interested',
}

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

const SCORE_FILTERS = [0, 40, 50, 60, 70]
const EMPTY_FILTERS = { search: '', minScore: 0, stage: '', amount: '', sector: '', region: '', onlyIssues: false }

const ticketRange = (item) => {
  const low = money(item.ticket_min_eur)
  const high = money(item.ticket_max_eur)
  if (!low) return null
  return low === high ? low : `${low} – ${high}`
}

function IssuePills({ codes, t }) {
  return codes.map((code) => <span key={code} className="vault-pill warn">{t(ISSUE_LABELS[code] || code)}</span>)
}

function ImportPanel({ t, onDone, onCancel }) {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const send = async (selected, dryRun) => {
    const data = new FormData()
    if (dryRun) data.append('dry_run', 'true')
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

  const flagged = preview?.preview.filter((row) => row.data_issues.length) || []
  return (
    <div className="feature-panel prospect-import">
      <h3>{t('Import an investor list')}</h3>
      <p className="vault-muted">{t('Upload the Excel file from the investor-matching service (for example Gatsbie). It is checked first; nothing is saved until you confirm. Contact details are stored encrypted.')}</p>
      <label className="vault-upload">{busy && !preview ? t('Checking the file…') : t('Choose the Excel file (.xlsx or .csv)')}<input type="file" accept=".xlsx,.csv" onChange={check} disabled={busy} /></label>
      {error && <p className="prospect-error" role="alert">{t(error)}</p>}
      {preview && (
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
      if (response.data?.message) setNotice(response.data.message)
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
      setNotice('Copied.')
    } catch {
      setNotice('Copy failed. Select the text and copy it by hand.')
    }
  }

  return (
    <aside className="feature-panel vault-detail">
      <header><h2>{item.firm_name}</h2><button type="button" onClick={onClose} aria-label={t('Close')}>✕</button></header>
      <p className="prospect-issues">
        {item.match_score !== null && <span className="vault-pill ok">{t('Match score')} {item.match_score}{item.quick_score ? ` (${t('quick')})` : ''}</span>}
        {item.verdict && <span className="vault-pill">{t(item.verdict)}</span>}
        <IssuePills codes={item.data_issues} t={t} />
      </p>
      <label className="prospect-stage">{t('Stage')}
        <select value={item.stage} onChange={(e) => act(() => api.patch(`/vault/prospects/${item.prospect_id}`, { stage: e.target.value }), load)}>
          {Object.entries(STAGE_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
        </select>
      </label>
      <dl className="vault-facts">
        {[['Location', item.location], ['Investment size', [item.ticket_text, ticketRange(item) && `(≈ ${ticketRange(item)})`].filter(Boolean).join(' ')],
          ['Stages', item.stages], ['Sectors', item.sectors], ['Regions', item.target_locations]].map(([label, value]) => (
          <div key={label}><dt>{t(label)}</dt><dd>{value || '—'}</dd></div>
        ))}
        <div><dt>{t('Website')}</dt><dd>{item.website ? <a href={/^https?:\/\//i.test(item.website) ? item.website : `https://${item.website}`} target="_blank" rel="noopener noreferrer">{item.website}</a> : '—'}</dd></div>
      </dl>
      {item.why_match && <><h3>{t('Why it fits')}</h3><p className="vault-notes">{item.why_match}</p></>}
      {(item.description || item.thesis || item.portfolio) && (
        <details className="prospect-more">
          <summary>{t('More about this fund')}</summary>
          {item.description && <p>{item.description}</p>}
          {item.thesis && <p><strong>{t('Investment thesis')}:</strong> {item.thesis}</p>}
          {item.portfolio && <p><strong>{t('Portfolio')}:</strong> {item.portfolio}</p>}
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
      {item.draft_outreach && (
        <details className="prospect-more">
          <summary>{t('Ready-made first email')}</summary>
          <pre className="prospect-draft">{item.draft_outreach}</pre>
          <button type="button" onClick={copyDraft}>{t('Copy')}</button>
          <p className="vault-muted">{t('Check the email address and send it yourself, one fund at a time. No mass emails.')}</p>
        </details>
      )}

      <h3>{t('Notes')} 🔒</h3>
      <form className="prospect-note" onSubmit={(e) => { e.preventDefault(); act(() => api.post(`/vault/prospects/${item.prospect_id}/notes`, { body: note }), () => { setNote(''); load() }) }}>
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows="2" placeholder={t('e.g. Called on 5 Dec, wants the hotel figures')} required maxLength={4000} />
        <button type="submit">{t('Save note')}</button>
      </form>
      <ol className="vault-log">
        {item.notes.map((entry) => <li key={entry.note_id}><span className="mono">{new Date(entry.created_at).toLocaleString(dateLocale())}</span><strong>{entry.body}</strong><small>{entry.author || '—'}</small></li>)}
      </ol>

      <h3>{t('Investor record')}</h3>
      {item.investor_id
        ? <p className="vault-muted">✓ {t('This fund has an investor record. Give it deal-room access from the Deal rooms tab.')}</p>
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

  const load = useCallback(async () => {
    try {
      const data = (await api.get('/vault/prospects')).data?.data || []
      setItems(data)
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

  const shown = useMemo(() => {
    const has = (value, word) => !word || String(value || '').toLowerCase().includes(word.trim().toLowerCase())
    const amount = Number(filters.amount) * 1e6
    return items.filter((item) => (
      has([item.firm_name, item.location, item.sectors].join(' '), filters.search)
      && (item.match_score || 0) >= filters.minScore
      && (!filters.stage || item.stage === filters.stage)
      && has(item.sectors, filters.sector)
      && has([item.target_locations, item.location].join(' '), filters.region)
      && (!filters.onlyIssues || item.data_issues.length > 0)
      && (!amount || (item.ticket_min_eur && amount >= item.ticket_min_eur && amount <= (item.ticket_max_eur || item.ticket_min_eur)))
    ))
  }, [items, filters])

  const set = (key) => (event) => setFilters({ ...filters, [key]: event.target.type === 'checkbox' ? event.target.checked : event.target.value })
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
        <ImportPanel t={t} onCancel={() => setImporting(false)} onDone={async (result) => {
          setImporting(false)
          setNotice(`${t('Imported')}: ${result.inserted} ${t('new')}, ${result.updated} ${t('updated')}.`)
          await load()
        }} />
      )}

      {items.length > 0 && (
        <div className="feature-panel prospect-filters" role="search">
          <input value={filters.search} onChange={set('search')} placeholder={t('Search name, city or sector')} aria-label={t('Search')} />
          <select value={filters.minScore} onChange={(e) => setFilters({ ...filters, minScore: Number(e.target.value) })} aria-label={t('Match score')}>
            {SCORE_FILTERS.map((score) => <option key={score} value={score}>{score ? `${t('Score')} ${score}+` : t('Any score')}</option>)}
          </select>
          <select value={filters.stage} onChange={set('stage')} aria-label={t('Stage')}>
            <option value="">{t('All stages')}</option>
            {Object.entries(STAGE_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
          </select>
          <input type="number" min="0" step="0.1" value={filters.amount} onChange={set('amount')} placeholder={t('Can invest (€ millions)')} aria-label={t('Can invest (€ millions)')} />
          <input value={filters.sector} onChange={set('sector')} placeholder={t('Sector, e.g. hotel')} aria-label={t('Sector')} />
          <input value={filters.region} onChange={set('region')} placeholder={t('Region, e.g. Spain')} aria-label={t('Region')} />
          <label className="vault-check"><input type="checkbox" checked={filters.onlyIssues} onChange={set('onlyIssues')} /> {t('Only ones that need checking')}</label>
          <span className="vault-muted">{t('Showing')} {shown.length} / {items.length}</span>
          <button type="button" onClick={() => setFilters(EMPTY_FILTERS)}>{t('Clear filters')}</button>
        </div>
      )}

      {items.length > 0 && (
        <div className="vault-layout">
          <div className="feature-panel vault-list">
            {shown.map((item) => (
              <button type="button" key={item.prospect_id} className={`vault-row ${selected === item.prospect_id ? 'selected' : ''}`} onClick={() => setSelected(item.prospect_id)}>
                <span>
                  <strong>{item.firm_name}</strong>
                  <small>{[item.location, item.ticket_text || t('size unknown'), t(STAGE_LABELS[item.stage])].filter(Boolean).join(' · ')}</small>
                </span>
                <span className="prospect-pills">
                  {item.data_issues.length > 0 && <span className="vault-pill warn" title={item.data_issues.map((code) => t(ISSUE_LABELS[code] || code)).join(', ')}>⚠ {item.data_issues.length}</span>}
                  <span className={`vault-pill ${(item.match_score || 0) >= 60 ? 'ok' : ''}`}>{item.match_score ?? '—'}</span>
                </span>
              </button>
            ))}
            {!shown.length && <p className="vault-muted">{t('No funds match these filters.')}</p>}
          </div>
          {selected && <ProspectDetail key={selected} id={selected} t={t} setNotice={setNotice} onChanged={changed} onClose={() => { setSelected(null); load() }} />}
        </div>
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
