import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import api from '../../../../../api/client'
import { translateServer } from '../../../../../i18n/serverMessages'
import { useT, dateLocale } from '../../../../../i18n'
import './LoginMap.css'

const PERIODS = [7, 30, 90]
const FLAG_LABELS = { VPN: 'VPN', PROXY: 'Proxy', TOR: 'Tor', HOSTING: 'Data centre', NEW_COUNTRY: 'New country' }
const METHOD_LABELS = {
  password: 'Password', authenticator: 'Authenticator app', security_key: 'Security key', single_sign_on: 'Single sign-on',
}

/** "ES" → "Spain" in the user's language (the code itself if the browser cannot name it). */
function countryName(code) {
  if (!code) return ''
  try {
    return new Intl.DisplayNames([dateLocale()], { type: 'region' }).of(code) || code
  } catch {
    return code
  }
}

/**
 * Login map (client meeting, 11 Dec 2026): where people sign in from, on a world map, with the sign-ins
 * that used a VPN, proxy or Tor, or came from a new country, highlighted. Administrators only.
 */
function LoginMap() {
  const t = useT()
  const [days, setDays] = useState(30)
  const [flaggedOnly, setFlaggedOnly] = useState(false)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const mapElement = useRef(null)
  const map = useRef(null)
  const layer = useRef(null)


  const load = useCallback(async () => {
    setError('')
    try {
      const response = await api.get('/security/logins', { params: { days, flagged: String(flaggedOnly) } })
      setData(response.data.data)
    } catch (err) {
      setError(translateServer(err.response?.data?.message) || t('The sign-ins could not be loaded.'))
    }
  }, [days, flaggedOnly, t])

  useEffect(() => { load() }, [load])

  // The map is created once; markers are redrawn when the list changes.
  useEffect(() => {
    if (!mapElement.current || map.current) return undefined
    map.current = L.map(mapElement.current, { worldCopyJump: true, minZoom: 1 }).setView([25, 10], 2)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 12,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map.current)
    layer.current = L.layerGroup().addTo(map.current)
    return () => {
      map.current?.remove()
      map.current = null
    }
  }, [])

  const logins = useMemo(() => data?.logins || [], [data])

  useEffect(() => {
    if (!layer.current) return
    layer.current.clearLayers()
    // One marker per place; red when any sign-in there was unusual.
    const places = new Map()
    for (const login of logins) {
      if (login.latitude == null || login.longitude == null) continue
      const key = `${Number(login.latitude).toFixed(2)},${Number(login.longitude).toFixed(2)}`
      const place = places.get(key) || { lat: Number(login.latitude), lon: Number(login.longitude), items: [] }
      place.items.push(login)
      places.set(key, place)
    }
    for (const place of places.values()) {
      const unusual = place.items.some((item) => item.flags.length)
      const marker = L.circleMarker([place.lat, place.lon], {
        radius: Math.min(6 + place.items.length, 16),
        color: unusual ? '#dc2626' : '#2563eb',
        fillColor: unusual ? '#ef4444' : '#3b82f6',
        fillOpacity: 0.7,
        weight: 2,
      })
      // Built from text nodes, never HTML: names come from users.
      const box = document.createElement('div')
      const title = document.createElement('strong')
      const first = place.items[0]
      title.textContent = [first.city, countryName(first.country_code)].filter(Boolean).join(', ')
      box.appendChild(title)
      for (const item of place.items.slice(0, 8)) {
        const line = document.createElement('div')
        const flags = item.flags.map((flag) => t(FLAG_LABELS[flag] || flag)).join(', ')
        line.textContent = `${item.name} · ${new Date(item.created_at).toLocaleString(dateLocale())}${flags ? ` · ⚠ ${flags}` : ''}`
        box.appendChild(line)
      }
      if (place.items.length > 8) {
        const more = document.createElement('div')
        more.textContent = t('and {count} more', { count: place.items.length - 8 })
        box.appendChild(more)
      }
      marker.bindPopup(box)
      layer.current.addLayer(marker)
    }
  }, [logins, t])

  const countries = new Set(logins.map((login) => login.country_code).filter(Boolean))
  const unusual = logins.filter((login) => login.flags.length)
  const hidden = logins.filter((login) => login.is_vpn || login.is_proxy || login.is_tor)

  return (
    <section className="feature-page login-map-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('ADMINISTRATION')}</div>
          <h1>{t('Login map')}</h1>
          <p>{t('Where people sign in from. Locations are approximate (from the IP address), and VPN detection is never 100% certain: a red mark means "have a look", not "fraud".')}</p>
        </div>
      </div>

      <div className="login-map-filters">
        <div className="login-map-periods" role="group" aria-label={t('Period')}>
          {PERIODS.map((value) => (
            <button key={value} type="button" className={days === value ? 'on' : ''} onClick={() => setDays(value)}>
              {t('Last {n} days', { n: value })}
            </button>
          ))}
        </div>
        <label className="login-map-toggle">
          <input type="checkbox" checked={flaggedOnly} onChange={(event) => setFlaggedOnly(event.target.checked)} />
          {t('Only unusual sign-ins')}
        </label>
      </div>

      {data && !data.lookup && (
        <div className="login-map-note" role="status">
          {t('Location lookup is off, so only IP addresses are recorded. Add an ipinfo.io token (IPINFO_TOKEN) to see places on the map and VPN / proxy flags.')}
        </div>
      )}
      {error && <div className="login-map-note" role="alert">{error}</div>}

      <div className="feature-stats">
        <div className="stat-card">
          <div className="stat-top"><span>{t('Sign-ins')}</span><span className="stat-icon">→</span></div>
          <strong>{logins.length}</strong>
          <small>{t('In the selected period')}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t('Countries')}</span><span className="stat-icon">🌍</span></div>
          <strong>{countries.size}</strong>
          <small>{t('Different countries')}</small>
        </div>
        <div className={`stat-card ${unusual.length ? 'login-map-warn' : ''}`}>
          <div className="stat-top"><span>{t('Unusual sign-ins')}</span><span className="stat-icon">!</span></div>
          <strong>{unusual.length}</strong>
          <small>{t('VPN, proxy, Tor, data centre or new country')}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t('Hidden location')}</span><span className="stat-icon">🛡</span></div>
          <strong>{hidden.length}</strong>
          <small>{t('Through a VPN, proxy or Tor')}</small>
        </div>
      </div>

      <div className="feature-panel">
        <div ref={mapElement} className="login-map-canvas" aria-label={t('Login map')} />
      </div>

      <div className="feature-panel">
        <div className="panel-heading"><div><h3>{t('Sign-ins')}</h3></div></div>
        {!logins.length ? (
          <p className="login-map-empty">{data ? t('No sign-ins in this period.') : t('Loading…')}</p>
        ) : (
          <div className="login-map-table" role="table">
            <div className="login-map-row login-map-head" role="row">
              <span role="columnheader">{t('When')}</span>
              <span role="columnheader">{t('Person')}</span>
              <span role="columnheader">{t('Place')}</span>
              <span role="columnheader">{t('Connection')}</span>
              <span role="columnheader">{t('Alerts')}</span>
            </div>
            {logins.map((login) => (
              <div key={login.event_id} className={`login-map-row ${login.flags.length ? 'flagged' : ''}`} role="row">
                <span role="cell">{new Date(login.created_at).toLocaleString(dateLocale())}</span>
                <span role="cell"><strong>{login.name}</strong><small>{login.email}{login.organization ? ` · ${login.organization}` : ''}</small></span>
                <span role="cell">{[login.city, countryName(login.country_code)].filter(Boolean).join(', ') || t('Unknown')}</span>
                <span role="cell">{login.ip || '—'}<small>{t(METHOD_LABELS[login.method] || login.method)}{login.network ? ` · ${login.network}` : ''}</small></span>
                <span role="cell" className="login-map-flags">
                  {login.flags.length
                    ? login.flags.map((flag) => <em key={flag}>{t(FLAG_LABELS[flag] || flag)}</em>)
                    : <span className="login-map-ok">{t('OK')}</span>}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}

export default LoginMap
