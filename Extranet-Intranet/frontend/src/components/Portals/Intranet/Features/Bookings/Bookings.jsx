import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../../../../../api/client'
import { getUser } from '../../../../../api/auth'
import { dateLocale, useLanguage, useT } from '../../../../../i18n'
import { translateServer } from '../../../../../i18n/serverMessages'
import { noticeClass, ok } from '../../../../../utils/notice'
import { roleLabel } from '../../../../../utils/roles'
import './Bookings.css'

/**
 * Agenda and bookings (client request, 23 Dec 2026): book interviews, business meetings and appointments
 * with the directors, at times they are free. Directors connect their Google Calendar so their busy times
 * are respected; the Super Administrator and HR choose who the directors are.
 */

const KINDS = [
  ['interview', 'Interview'],
  ['business', 'Business meeting'],
  ['appointment', 'Appointment'],
]
const KIND_LABEL = Object.fromEntries(KINDS)
const DAYS = [[1, 'Mon'], [2, 'Tue'], [3, 'Wed'], [4, 'Thu'], [5, 'Fri'], [6, 'Sat'], [7, 'Sun']]
const SLOT_LENGTHS = [15, 30, 45, 60, 90, 120]
const ZONES = ['Europe/Madrid', 'Asia/Kolkata', 'Europe/London', 'America/New_York', 'America/Mexico_City', 'Asia/Dubai']
const GOOGLE_RESULTS = {
  connected: ['Google Calendar connected. Your busy times are now respected.', true],
  refused: ['Google Calendar was not connected: access was not allowed.', false],
  scope: ['Google Calendar was not connected: please tick "See your free/busy information" on the Google page.', false],
  expired: ['The Google connection took too long. Please try again.', false],
  failed: ['Google Calendar could not be connected. Please try again later.', false],
}
const GOOGLE_STATE = {
  synced: 'Google Calendar synced',
  not_connected: 'Google Calendar not connected: working hours and platform calendar only',
  disconnected: 'Google Calendar disconnected: the director must connect it again',
  api_off: 'Google Calendar is not switched on for this app yet',
  unavailable: 'Google Calendar did not answer: platform calendar only',
}

const errorText = (error, fallback) => error?.response?.data?.message || fallback
const myZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const shiftDate = (date, days) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
const dayTitle = (date) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
}
const timeIn = (iso, timeZone) => new Date(iso).toLocaleTimeString(dateLocale(), { hour: '2-digit', minute: '2-digit', ...(timeZone ? { timeZone } : {}) })
const fullWhen = (iso) => new Date(iso).toLocaleString(dateLocale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function HoursEditor({ host, onSaved, onError }) {
  const t = useT()
  const [form, setForm] = useState(() => ({
    title: host.title || '', timezone: host.timezone, work_days: host.work_days, day_start: host.day_start,
    day_end: host.day_end, slot_minutes: host.slot_minutes,
  }))
  const [busy, setBusy] = useState(false)
  const toggleDay = (day) => setForm((current) => ({
    ...current,
    work_days: current.work_days.includes(day) ? current.work_days.filter((item) => item !== day) : [...current.work_days, day].sort(),
  }))
  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const response = await api.patch(`/bookings/hosts/${host.user_id}`, { ...form, title: form.title.trim() || null })
      onSaved(response.data.data)
    } catch (error) {
      onError(errorText(error, 'Could not save the working hours.'))
    } finally {
      setBusy(false)
    }
  }
  const zones = ZONES.includes(form.timezone) ? ZONES : [form.timezone, ...ZONES]
  return (
    <form className="bk-hours" onSubmit={save}>
      <label className="bk-field">
        <span>{t('Job title shown to colleagues')}</span>
        <input value={form.title} maxLength={120} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder={t('e.g. President')} />
      </label>
      <fieldset className="bk-days">
        <legend>{t('Working days')}</legend>
        {DAYS.map(([day, label]) => (
          <label key={day} className={form.work_days.includes(day) ? 'is-on' : ''}>
            <input type="checkbox" checked={form.work_days.includes(day)} onChange={() => toggleDay(day)} />
            {t(label)}
          </label>
        ))}
      </fieldset>
      <div className="bk-row">
        <label className="bk-field"><span>{t('From')}</span><input type="time" value={form.day_start} onChange={(event) => setForm({ ...form, day_start: event.target.value })} required /></label>
        <label className="bk-field"><span>{t('To')}</span><input type="time" value={form.day_end} onChange={(event) => setForm({ ...form, day_end: event.target.value })} required /></label>
        <label className="bk-field">
          <span>{t('Each booking lasts')}</span>
          <select value={form.slot_minutes} onChange={(event) => setForm({ ...form, slot_minutes: Number(event.target.value) })}>
            {SLOT_LENGTHS.map((minutes) => <option key={minutes} value={minutes}>{t('{minutes} minutes', { minutes })}</option>)}
          </select>
        </label>
        <label className="bk-field">
          <span>{t('Time zone')}</span>
          <select value={form.timezone} onChange={(event) => setForm({ ...form, timezone: event.target.value })}>
            {zones.map((zone) => <option key={zone} value={zone}>{zone}</option>)}
          </select>
        </label>
      </div>
      <button type="submit" className="primary-action" disabled={busy || !form.work_days.length}>{busy ? t('Saving…') : t('Save working hours')}</button>
    </form>
  )
}

