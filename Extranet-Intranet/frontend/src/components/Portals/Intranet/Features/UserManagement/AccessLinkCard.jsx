import { useState } from 'react'
import { useT } from '../../../../../i18n'
import './UserManagement.css'

/**
 * Shown when an account's set-password email could not be sent: the administrator copies the
 * link and passes it to the person privately. Used after approving an organisation and from
 * User Management ("Send sign-in link").
 */
function AccessLinkCard({ name, email, link, onClose }) {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const text = `${t('Set your Grupo Global password here (valid for 7 days):')}\n${link}\n\n${t('Then sign in at {url} with {email}.', { url: `${window.location.origin}/login`, email })}`

  return (
    <div className="users-created" role="status">
      <p>{t('The email to {name} could not be sent. Send them this link privately (not in a group chat):', { name: name || email })}</p>
      <pre>{text}</pre>
      <p className="users-hint">{t('The link works once and replaces any earlier link.')}</p>
      <div className="users-created-actions">
        <button
          type="button"
          className="primary-action"
          onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}
        >
          {copied ? `✓ ${t('Copied')}` : t('Copy link and instructions')}
        </button>
        <button type="button" className="users-link" onClick={onClose}>{t('Close')}</button>
      </div>
    </div>
  )
}

export default AccessLinkCard
