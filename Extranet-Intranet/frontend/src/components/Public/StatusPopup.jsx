import { useEffect, useRef } from 'react'
import { useT } from '../../i18n'
import './StatusPopup.css'

/**
 * A clear pop-up for a step the person must not miss ("registered", "sent for approval", "still waiting").
 * Closes with its button, Escape or a click outside. Texts are English keys, translated here.
 */
function StatusPopup({ icon = '✓', tone = 'success', title, lines = [], button = 'Understood', onClose }) {
  const t = useT()
  const buttonRef = useRef(null)

  useEffect(() => {
    buttonRef.current?.focus()
    const onKey = (event) => { if (event.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="status-popup-backdrop" onClick={onClose}>
      <section
        className={`status-popup status-popup--${tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="status-popup-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="status-popup-icon" aria-hidden="true">{icon}</div>
        <h2 id="status-popup-title">{t(title)}</h2>
        {lines.map((line) => <p key={line}>{t(line)}</p>)}
        <button ref={buttonRef} type="button" className="primary-action" onClick={onClose}>{t(button)}</button>
      </section>
    </div>
  )
}

export default StatusPopup