function BookingForm({ host, slot, onClose, onBooked }) {
  const t = useT()
  const [form, setForm] = useState({ kind: 'interview', title: '', guest_name: '', guest_email: '', notes: '', online: true })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await api.post('/bookings', {
        host_user_id: host.user_id, starts_at: slot.start, ...form,
        guest_email: form.guest_email.trim() || null, guest_name: form.guest_name.trim() || null, notes: form.notes.trim() || null,
      })
      onBooked(response.data.data)
    } catch (failure) {
      setError(errorText(failure, 'Could not book this time.'))
      setBusy(false)
    }
  }
  return (
    <div className="bk-overlay" role="dialog" aria-modal="true" aria-label={t('Book a time')}>
      <form className="bk-dialog" onSubmit={submit}>
        <h2>{t('Book a time with {name}', { name: host.name })}</h2>
        <p className="bk-when">{fullWhen(slot.start)} – {timeIn(slot.end)}{host.timezone !== myZone && <small> · {t('{zone} time', { zone: host.timezone })}: {timeIn(slot.start, host.timezone)}</small>}</p>
        {error && <div className="cloud-notice" role="alert">{translateServer(error)}</div>}
        <label className="bk-field">
          <span>{t('Type')}</span>
          <select value={form.kind} onChange={(event) => setForm({ ...form, kind: event.target.value })}>
            {KINDS.map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}
          </select>
        </label>
        <label className="bk-field">
          <span>{t('Subject')}</span>
          <input value={form.title} maxLength={200} required autoFocus onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder={t('e.g. Interview with a sales candidate')} />
        </label>
        <div className="bk-row">
          <label className="bk-field"><span>{t('Guest name (optional)')}</span><input value={form.guest_name} maxLength={150} onChange={(event) => setForm({ ...form, guest_name: event.target.value })} /></label>
          <label className="bk-field"><span>{t('Guest email (optional)')}</span><input type="email" value={form.guest_email} maxLength={255} onChange={(event) => setForm({ ...form, guest_email: event.target.value })} /></label>
        </div>
        <small className="bk-hint">{t('A guest from outside receives the confirmation and the video link by email.')}</small>
        <label className="bk-field">
          <span>{t('Notes (optional)')}</span>
          <textarea rows={3} value={form.notes} maxLength={2000} onChange={(event) => setForm({ ...form, notes: event.target.value })} />
        </label>
        <label className="bk-check">
          <input type="checkbox" checked={form.online} onChange={(event) => setForm({ ...form, online: event.target.checked })} />
          {t('Online video meeting')}
        </label>
        <div className="bk-actions">
          <button type="button" className="secondary-action" onClick={onClose}>{t('Cancel')}</button>
          <button type="submit" className="primary-action" disabled={busy || !form.title.trim()}>{busy ? t('Booking…') : t('Book')}</button>
        </div>
      </form>
    </div>
  )
}

