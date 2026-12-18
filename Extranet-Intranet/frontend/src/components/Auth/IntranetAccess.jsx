import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import api from '../../api/client'
import { canAccessPortal, getToken, getUser, updateStoredUser } from '../../api/auth'
import { useT } from '../../i18n'
import { translateServer } from '../../i18n/serverMessages'
import './Unauthorized.css'

/**
 * Shown to a member (Extranet account) who chose the Intranet: instead of being moved to the Extranet
 * without a word, they can ask the administrator for Intranet access and see the answer here.
 */
function IntranetAccess() {
  const t = useT()
  const navigate = useNavigate()
  const [request, setRequest] = useState(null)
  const [loaded, setLoaded] = useState(false)
  const [reason, setReason] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')

  const refresh = useCallback(async () => {
    try {
      // The role may have changed since sign-in (an administrator approved the request).
      const me = await api.get('/auth/me')
      const role = me.data?.data?.role
      if (role) updateStoredUser({ role })
      if (canAccessPortal('intranet', role)) {
        navigate('/intranet', { replace: true })
        return
      }
      const mine = await api.get('/intranet-access/mine')
      setRequest(mine.data?.data || null)
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not load your request.')
    } finally {
      setLoaded(true)
    }
  }, [navigate])

  useEffect(() => {
    if (getToken()) refresh()
  }, [refresh])

  if (!getToken()) return <Navigate to="/login?workspace=intranet" replace />

  const ask = async (event) => {
    event.preventDefault()
    setSending(true)
    setNotice('')
    try {
      const response = await api.post('/intranet-access', { reason })
      setRequest(response.data?.data || null)
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not send your request.')
    } finally {
      setSending(false)
    }
  }

  const status = request?.status
  const canAsk = loaded && (!request || status === 'REJECTED')

  return (
    <main className="unauthorized-page">
      <div className="unauthorized-card intranet-access-card">
        <span className="unauthorized-code" aria-hidden="true">{status === 'PENDING' ? '⏳' : '🔒'}</span>
        <h1>{status === 'PENDING' ? t('Your request is waiting for approval') : t('This account does not have Intranet access yet')}</h1>
        <p>
          {status === 'PENDING'
            ? t('The administrator has been told. You will get a notification when they decide. Meanwhile you can keep using the Extranet.')
            : t('The Intranet is for Grupo Global staff. {name}, your account is a member account, so it opens the Extranet. If you work for Grupo Global, ask the administrator for access.', { name: getUser()?.name || '' })}
        </p>
        {status === 'REJECTED' && <p className="intranet-access-note">{t('Your last request was declined. You can ask again.')}</p>}
        {notice && <p className="intranet-access-note" role="alert">{translateServer(notice)}</p>}

        {canAsk && (
          <form className="intranet-access-form" onSubmit={ask}>
            <label>
              <span>{t('Message for the administrator (optional)')}</span>
              <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={500} rows={3}
                placeholder={t('For example: I work in the Madrid office.')} />
            </label>
            <button type="submit" disabled={sending}>{sending ? t('Sending…') : t('Request Intranet access')}</button>
          </form>
        )}

        <div className="unauthorized-actions">
          {status === 'PENDING' && <button type="button" onClick={refresh}>{t('Check again')}</button>}
          <Link to="/extranet">{t('Go to the Extranet')}</Link>
        </div>
      </div>
    </main>
  )
}

export default IntranetAccess
