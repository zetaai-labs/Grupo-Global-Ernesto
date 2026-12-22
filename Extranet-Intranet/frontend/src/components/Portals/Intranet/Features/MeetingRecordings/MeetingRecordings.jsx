import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../../../../api/client'
import { getUser } from '../../../../../api/auth'
import { useT } from '../../../../../i18n'
import { translateServer } from '../../../../../i18n/serverMessages'
import { noticeClass, ok } from '../../../../../utils/notice'
import './MeetingRecordings.css'

/**
 * Meeting recordings (client request, 22 Dec 2026): every staff member, in India and in Spain, can
 * watch the recorded meetings. Only the Super Administrator deletes one. Every viewing is in the audit log.
 */

function formatDuration(seconds) {
  const total = Math.max(0, Number(seconds) || 0)
  const h = Math.floor(total / 3600)
  const m = Math.floor(total / 60) % 60
  const s = total % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

function formatSize(bytes) {
  const value = Number(bytes) || 0
  return value < 1048576 ? `${Math.max(1, Math.round(value / 1024))} KB` : `${(value / 1048576).toFixed(1)} MB`
}

const errorText = (error, fallback) => error?.response?.data?.message || fallback
const playbackUrl = (path) => `${String(api.defaults.baseURL || '/api').replace(/\/$/, '')}${path}`

function MeetingRecordings() {
  const t = useT()
  const isAdmin = getUser()?.role === 'admin'
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [playing, setPlaying] = useState(null) // { row, url }

  const load = useCallback(async () => {
    try {
      const response = await api.get('/meeting-recordings')
      setRows(response.data.data || [])
    } catch (error) {
      setNotice(errorText(error, 'Could not load the recordings.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const play = async (row) => {
    try {
      const response = await api.get(`/meeting-recordings/${row.recording_id}/link`)
      setPlaying({ row, url: playbackUrl(response.data.data.url) })
      setNotice('')
    } catch (error) {
      setNotice(errorText(error, 'Could not open the recording.'))
    }
  }

  const remove = async (row) => {
    if (!window.confirm(t('Delete the recording "{title}"? This cannot be undone.', { title: row.title }))) return
    try {
      await api.delete(`/meeting-recordings/${row.recording_id}`)
      if (playing?.row.recording_id === row.recording_id) setPlaying(null)
      setNotice(ok('Recording deleted.'))
      await load()
    } catch (error) {
      setNotice(errorText(error, 'Could not delete the recording.'))
    }
  }

  const needle = search.trim().toLowerCase()
  const shown = needle
    ? rows.filter((row) => [row.title, row.room, row.recorded_by_name, ...(row.participants || [])].join(' ').toLowerCase().includes(needle))
    : rows
  const totalSeconds = rows.reduce((sum, row) => sum + (Number(row.duration_seconds) || 0), 0)

  return (
    <section className="feature-page mrec-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('COMMUNICATION')}</div>
          <h1>{t('Meeting recordings')}</h1>
          <p>{t('Recorded video meetings, open to all staff in India and Spain.')}</p>
        </div>
        <Link className="mrec-start" to="/intranet/video-conferencing">{t('Start a meeting')}</Link>
      </div>

      <div className="feature-stats">
        <div className="stat-card">
          <div className="stat-top"><span>{t('Recordings')}</span><span className="stat-icon">●</span></div>
          <strong>{rows.length}</strong>
          <small>{t('Saved meetings')}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t('Total time')}</span><span className="stat-icon">⏱</span></div>
          <strong>{formatDuration(totalSeconds)}</strong>
          <small>{t('Hours:minutes:seconds')}</small>
        </div>
      </div>

      {notice && <div className={noticeClass(notice)} role="status">{translateServer(notice)}</div>}

      {playing && (
        <div className="feature-panel mrec-player">
          <div className="mrec-player-head">
            <div>
              <strong>{playing.row.title}</strong>
              <small>{new Date(playing.row.started_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })} · {formatDuration(playing.row.duration_seconds)}</small>
            </div>
            <button type="button" className="mrec-close" onClick={() => setPlaying(null)}>{t('Close')}</button>
          </div>
          <video key={playing.url} src={playing.url} controls autoPlay playsInline className="mrec-video" />
        </div>
      )}

      <div className="feature-panel">
        <div className="mrec-toolbar">
          <input className="mrec-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)}
            placeholder={t('Search by meeting, person or room')} aria-label={t('Search by meeting, person or room')} />
        </div>
        {loading ? (
          <p className="mrec-empty">{t('Loading…')}</p>
        ) : shown.length === 0 ? (
          <p className="mrec-empty">{rows.length ? t('No recording matches your search.') : t('No meetings have been recorded yet. Press Record during a video meeting to save one here.')}</p>
        ) : (
          <ul className="mrec-list">
            {shown.map((row) => (
              <li key={row.recording_id} className={playing?.row.recording_id === row.recording_id ? 'is-playing' : ''}>
                <div className="mrec-main">
                  <strong>{row.title}</strong>
                  <small>
                    {new Date(row.started_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
                    {' · '}{formatDuration(row.duration_seconds)}
                    {' · '}{formatSize(row.size_bytes)}
                    {row.recorded_by_name && <> · {t('Recorded by {name}', { name: row.recorded_by_name })}</>}
                  </small>
                  {row.participants?.length > 0 && <small className="mrec-people">{t('In the meeting')}: {row.participants.join(', ')}</small>}
                </div>
                <div className="mrec-actions">
                  <button type="button" className="mrec-play" onClick={() => play(row)}>{t('Watch')}</button>
                  {isAdmin && <button type="button" className="mrec-delete" onClick={() => remove(row)}>{t('Delete')}</button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

export default MeetingRecordings
