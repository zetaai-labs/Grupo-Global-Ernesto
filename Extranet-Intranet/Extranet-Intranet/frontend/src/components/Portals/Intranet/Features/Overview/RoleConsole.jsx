import { useEffect, useState } from 'react'
import api from '../../../../../api/client'
import { useT } from '../../../../../i18n'
import StatTiles from './StatTiles'
import './PresidentialHome.css'

/** Each role's four key numbers (Schema Document §3 consoles), plus system checks for DevOps. */
function RoleConsole() {
  const t = useT()
  const [data, setData] = useState(null)

  useEffect(() => {
    api.get('/dashboard/console').then((response) => setData(response.data?.data)).catch(() => setData(null))
  }, [])

  if (!data) return null

  const okCount = data.integrations?.filter((item) => item.ok).length
  return (
    <section aria-label={t(data.title)}>
      <StatTiles cards={data.cards} />
      {data.integrations && (
        <details className="feature-panel home-systems">
          <summary>{t('Systems & integrations')} · {okCount}/{data.integrations.length} ✓</summary>
          <ul>
            {data.integrations.map((item) => (
              <li key={item.name}>
                <span className={`home-dot ${item.ok ? 'ok' : ''}`} aria-hidden="true" />
                <span>{t(item.name)}</span>
                <em>{t(item.status)}</em>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  )
}

export default RoleConsole
