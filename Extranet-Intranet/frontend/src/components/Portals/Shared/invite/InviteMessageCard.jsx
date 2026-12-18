import { useState } from 'react'
import { useT } from '../../../../i18n'
import { inviteMailto, inviteMessage } from './inviteMessage'
import './InviteMessageCard.css'

/**
 * The invitation to join Grupo Global, ready to copy or open in the user's email app.
 * `to` fills the recipient when the card is shown for one contact (for example an investor prospect).
 */
function InviteMessageCard({ to = '', onClose }) {
  const t = useT()
  const [lang, setLang] = useState('es')
  const [copied, setCopied] = useState(false)
  const { subject, body } = inviteMessage(lang)

  const copy = () => navigator.clipboard?.writeText(`${subject}\n\n${body}`).then(() => setCopied(true), () => {})

  return (
    <section className="invite-card" aria-label={t('Invitation to join Grupo Global')}>
      <header>
        <div>
          <h3>{t('Invitation to join Grupo Global')}</h3>
          <p>{t('Send it yourself, one contact at a time. Investors and members already in the database join free; other companies choose a membership plan.')}</p>
        </div>
        <div className="invite-langs" role="group" aria-label={t('Language')}>
          {[['es', 'Español'], ['en', 'English']].map(([code, label]) => (
            <button key={code} type="button" aria-pressed={lang === code} className={lang === code ? 'active' : ''} onClick={() => { setLang(code); setCopied(false) }}>{label}</button>
          ))}
        </div>
      </header>
      <p className="invite-subject"><span>{t('Subject')}</span> {subject}</p>
      <pre className="invite-body">{body}</pre>
      <div className="invite-actions">
        <button type="button" className="primary-action" onClick={copy}>{copied ? t('Copied') : t('Copy')}</button>
        <a className="secondary-action" href={inviteMailto(lang, to)}>{t('Open in my email')}</a>
        {onClose && <button type="button" className="secondary-action" onClick={onClose}>{t('Close')}</button>}
      </div>
    </section>
  )
}

export default InviteMessageCard
