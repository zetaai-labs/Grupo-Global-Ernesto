import { useCallback, useEffect, useState } from 'react'
import api from '../../../../../api/client'
import { useT, dateLocale } from '../../../../../i18n'
import './InvestorVault.css'
import ProspectsTab, { RoomMatches } from './ProspectsTab'
import { money } from './prospectFormat'
import { translateServer } from '../../../../../i18n/serverMessages'
import { SECTOR_LABELS } from '../../../Shared/sectors'

// Vault access log entries in words (the server stores a code for each action).
const ACCESS_LABELS = {
  ADD_PROSPECT_NOTE: 'Added a note to a prospect',
  CREATE_INVESTOR: 'Created the investor record',
  CREATE_ROOM: 'Created a deal room',
  DELETE_PROSPECT: 'Deleted a prospect',
  DOWNLOAD_DOCUMENT: 'Downloaded a document',
  GRANT_ROOM: 'Gave access to a deal room',
  IMPORT_PROSPECTS: 'Imported an investor list',
  IMPORT_PROSPECT_PLAN: 'Imported a follow-up plan',
  LIST_INVESTORS: 'Opened the investor list',
  LIST_PROSPECTS: 'Opened the prospect list',
  LIST_PROSPECT_EVENTS: 'Opened the live panel',
  LIST_ROOMS: 'Opened the deal rooms',
  OPEN_ROOM: 'Opened a deal room',
  PREVIEW_PROSPECT_IMPORT: 'Previewed an investor list',
  PREVIEW_PROSPECT_PLAN: 'Previewed a follow-up plan',
  RANK_PROSPECTS: 'Ranked prospects for a room',
  REVOKE_ROOM: 'Removed access to a deal room',
  UPDATE_INVESTOR: 'Updated the investor record',
  UPDATE_PROSPECT: 'Updated a prospect',
  UPDATE_ROOM: 'Updated a deal room',
  UPLOAD_DOCUMENT: 'Uploaded a document',
  VIEW_INVESTOR: 'Viewed the investor record',
  VIEW_OWN_PROFILE: 'Viewed their own profile',
  VIEW_PROSPECT: 'Viewed a prospect',
}

const TICKETS = ['EUR 100K-500K', 'EUR 500K-1M', 'EUR 1M-5M', 'EUR 5M+']
const EMPTY_INVESTOR = { org_id: '', investment_ticket_range: 'EUR 1M-5M', sector_focus: [], nda_signed: false, full_name: '', email: '', phone: '', nationality: '', bank_name: '', iban: '', notes: '' }
const EMPTY_ROOM = { title: '', summary: '', sector: 'REAL_ESTATE', ticket_range: '', target_amount_eur: '', location: '', keywords: '' }
const roomFacts = (form) => ({ target_amount_eur: form.target_amount_eur ? Number(form.target_amount_eur) : null, location: form.location || null, keywords: form.keywords || null })

