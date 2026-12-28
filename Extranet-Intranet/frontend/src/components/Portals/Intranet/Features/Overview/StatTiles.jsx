import { Link } from 'react-router-dom'
import { getUser } from '../../../../../api/auth'
import { useT } from '../../../../../i18n'
import { visibleScreens } from '../../../Shared/navigation'

const euro = (value) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always', maximumFractionDigits: 0 }).format(Number(value || 0))

/** One row of up to four number tiles (alerts first if there are more), each with the icon of the screen it opens. */
function StatTiles({ cards, limit = 4 }) {
  const t = useT()
  const screens = visibleScreens('intranet', getUser()?.role)
  const iconFor = (link) => screens.find((screen) => screen.path === link)?.icon || '•'

  // Keep the screen's order, but never drop a number that needs attention.
  const picked = [...cards.filter((card) => card.alert), ...cards.filter((card) => !card.alert)].slice(0, limit)
  const shown = cards.filter((card) => picked.includes(card))

  return (
    <div className="home-tiles">
      {shown.map((card) => {
        const body = (
          <>
            <span className="home-tile-icon" aria-hidden="true">{iconFor(card.link)}</span>
            <span className="home-tile-text">
              <strong>{card.format === 'eur' ? euro(card.value) : t(String(card.value))}</strong>
              <span>{t(card.label)}</span>
            </span>
          </>
        )
        const className = `home-tile ${card.alert ? 'is-alert' : ''}`
        return card.link
          ? <Link key={card.label} to={card.link} className={className}>{body}</Link>
          : <div key={card.label} className={className}>{body}</div>
      })}
    </div>
  )
}

export default StatTiles
