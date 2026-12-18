import { useCallback, useEffect, useState } from 'react'
import api from '../../../../api/client'
import { useT, dateLocale } from '../../../../i18n'
import { translateServer } from '../../../../i18n/serverMessages'
import './Gasbit.css'

const when = (value) => (value ? new Date(value).toLocaleString(dateLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : '—')
const STATUS_LABELS = { PENDING: 'Waiting for approval', APPROVED: 'Has access', DENIED: 'Refused', REVOKED: 'Access removed' }
const LOG_STEP = 25

/** Opens Gatsbie in a new tab. The tab is opened on the click itself so browsers do not block it. */
async function enterGasbit(setNotice, onDone) {
  const tab = window.open('about:blank', '_blank')
  try {
    const { url } = (await api.post('/gasbit/open')).data.data
    if (tab) {
      tab.opener = null
      tab.location.href = url
    } else {
      window.location.assign(url)
    }
    onDone?.()
  } catch (error) {
    tab?.close()
    setNotice(error.response?.data?.message || 'Gatsbie could not be opened.')
  }
}

function MemberView({ me, t, setNotice, reload }) {
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const status = me.status

  const ask = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      setNotice((await api.post('/gasbit/request', { reason })).data.message, true)
      setReason('')
      await reload()
    } catch (error) {
      setNotice(error.response?.data?.message || 'The request could not be sent.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="gasbit-card feature-panel">
      <ol className="gasbit-steps" aria-label={t('How it works')}>
        <li className={status !== 'NONE' ? 'done' : 'now'}>{t('Ask for access')}</li>
        <li className={status === 'APPROVED' ? 'done' : status === 'PENDING' ? 'now' : ''}>{t('Grupo Global approves')}</li>
        <li className={status === 'APPROVED' ? 'now' : ''}>{t('Enter Gatsbie from here')}</li>
      </ol>

      {status === 'APPROVED' && (
        <div className="gasbit-state ok">
          <h2>{t('You have access to Gatsbie')}</h2>
          <p>{t('Always enter Gatsbie from this page. Each entry is recorded for Grupo Global.')}</p>
          <button type="button" className="primary-action gasbit-open" disabled={!me.available} onClick={() => enterGasbit(setNotice, reload)}>
            {t('Open Grupo Global Gatsbie')} ↗
          </button>
          {me.access && <p className="gasbit-muted">{t('Your entries')}: {me.access.visits} · {t('Last entry')}: {when(me.access.last_visit)}</p>}
        </div>
      )}

      {status === 'PENDING' && (
        <div className="gasbit-state wait">
          <h2>{t('Your request is waiting for approval')}</h2>
          <p>{t('Sent on {date}. You will get a notification when Grupo Global decides.', { date: when(me.access?.created_at) })}</p>
        </div>
      )}

      {(status === 'NONE' || status === 'DENIED' || status === 'REVOKED') && (
        <form className="gasbit-state" onSubmit={ask}>
          {status !== 'NONE' && (
            <p className="gasbit-warn">
              {t(STATUS_LABELS[status])}{me.access?.decision_note ? `: ${me.access.decision_note}` : ''}
            </p>
          )}
          <h2>{t('Ask for access to Gatsbie')}</h2>
          <label htmlFor="gasbit-reason">{t('Why do you want to join? (for example: the sector or investors you are looking for)')}</label>
          <textarea id="gasbit-reason" rows={3} maxLength={500} required value={reason} onChange={(e) => setReason(e.target.value)} />
          <button type="submit" className="primary-action" disabled={busy || reason.trim().length < 3}>{busy ? t('Sending…') : t('Send request')}</button>
        </form>
      )}
    </div>
  )
}

function Decide({ person, t, act }) {
  const [note, setNote] = useState('')
  const decide = (status) => act(() => api.patch(`/gasbit/admin/${person.user_id}`, { status, note: note.trim() || undefined }))
  return (
    <div className="gasbit-decide">
      <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder={t('Note (needed to refuse)')} aria-label={t('Note')} />
      {person.status !== 'APPROVED' && <button type="button" className="ok" onClick={() => decide('APPROVED')}>✓ {t('Approve')}</button>}
      {person.status === 'PENDING' && <button type="button" onClick={() => decide('DENIED')} disabled={!note.trim()}>{t('Refuse')}</button>}
      {person.status === 'APPROVED' && <button type="button" onClick={() => decide('REVOKED')}>{t('Remove access')}</button>}
    </div>
  )
}

function AdminView({ t, setNotice }) {
  const [data, setData] = useState(null)
  const [tab, setTab] = useState('PENDING')
  const [logShown, setLogShown] = useState(LOG_STEP)

  const load = useCallback(async () => {
    try {
      setData((await api.get('/gasbit/admin')).data.data)
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not load Gatsbie access.')
    }
  }, [setNotice])
  useEffect(() => { load() }, [load])

  const act = async (request) => {
    try {
      setNotice((await request()).data.message, true)
      await load()
    } catch (error) {
      setNotice(error.response?.data?.message || 'The action could not be completed.')
    }
  }

  if (!data) return <p className="gasbit-muted">{t('Loading…')}</p>
  const groups = {
    PENDING: data.people.filter((p) => p.status === 'PENDING'),
    APPROVED: data.people.filter((p) => p.status === 'APPROVED'),
    CLOSED: data.people.filter((p) => p.status === 'DENIED' || p.status === 'REVOKED'),
  }
  const tabs = [
    ['PENDING', 'Waiting for approval', groups.PENDING.length],
    ['APPROVED', 'Members with access', groups.APPROVED.length],
    ['CLOSED', 'Refused or removed', groups.CLOSED.length],
    ['LOG', 'Entry log', data.visits.length],
  ]

  return (
    <>
      <div className="gasbit-tiles">
        <div><strong>{groups.APPROVED.length}</strong><span>{t('Members with access')}</span></div>
        <div><strong>{groups.PENDING.length}</strong><span>{t('Waiting for approval')}</span></div>
        <div><strong>{data.totals.last_30_days}</strong><span>{t('Entries in the last 30 days')}</span></div>
        <div><strong>{data.totals.people_30_days}</strong><span>{t('People who entered (30 days)')}</span></div>
      </div>

      <div className="gasbit-admin-bar">
        <div className="gasbit-sections" role="tablist" aria-label={t('Sections')}>
          {tabs.map(([key, label, count]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
              {t(label)} <b>{count}</b>
            </button>
          ))}
        </div>
        <button type="button" className="primary-action" disabled={!data.url} onClick={() => enterGasbit(setNotice, load)}>{t('Open Grupo Global Gatsbie')} ↗</button>
      </div>

      <div className="feature-panel gasbit-table-wrap">
        {tab === 'LOG' ? (
          data.visits.length ? (
            <>
              <table className="gasbit-table">
                <thead><tr><th scope="col">{t('When')}</th><th scope="col">{t('Person')}</th><th scope="col">{t('Role')}</th><th scope="col">{t('IP address')}</th></tr></thead>
                <tbody>
                  {data.visits.slice(0, logShown).map((visit, index) => (
                    <tr key={`${visit.created_at}-${index}`}>
                      <td>{when(visit.created_at)}</td>
                      <td><strong>{visit.name || '—'}</strong><small>{visit.email}</small></td>
                      <td>{visit.role ? t(visit.role) : '—'}</td>
                      <td className="gasbit-mono">{visit.ip || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {logShown < data.visits.length && <button type="button" className="gasbit-more" onClick={() => setLogShown((n) => n + LOG_STEP)}>{t('Show more')}</button>}
            </>
          ) : <p className="gasbit-empty">{t('Nobody has entered Gatsbie yet.')}</p>
        ) : groups[tab].length ? (
          <table className="gasbit-table">
            <thead>
              <tr>
                <th scope="col">{t('Person')}</th>
                <th scope="col">{t('Company')}</th>
                <th scope="col">{t('Why')}</th>
                <th scope="col">{t('Entries')}</th>
                <th scope="col">{tab === 'PENDING' ? t('Asked on') : t('Decided')}</th>
                <th scope="col">{t('Decision')}</th>
              </tr>
            </thead>
            <tbody>
              {groups[tab].map((person) => (
                <tr key={person.user_id}>
                  <td><strong>{person.name}</strong><small>{person.email} · {t(person.role)}</small></td>
                  <td>{person.organization || '—'}</td>
                  <td className="gasbit-reason">{person.reason || '—'}{person.decision_note && <small>{t('Note')}: {person.decision_note}</small>}</td>
                  <td>{person.visits}{person.last_visit && <small>{when(person.last_visit)}</small>}</td>
                  <td>{when(tab === 'PENDING' ? person.created_at : person.decided_at)}{person.decided_by_name && tab !== 'PENDING' && <small>{person.decided_by_name}</small>}</td>
                  <td><Decide key={person.status} person={person} t={t} act={act} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="gasbit-empty">{t('Nothing here.')}</p>}
      </div>
    </>
  )
}

/** Grupo Global Gatsbie: the controlled way from the Intranet/Extranet into Gatsbie. */
export default function Gasbit() {
  const t = useT()
  const [me, setMe] = useState(null)
  // { text, ok }: a success shows in green, a problem in red.
  const [notice, setNoticeState] = useState(null)
  const setNotice = useCallback((text, ok = false) => setNoticeState(text ? { text, ok } : null), [])

  const reload = useCallback(async () => {
    try {
      setMe((await api.get('/gasbit/me')).data.data)
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not load Gatsbie.')
    }
  }, [setNotice])
  useEffect(() => { reload() }, [reload])

  return (
    <section className="feature-page gasbit-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('PARTNER NETWORK')}</div>
          <h1>{t('Grupo Global Gatsbie')}</h1>
          <p>{t('Investor and business matching with Gatsbie. You enter Gatsbie only through this platform: Grupo Global approves who joins and records each entry.')}</p>
        </div>
      </div>

      {notice && <div className={`cloud-notice${notice.ok ? ' gasbit-notice-ok' : ''}`} role="status"><span>{translateServer(notice.text)}</span><button type="button" onClick={() => setNotice('')} aria-label={t('Close')}>✕</button></div>}
      {me && !me.available && <div className="cloud-notice" role="note"><span>{t('The Gatsbie link is not set up yet.')}</span></div>}

      {!me ? <p className="gasbit-muted">{t('Loading…')}</p> : me.is_admin
        ? <AdminView t={t} setNotice={setNotice} />
        : <MemberView me={me} t={t} setNotice={setNotice} reload={reload} />}

      <p className="gasbit-muted gasbit-foot">{t('Grupo Global sees who enters Gatsbie and when. Activity inside Gatsbie itself stays with Gatsbie.')}</p>
    </section>
  )
}