/** Super Administrator console for the Confidential Investor Vault (Schema Document §4.4). */
function InvestorVault() {
  const t = useT()
  const [tab, setTab] = useState('investors')
  const [investors, setInvestors] = useState([])
  const [rooms, setRooms] = useState([])
  const [investorOrgs, setInvestorOrgs] = useState([])
  const [selected, setSelected] = useState(null)
  const [room, setRoom] = useState(null)
  const [form, setForm] = useState(EMPTY_INVESTOR)
  const [roomForm, setRoomForm] = useState(EMPTY_ROOM)
  const [showForm, setShowForm] = useState(false)
  const [notice, setNotice] = useState('')
  const [prospectCount, setProspectCount] = useState(null)
  const [focusProspect, setFocusProspect] = useState(null)
  const [facts, setFacts] = useState(EMPTY_ROOM)
  const clearFocus = useCallback(() => setFocusProspect(null), [])

  const load = useCallback(async () => {
    try {
      const [inv, rms] = await Promise.all([api.get('/vault/investors'), api.get('/vault/rooms')])
      setInvestors(inv.data?.data || [])
      setRooms(rms.data?.data || [])
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not open the vault.')
    }
  }, [])

  useEffect(() => {
    load()
    // Show the prospects count on its tab straight away, and open that tab while there are no investors yet.
    Promise.all([api.get('/vault/prospects'), api.get('/vault/investors')])
      .then(([prospects, investorList]) => {
        const count = (prospects.data?.data || []).length
        setProspectCount(count)
        if (count > 0 && !(investorList.data?.data || []).length) setTab((current) => (current === 'investors' ? 'prospects' : current))
      })
      .catch(() => {})
    api.get('/organizations', { params: { type: 'INVESTOR', status: 'VERIFIED' } })
      .then((response) => setInvestorOrgs(response.data?.data || []))
      .catch(() => {})
  }, [load])

  const call = async (request, message) => {
    try {
      const response = await request()
      setNotice(response.data?.message || message)
      await load()
      return response
    } catch (error) {
      setNotice(error.response?.data?.message || 'The action could not be completed.')
      return null
    }
  }

  const openInvestor = async (id) => {
    try {
      setSelected((await api.get(`/vault/investors/${id}`)).data?.data)
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not open this record.')
    }
  }

  const openRoom = async (id) => {
    try {
      const data = (await api.get(`/vault/rooms/${id}`)).data?.data
      setRoom(data)
      setFacts({ ...EMPTY_ROOM, target_amount_eur: data?.target_amount_eur ? String(Number(data.target_amount_eur)) : '', location: data?.location || '', keywords: data?.keywords || '' })
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not open this deal room.')
    }
  }

  const toggleSector = (code) => setForm((current) => ({
    ...current,
    sector_focus: current.sector_focus.includes(code) ? current.sector_focus.filter((item) => item !== code) : [...current.sector_focus, code],
  }))

  const createInvestor = async (event) => {
    event.preventDefault()
    if (!form.sector_focus.length) return setNotice(t('Choose at least one sector.'))
    const { org_id: orgId, investment_ticket_range: ticket, sector_focus: sectors, nda_signed: nda, ...profile } = form
    const response = await call(() => api.post('/vault/investors', {
      org_id: orgId || null, investment_ticket_range: ticket, sector_focus: sectors, nda_signed: nda,
      profile: Object.fromEntries(Object.entries(profile).map(([key, value]) => [key, value || null])),
    }), t('Investor record created (encrypted).'))
    if (response) {
      setForm(EMPTY_INVESTOR)
      setShowForm(false)
    }
    return undefined
  }

  const createRoom = async (event) => {
    event.preventDefault()
    const response = await call(() => api.post('/vault/rooms', { ...roomForm, ...roomFacts(roomForm), ticket_range: roomForm.ticket_range || null, summary: roomForm.summary || null }), t('Deal room created.'))
    if (response) {
      setRoomForm(EMPTY_ROOM)
      setShowForm(false)
      openRoom(response.data.data.room_id)
    }
  }

  const uploadDoc = async (event) => {
    const file = event.target.files?.[0]
    if (!file || !room) return
    const data = new FormData()
    data.append('file', file)
    await call(() => api.post(`/vault/rooms/${room.room_id}/documents`, data, { headers: { 'Content-Type': 'multipart/form-data' } }), t('Document uploaded (encrypted).'))
    event.target.value = ''
    openRoom(room.room_id)
  }

  const saveFacts = async (event) => {
    event.preventDefault()
    await call(() => api.patch(`/vault/rooms/${room.room_id}`, roomFacts(facts)), t('Deal room updated.'))
    openRoom(room.room_id)
  }

  const openProspect = (id) => {
    setFocusProspect(id)
    setTab('prospects')
    setShowForm(false)
  }

  const roomInvestors = (roomId) => rooms.find((item) => item.room_id === roomId)?.investors || []

  return (
    <section className="feature-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('CONFIDENTIAL · LEVEL 0-S')}</div>
          <h1>{t('Investor Vault')}</h1>
          <p>{t('Isolated, separately encrypted investor records and tier-1 deal rooms. Every access is logged.')}</p>
        </div>
        {tab !== 'prospects' && (
          <button type="button" className="primary-action" onClick={() => setShowForm((value) => !value)}>
            ＋ {tab === 'investors' ? t('New investor') : t('New deal room')}
          </button>
        )}
      </div>

      <div className="vault-banner" role="note">
        🔒 {t('You are inside the Investor Vault. Views, downloads and changes are recorded in each investor’s access log and the audit trail.')}
      </div>

      {notice && <div className="cloud-notice vault-notice" role="status"><span>{translateServer(notice)}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss">✕</button></div>}

      <div className="vault-tabs" role="tablist">
        {[['investors', `${t('Investors')} (${investors.length})`], ['prospects', `${t('Prospects')}${prospectCount === null ? '' : ` (${prospectCount})`}`], ['rooms', `${t('Deal rooms')} (${rooms.length})`]].map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => { setTab(key); setShowForm(false) }}>{label}</button>
        ))}
      </div>

      {showForm && tab === 'investors' && (
        <form className="feature-panel vault-form" onSubmit={createInvestor}>
          <h3>{t('New investor (stored encrypted)')}</h3>
          <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder={t('Full name / fund name')} required />
          <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t('Email')} required />
          <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={t('Phone')} />
          <input value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} placeholder={t('Nationality / jurisdiction')} />
          <input value={form.bank_name} onChange={(e) => setForm({ ...form, bank_name: e.target.value })} placeholder={t('Bank')} />
          <input value={form.iban} onChange={(e) => setForm({ ...form, iban: e.target.value })} placeholder="IBAN" />
          <select value={form.investment_ticket_range} onChange={(e) => setForm({ ...form, investment_ticket_range: e.target.value })} aria-label={t('Ticket size')}>
            {TICKETS.map((ticket) => <option key={ticket} value={ticket}>{ticket}</option>)}
          </select>
          <select value={form.org_id} onChange={(e) => setForm({ ...form, org_id: e.target.value })} aria-label={t('Investor organisation')}>
            <option value="">{t('Not linked to a platform organisation')}</option>
            {investorOrgs.map((org) => <option key={org.org_id} value={org.org_id}>{org.legal_name}</option>)}
          </select>
          <fieldset className="vault-sectors">
            <legend>{t('Sector focus')}</legend>
            {Object.entries(SECTOR_LABELS).map(([code, label]) => (
              <label key={code}><input type="checkbox" checked={form.sector_focus.includes(code)} onChange={() => toggleSector(code)} /> {t(label)}</label>
            ))}
          </fieldset>
          <label className="vault-check"><input type="checkbox" checked={form.nda_signed} onChange={(e) => setForm({ ...form, nda_signed: e.target.checked })} /> {t('NDA signed (paper/e-signature)')}</label>
          <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('Confidential notes')} rows="2" />
          <div className="vault-actions"><button type="submit" className="primary-action">{t('Save encrypted')}</button><button type="button" onClick={() => setShowForm(false)}>{t('Cancel')}</button></div>
        </form>
      )}

      {showForm && tab === 'rooms' && (
        <form className="feature-panel vault-form" onSubmit={createRoom}>
          <h3>{t('New deal room')}</h3>
          <input value={roomForm.title} onChange={(e) => setRoomForm({ ...roomForm, title: e.target.value })} placeholder={t('Deal title')} required />
          <select value={roomForm.sector} onChange={(e) => setRoomForm({ ...roomForm, sector: e.target.value })} aria-label={t('Sector')}>
            {Object.entries(SECTOR_LABELS).map(([code, label]) => <option key={code} value={code}>{t(label)}</option>)}
          </select>
          <select value={roomForm.ticket_range} onChange={(e) => setRoomForm({ ...roomForm, ticket_range: e.target.value })} aria-label={t('Ticket size')}>
            <option value="">{t('Any ticket size')}</option>
            {TICKETS.map((ticket) => <option key={ticket} value={ticket}>{ticket}</option>)}
          </select>
          <input type="number" min="0" step="1000" value={roomForm.target_amount_eur} onChange={(e) => setRoomForm({ ...roomForm, target_amount_eur: e.target.value })} placeholder={t('Amount to raise (€)')} aria-label={t('Amount to raise (€)')} />
          <input value={roomForm.location} onChange={(e) => setRoomForm({ ...roomForm, location: e.target.value })} placeholder={t('Where, e.g. Spain, Europe')} aria-label={t('Where')} />
          <input value={roomForm.keywords} onChange={(e) => setRoomForm({ ...roomForm, keywords: e.target.value })} placeholder={t('Keywords, e.g. hotel, hospitality')} aria-label={t('Keywords')} />
          <textarea value={roomForm.summary} onChange={(e) => setRoomForm({ ...roomForm, summary: e.target.value })} placeholder={t('Investment summary')} rows="3" />
          <div className="vault-actions"><button type="submit" className="primary-action">{t('Create room')}</button><button type="button" onClick={() => setShowForm(false)}>{t('Cancel')}</button></div>
        </form>
      )}

      {tab === 'investors' && (
        <div className="vault-layout">
          <div className="feature-panel vault-list">
            {investors.map((inv) => (
              <button type="button" key={inv.investor_id} className={`vault-row ${selected?.investor_id === inv.investor_id ? 'selected' : ''}`} onClick={() => openInvestor(inv.investor_id)}>
                <span><strong>{inv.profile?.full_name || t('Encrypted record')}</strong><small>{inv.organization || t('No platform organisation')} · {inv.investment_ticket_range}</small></span>
                <span className={`vault-pill ${inv.nda_signed ? 'ok' : 'warn'}`}>{inv.nda_signed ? t("NDA ✓") : t('NDA pending')}</span>
              </button>
            ))}
            {!investors.length && <div className="feature-empty-state"><div className="empty-icon">🔒</div><h3>{t('No investor records')}</h3></div>}
          </div>
          {selected && (
            <aside className="feature-panel vault-detail">
              <header><h2>{selected.profile?.full_name}</h2><button type="button" onClick={() => setSelected(null)} aria-label={t('Close')}>✕</button></header>
              <dl className="vault-facts">
                {[['Email', selected.profile?.email], ['Phone', selected.profile?.phone], ['Jurisdiction', selected.profile?.nationality], ['Bank', selected.profile?.bank_name], ['IBAN', selected.profile?.iban],
                  ['Ticket', selected.investment_ticket_range], ['Sectors', selected.sector_focus.map((code) => t(SECTOR_LABELS[code])).join(', ')], ['Deal rooms', selected.rooms]].map(([label, value]) => (
                  <div key={label}><dt>{t(label)}</dt><dd className={label === 'IBAN' ? 'mono' : ''}>{value || '—'}</dd></div>
                ))}
              </dl>
              {selected.profile?.notes && <p className="vault-notes">{selected.profile.notes}</p>}
              <label className="vault-link-org">{t('Company on the Extranet')}
                <select value={selected.org_id || ''} onChange={(e) => call(() => api.patch(`/vault/investors/${selected.investor_id}`, { org_id: e.target.value || null }), t('Saved.')).then(() => openInvestor(selected.investor_id))}>
                  <option value="">{t('Not linked yet')}</option>
                  {investorOrgs.map((org) => <option key={org.org_id} value={org.org_id}>{org.legal_name}</option>)}
                </select>
              </label>
              {!selected.org_id && (
                <p className="vault-muted">{t('Not linked: this investor cannot see its deal rooms on the Extranet yet. When its company has registered and been approved, choose it here.')}</p>
              )}
              <label className="vault-check">
                <input type="checkbox" checked={selected.nda_signed} onChange={(e) => call(() => api.patch(`/vault/investors/${selected.investor_id}`, { nda_signed: e.target.checked }), t('NDA status updated.')).then(() => openInvestor(selected.investor_id))} />
                {t('NDA signed')}
              </label>
              <h3>{t('Access log')}</h3>
              <ol className="vault-log">
                {selected.access_audit_log.map((entry, index) => (
                  <li key={`${entry.at}-${index}`}><span className="mono">{new Date(entry.at).toLocaleString(dateLocale())}</span><strong>{t(ACCESS_LABELS[entry.action] || entry.action)}</strong><small>{entry.role || '—'} · {entry.ip}</small></li>
                ))}
              </ol>
            </aside>
          )}
        </div>
      )}

      {tab === 'prospects' && (
        <ProspectsTab t={t} setNotice={setNotice} focusId={focusProspect} onFocusDone={clearFocus} onChanged={load} onCount={setProspectCount} />
      )}

      {tab === 'rooms' && (
        <div className="vault-layout">
          <div className="feature-panel vault-list">
            {rooms.map((item) => (
              <button type="button" key={item.room_id} className={`vault-row ${room?.room_id === item.room_id ? 'selected' : ''}`} onClick={() => openRoom(item.room_id)}>
                <span><strong>{item.title}</strong><small>{[t(SECTOR_LABELS[item.sector]), money(item.target_amount_eur) || item.ticket_range || t('any ticket'), item.location, `${item.documents} ${t('documents')}`].filter(Boolean).join(' · ')}</small></span>
                <span className="vault-pill">{item.investors.length} {t('investors')}</span>
              </button>
            ))}
            {!rooms.length && <div className="feature-empty-state"><div className="empty-icon">🗄</div><h3>{t('No deal rooms')}</h3></div>}
          </div>
          {room && (
            <aside className="feature-panel vault-detail">
              <header><h2>{room.title}</h2><button type="button" onClick={() => setRoom(null)} aria-label={t('Close')}>✕</button></header>
              {room.summary && <p className="vault-notes">{room.summary}</p>}
              <form className="vault-form room-facts" onSubmit={saveFacts}>
                <h3>{t('Project facts (used to find the best investors)')}</h3>
                <input type="number" min="0" step="1000" value={facts.target_amount_eur} onChange={(e) => setFacts({ ...facts, target_amount_eur: e.target.value })} placeholder={t('Amount to raise (€)')} aria-label={t('Amount to raise (€)')} />
                <input value={facts.location} onChange={(e) => setFacts({ ...facts, location: e.target.value })} placeholder={t('Where, e.g. Spain, Europe')} aria-label={t('Where')} />
                <input value={facts.keywords} onChange={(e) => setFacts({ ...facts, keywords: e.target.value })} placeholder={t('Keywords, e.g. hotel, hospitality')} aria-label={t('Keywords')} />
                <div className="vault-actions"><button type="submit">{t('Save')}</button></div>
              </form>
              <h3>{t('Best-fit investors')}</h3>
              <p className="vault-muted">{t('Ranked from the Prospects list: match score, sector, investment size and region. Click one to open it.')}</p>
              <RoomMatches room={room} t={t} onOpen={openProspect} />
              <h3>{t('Documents')}</h3>
              <ul className="vault-docs">
                {room.documents.map((doc) => <li key={doc.document_id}>{doc.original_name}<small>{Math.round(doc.size_bytes / 1024)} KB</small></li>)}
                {!room.documents.length && <li className="vault-muted">{t('No documents yet.')}</li>}
              </ul>
              <label className="vault-upload">{t('Upload document (encrypted)')}<input type="file" onChange={uploadDoc} /></label>
              <h3>{t('Investors with access')}</h3>
              <ul className="vault-docs">
                {roomInvestors(room.room_id).map((id) => {
                  const inv = investors.find((item) => item.investor_id === id)
                  return (
                    <li key={id}>{inv?.profile?.full_name || id}
                      <button type="button" onClick={() => call(() => api.delete(`/vault/rooms/${room.room_id}/access/${id}`), t('Access revoked.'))}>{t('Revoke')}</button>
                    </li>
                  )
                })}
              </ul>
              <select value="" aria-label={t('Grant access')} onChange={(e) => e.target.value && call(() => api.post(`/vault/rooms/${room.room_id}/access`, { investor_id: e.target.value }), t('Access granted.'))}>
                <option value="">{t('Grant access to investor…')}</option>
                {investors.filter((inv) => !roomInvestors(room.room_id).includes(inv.investor_id)).map((inv) => <option key={inv.investor_id} value={inv.investor_id}>{inv.profile?.full_name}</option>)}
              </select>
            </aside>
          )}
        </div>
      )}
    </section>
  )
}

export default InvestorVault
