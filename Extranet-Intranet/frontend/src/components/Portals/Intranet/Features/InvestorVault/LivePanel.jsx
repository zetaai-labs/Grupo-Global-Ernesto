import { useEffect, useState } from 'react'
import api from '../../../../../api/client'
import { dateLocale } from '../../../../../i18n'
import { SPACE_LABELS } from '../../../Shared/sectors'

/**
 * "Live" panel (client, 10 Dec 2026, like the one in Gatsbie): the latest changes in the investor
 * space being viewed, newest first. It shows only what the platform knows: investors added by an
 * import, new activity lines from a list, funds added to a space, outreach stages and checks.
 */

const TABS = [['ALL', 'All'], ['INVESTORS', 'Investors'], ['OUTREACH', 'Outreach']]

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

const ICONS = { NEW_INVESTOR: '＋', ACTIVITY: '∿', JOINED_SPACE: '◎', STAGE: '✉', VERIFIED: '✓' }

/** "3 days ago", in the chosen language. */
function ago(value) {
  const seconds = Math.round((new Date(value).getTime() - Date.now()) / 1000)
  const format = new Intl.RelativeTimeFormat(dateLocale(), { numeric: 'auto' })
  for (const [unit, size] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit)
  }
  return format.format(0, 'minute')
}

/** The headline and the line under the fund name. */
function describe(event, inSpace, t) {
  switch (event.kind) {
    case 'NEW_INVESTOR':
      return [t('New investor'), event.detail || t(inSpace ? 'New investor in this space' : 'Added from an investor list')]
    case 'ACTIVITY':
      return [t('Investor update'), event.detail]
    case 'JOINED_SPACE':
      return [t('Investor update'), t('Added to {space}', { space: t(SPACE_LABELS[event.space] || event.space) })]
    case 'STAGE':
      return [t('Outreach'), t('Stage: {stage}', { stage: t(STAGE_LABELS[event.detail] || event.detail) })]
    case 'VERIFIED':
      return [t('Checked'), t('Details verified by Grupo Global')]
    default:
      return [event.kind, event.detail]
  }
}

export default function LivePanel({ t, space, version, onOpen, onClose }) {
  const [tab, setTab] = useState('ALL')
  const [events, setEvents] = useState(null)
  const [error, setError] = useState('')
  const inSpace = Boolean(SPACE_LABELS[space])

  useEffect(() => {
    let live = true
    setError('')
    api.get('/vault/prospects/live', { params: { tab, ...(inSpace ? { space } : {}) } })
      .then((res) => { if (live) setEvents(res.data?.data || []) })
      .catch(() => { if (live) { setEvents([]); setError('Could not load the latest changes.') } })
    return () => { live = false }
  }, [tab, space, inSpace, version])

  return (
    <aside className="prospect-live" aria-label={t('Live')}>
      <header>
        <h3>
          <span className="prospect-live-signal" aria-hidden="true">((•))</span>
          {inSpace ? t('Live in {space}', { space: t(SPACE_LABELS[space]) }) : t('Live in all spaces')}
        </h3>
        <button type="button" className="prospect-live-close" aria-label={t('Close')} onClick={onClose}>×</button>
      </header>
      <div className="prospect-live-tabs" role="tablist" aria-label={t('Live')}>
        {TABS.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>
            {t(label)}
          </button>
        ))}
      </div>
      {error && <p className="prospect-error" role="alert">{t(error)}</p>}
      {events && !events.length && !error && (
        <p className="vault-muted prospect-live-empty">{t('Nothing new yet. Changes from imports and from your work on each fund appear here.')}</p>
      )}
      <ol className="prospect-live-list">
        {(events || []).map((event) => {
          const [headline, line] = describe(event, inSpace, t)
          return (
            <li key={event.event_id}>
              <span className={`prospect-live-icon kind-${event.kind}`} aria-hidden="true">{ICONS[event.kind] || '•'}</span>
              <button type="button" onClick={() => onOpen(event.prospect_id)}>
                <small>{headline} · <time dateTime={event.created_at}>{ago(event.created_at)}</time></small>
                <strong>{event.firm_name}</strong>
                {line && <span>{line}</span>}
              </button>
            </li>
          )
        })}
      </ol>
    </aside>
  )
}