function Bookings() {
  const t = useT()
  useLanguage() // dates follow the chosen language
  const me = getUser()
  const [searchParams, setSearchParams] = useSearchParams()
  const [hosts, setHosts] = useState([])
  const [canManage, setCanManage] = useState(false)
  const [googleAvailable, setGoogleAvailable] = useState(false)
  const [google, setGoogle] = useState(null)
  const [selected, setSelected] = useState(null)
  const [from, setFrom] = useState('')
  const [week, setWeek] = useState(null)
  const [loadingWeek, setLoadingWeek] = useState(false)
  const [slot, setSlot] = useState(null)
  const [bookings, setBookings] = useState([])
  const [everyone, setEveryone] = useState(false)
  const [candidates, setCandidates] = useState([])
  const [newHost, setNewHost] = useState({ user_id: '', title: '' })
  const [notice, setNotice] = useState('')

  const myHost = hosts.find((host) => host.user_id === me?.id)
  const host = hosts.find((item) => item.user_id === selected) || null

  const loadHosts = useCallback(async () => {
    try {
      const response = await api.get('/bookings/hosts')
      const list = response.data.data || []
      setHosts(list)
      setCanManage(Boolean(response.data.can_manage))
      setGoogleAvailable(Boolean(response.data.google_available))
      setSelected((current) => (list.some((item) => item.user_id === current && item.active) ? current : list.find((item) => item.active)?.user_id ?? null))
      if (response.data.can_manage) {
        const people = await api.get('/bookings/host-candidates')
        setCandidates(people.data.data || [])
      }
    } catch (error) {
      setNotice(errorText(error, 'Could not load the directors.'))
    }
  }, [])

  const loadBookings = useCallback(async () => {
    try {
      const response = await api.get('/bookings', { params: everyone ? { scope: 'all' } : {} })
      setBookings(response.data.data || [])
    } catch (error) {
      setNotice(errorText(error, 'Could not load the bookings.'))
    }
  }, [everyone])

  const loadGoogle = useCallback(async () => {
    try {
      const response = await api.get('/bookings/google')
      setGoogle(response.data.data)
    } catch {
      setGoogle(null)
    }
  }, [])

  const loadWeek = useCallback(async () => {
    if (!selected) return setWeek(null)
    setLoadingWeek(true)
    try {
      const response = await api.get(`/bookings/hosts/${selected}/availability`, { params: { days: 7, ...(from ? { from } : {}) } })
      setWeek(response.data.data)
    } catch (error) {
      setWeek(null)
      setNotice(errorText(error, 'Could not load the free times.'))
    } finally {
      setLoadingWeek(false)
    }
    return undefined
  }, [selected, from])

  useEffect(() => { loadHosts(); loadGoogle() }, [loadHosts, loadGoogle])
  useEffect(() => { loadBookings() }, [loadBookings])
  useEffect(() => { loadWeek() }, [loadWeek])

  // Back from Google: show the result once and tidy the address.
  useEffect(() => {
    const result = searchParams.get('google')
    if (!result) return
    const [text, good] = GOOGLE_RESULTS[result] || GOOGLE_RESULTS.failed
    setNotice(good ? ok(text) : text)
    setSearchParams({}, { replace: true })
    loadGoogle()
    loadHosts()
  }, [searchParams, setSearchParams, loadGoogle, loadHosts])

  const connectGoogle = async () => {
    try {
      const response = await api.get('/bookings/google/connect')
      window.location.assign(response.data.data.url)
    } catch (error) {
      setNotice(errorText(error, 'Google Calendar is not set up on this server yet.'))
    }
  }
  const disconnectGoogle = async () => {
    if (!window.confirm(t('Disconnect your Google Calendar? Colleagues will then only see your working hours and platform calendar.'))) return
    await api.delete('/bookings/google').catch(() => {})
    setNotice(ok('Google Calendar disconnected.'))
    loadGoogle()
    loadHosts()
  }

  const addHost = async (event) => {
    event.preventDefault()
    try {
      await api.post('/bookings/hosts', { user_id: Number(newHost.user_id), title: newHost.title.trim() || null })
      setNewHost({ user_id: '', title: '' })
      setNotice(ok('Director added. They can now be booked.'))
      await loadHosts()
    } catch (error) {
      setNotice(errorText(error, 'Could not add the director.'))
    }
  }
  const setActive = async (item, active) => {
    try {
      await api.patch(`/bookings/hosts/${item.user_id}`, { active })
      await loadHosts()
    } catch (error) {
      setNotice(errorText(error, 'Could not save the director.'))
    }
  }

  const cancel = async (booking) => {
    if (!window.confirm(t('Cancel "{title}"? Everyone involved will be told.', { title: booking.title }))) return
    try {
      await api.post(`/bookings/${booking.booking_id}/cancel`)
      setNotice(ok('Booking cancelled.'))
      await Promise.all([loadBookings(), loadWeek()])
    } catch (error) {
      setNotice(errorText(error, 'Could not cancel the booking.'))
    }
  }

  const booked = async (booking) => {
    setSlot(null)
    setNotice(ok(booking.guest_emailed ? 'Booked. The director and the guest have been told.' : 'Booked. The director has been told.'))
    await Promise.all([loadBookings(), loadWeek()])
  }

  const activeHosts = hosts.filter((item) => item.active)
  const upcoming = useMemo(() => bookings.filter((item) => item.status === 'confirmed' && new Date(item.ends_at) > new Date()), [bookings])
  const past = bookings.filter((item) => !upcoming.includes(item))
  const weekStart = week?.from || from

  return (
    <section className="feature-page bk-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('COMMUNICATION')}</div>
          <h1>{t('Agenda & bookings')}</h1>
          <p>{t('Book interviews, business meetings and appointments with the directors, at the times they are free.')}</p>
        </div>
      </div>

      {notice && <div className={noticeClass(notice)} role="status">{translateServer(notice)}</div>}

      {myHost && (
        <div className="feature-panel bk-panel">
          <div className="panel-heading">
            <div>
              <h3>{t('My availability')}</h3>
              <p>{t('Colleagues can book you in these hours, except when you are busy.')}</p>
            </div>
          </div>
          <div className="bk-pad">
            <div className="bk-google">
              <span className={`bk-google-dot ${google?.connected && !google?.error ? 'is-on' : ''}`} aria-hidden="true" />
              <div>
                <strong>{t('Google Calendar')}</strong>
                <small>
                  {google?.connected
                    ? google.error
                      ? t('Connected as {email}, but it needs attention: connect it again.', { email: google.email || '—' })
                      : t('Connected as {email}. Your busy times are read automatically; only busy or free, never the details.', { email: google.email || '—' })
                    : googleAvailable
                      ? t('Not connected. Connect it so meetings in your Google Calendar block those times.')
                      : t('Not available yet: the Google Calendar connection still has to be switched on for this platform.')}
                </small>
              </div>
              {google?.connected ? (
                <span className="bk-google-actions">
                  {google.error && <button type="button" className="primary-action" onClick={connectGoogle}>{t('Connect again')}</button>}
                  <button type="button" className="secondary-action" onClick={disconnectGoogle}>{t('Disconnect')}</button>
                </span>
              ) : (
                <button type="button" className="primary-action" onClick={connectGoogle} disabled={!googleAvailable}>{t('Connect Google Calendar')}</button>
              )}
            </div>
            <HoursEditor key={`${myHost.user_id}-${myHost.day_start}-${myHost.day_end}-${myHost.slot_minutes}-${myHost.timezone}`} host={myHost}
              onSaved={() => { setNotice(ok('Working hours saved.')); loadHosts(); loadWeek() }} onError={setNotice} />
          </div>
        </div>
      )}

      <div className="feature-panel bk-panel">
        <div className="panel-heading">
          <div>
            <h3>{t('Directors')}</h3>
            <p>{t('Choose a director to see their free times.')}</p>
          </div>
        </div>
        <div className="bk-pad">
          {activeHosts.length === 0 && (
            <p className="bk-empty">{canManage ? t('No directors yet. Add the first one below.') : t('No directors can be booked yet.')}</p>
          )}
          <div className="bk-hosts" role="list">
            {hosts.filter((item) => item.active || canManage).map((item) => (
              <div key={item.user_id} role="listitem" className={['bk-host', item.user_id === selected && 'is-selected', !item.active && 'is-off'].filter(Boolean).join(' ')}>
                <button type="button" className="bk-host-main" onClick={() => { setSelected(item.user_id); setFrom('') }} disabled={!item.active} aria-pressed={item.user_id === selected}>
                  <strong>{item.name}</strong>
                  <small>{item.title || t(roleLabel(item.role))}</small>
                  <small className={item.google_connected && !item.google_error ? 'bk-ok' : 'bk-muted'}>
                    {item.google_connected && !item.google_error ? `● ${t('Google Calendar connected')}` : `○ ${t('Google Calendar not connected')}`}
                  </small>
                </button>
                {canManage && (
                  <button type="button" className="bk-link" onClick={() => setActive(item, !item.active)}>
                    {item.active ? t('Remove from bookings') : t('Add back')}
                  </button>
                )}
              </div>
            ))}
          </div>
          {canManage && (
            <form className="bk-add" onSubmit={addHost}>
              <select value={newHost.user_id} onChange={(event) => setNewHost({ ...newHost, user_id: event.target.value })} required aria-label={t('Add a director')}>
                <option value="">{t('Add a director…')}</option>
                {candidates.map((person) => <option key={person.id} value={person.id}>{person.name} · {t(roleLabel(person.role))}</option>)}
              </select>
              <input value={newHost.title} maxLength={120} onChange={(event) => setNewHost({ ...newHost, title: event.target.value })} placeholder={t('Job title (optional)')} aria-label={t('Job title (optional)')} />
              <button type="submit" className="primary-action" disabled={!newHost.user_id}>{t('Add')}</button>
            </form>
          )}
        </div>
      </div>

      {host && (
        <div className="feature-panel bk-panel">
          <div className="panel-heading">
            <div>
              <h3>{t('Free times with {name}', { name: host.name })}</h3>
              <p>
                {week ? t(GOOGLE_STATE[week.google] || GOOGLE_STATE.unavailable) : ''}
                {host.timezone !== myZone && <> · {t('Times are shown in your time. {name} works in {zone} time.', { name: host.name, zone: host.timezone })}</>}
              </p>
            </div>
            <div className="bk-week-nav">
              <button type="button" className="secondary-action" onClick={() => setFrom(shiftDate(weekStart, -7))} disabled={!week || !from}>‹ {t('Previous week')}</button>
              <button type="button" className="secondary-action" onClick={() => setFrom(shiftDate(weekStart, 7))} disabled={!week}>{t('Next week')} ›</button>
            </div>
          </div>
          <div className="bk-pad">
            {loadingWeek && !week ? <p className="bk-empty">{t('Loading…')}</p> : (
              <div className="bk-week">
                {(week?.days || []).map((day) => (
                  <div key={day.date} className="bk-day">
                    <h4>{dayTitle(day.date)}</h4>
                    {day.slots.length === 0 ? <span className="bk-none">{t('No free times')}</span> : day.slots.map((item) => (
                      <button key={item.start} type="button" className="bk-slot" onClick={() => setSlot(item)}
                        title={host.timezone !== myZone ? `${t('{zone} time', { zone: host.timezone })}: ${timeIn(item.start, host.timezone)}` : undefined}>
                        {timeIn(item.start)}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="feature-panel bk-panel">
        <div className="panel-heading">
          <div>
            <h3>{everyone ? t("Everyone's bookings") : t('My bookings')}</h3>
            <p>{t('Bookings you made, and bookings with you.')}</p>
          </div>
          {canManage && (
            <label className="bk-check">
              <input type="checkbox" checked={everyone} onChange={(event) => setEveryone(event.target.checked)} />
              {t("Show everyone's bookings")}
            </label>
          )}
        </div>
        <div className="bk-pad">
          {upcoming.length === 0 && <p className="bk-empty">{t('No upcoming bookings.')}</p>}
          <ul className="bk-list">
            {[...upcoming, ...past].map((item) => (
              <li key={item.booking_id} className={item.status === 'cancelled' ? 'is-cancelled' : new Date(item.ends_at) < new Date() ? 'is-past' : ''}>
                <div>
                  <strong>{item.title}</strong>
                  <small>
                    {fullWhen(item.starts_at)} · {t(KIND_LABEL[item.kind] || item.kind)} · {t('with {name}', { name: item.host_name })}
                    {item.booked_by_name && <> · {t('booked by {name}', { name: item.booked_by_name })}</>}
                    {item.guest_name && <> · {t('Guest')}: {item.guest_name}</>}
                    {item.status === 'cancelled' && <> · <b>{t('Cancelled')}</b></>}
                  </small>
                </div>
                {item.status === 'confirmed' && new Date(item.ends_at) > new Date() && (
                  <span className="bk-item-actions">
                    {item.video_room && <a className="secondary-action" href={`/intranet/video-conferencing?room=${item.video_room}`}>{t('Join video')}</a>}
                    <button type="button" className="bk-link bk-danger" onClick={() => cancel(item)}>{t('Cancel booking')}</button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {slot && host && <BookingForm host={host} slot={slot} onClose={() => setSlot(null)} onBooked={booked} />}
    </section>
  )
}

export default Bookings
