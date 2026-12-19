import { useCallback, useEffect, useState } from 'react'
import api from '../../../../../api/client'
import { getUser } from '../../../../../api/auth'
import { downloadFromApi } from '../../../../../utils/download'
import './UserManagement.css'
import AccessLinkCard from './AccessLinkCard'
import { dateLocale, useT } from '../../../../../i18n'
import { translateServer } from '../../../../../i18n/serverMessages'
import { roleLabel, userStatusLabel } from '../../../../../utils/roles'
import { noticeClass, ok } from '../../../../../utils/notice'

const HR_MANAGED_ROLES = ['manager', 'employee']


// A strong temporary password without look-alike characters (no 0/O, 1/l/I).
function generatePassword(length = 14) {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$%*?'
  const bytes = crypto.getRandomValues(new Uint32Array(length))
  return Array.from(bytes, (value) => chars[value % chars.length]).join('')
}

function UserManagement() {
  const t = useT()
  // Super Admin and Technical Admin manage accounts; HR manages employees and managers.
  // Only the Super Admin exports/erases (GDPR). The API enforces these same limits.
  const currentRole = getUser()?.role
  const isHr = currentRole === 'hr'
  const canManage = isHr || ['admin', 'tech_admin'].includes(currentRole)
  const isSuperAdmin = currentRole === 'admin'
  // There is only one Super Administrator (Schema Document §3), so that role is never offered.
  const canAssignRole = (name) => name !== 'admin' && (isHr ? HR_MANAGED_ROLES.includes(name) : isSuperAdmin || name !== 'tech_admin')
  const canChangeStatus = (user) => canManage
    && !['erased', 'expelled'].includes(user.status)
    && user.email !== getUser()?.email
    && (isSuperAdmin || !['admin', 'tech_admin'].includes(user.role))
    && (!isHr || HR_MANAGED_ROLES.includes(user.role))
  const [users, setUsers] = useState([])
  const [roles, setRoles] = useState([])
  const [regions, setRegions] = useState([])
  const [organizations, setOrganizations] = useState([])
  const [form, setForm] = useState({ name: '', email: '', password: '', role_id: '', region_id: '', org_id: '' })
  const [notice, setNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [created, setCreated] = useState(null)
  const [copied, setCopied] = useState(false)
  const [accessLink, setAccessLink] = useState(null)
  // Members who asked for Intranet access, and the staff roles this approver may give.
  const [requests, setRequests] = useState([])
  const [grantable, setGrantable] = useState([])
  const [grantRole, setGrantRole] = useState({})

  const loadRequests = useCallback(async () => {
    if (!canManage) return
    try {
      const response = await api.get('/intranet-access')
      setRequests(response.data?.data || [])
      setGrantable(response.data?.roles || [])
    } catch {
      // The list is an extra; the rest of the page still works.
    }
  }, [canManage])

  const load = useCallback(async () => {
    try {
      const [userResponse, metaResponse] = await Promise.all([
        api.get('/users'),
        api.get('/users/meta'),
      ])
      setUsers(userResponse.data?.data || [])
      const meta = metaResponse.data?.data || {}
      setRoles(meta.roles || [])
      setRegions(meta.regions || [])
      setOrganizations(meta.organizations || [])
      const firstRole = (meta.roles || []).find((role) => canAssignRole(role.name))
      if (!form.role_id && firstRole) {
        setForm((current) => ({ ...current, role_id: String(firstRole.id) }))
      }
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not load users.')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.role_id])

  useEffect(() => {
    load()
    loadRequests()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const change = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }))

  const addUser = async (event) => {
    event.preventDefault()
    try {
      await api.post('/users', {
        ...form,
        role_id: Number(form.role_id),
        region_id: form.region_id ? Number(form.region_id) : null,
        org_id: form.org_id || null,
      })
      setCreated({ name: form.name, email: form.email, password: form.password })
      setCopied(false)
      setShowPassword(false)
      setNotice('')
      setForm({ name: '', email: '', password: '', role_id: String(roles.find((role) => canAssignRole(role.name))?.id || ''), region_id: '', org_id: '' })
      await load()
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not create the user.')
    }
  }

  const toggleStatus = async (user) => {
    try {
      await api.patch(`/users/${user.id}/status`, {
        status: user.status === 'active' ? 'suspended' : 'active',
      })
      await load()
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not update this user.')
    }
  }

  const decide = async (item, approve) => {
    if (!approve && !window.confirm(t('Decline the Intranet request from {name}?', { name: item.name }))) return
    try {
      const response = await api.post(`/intranet-access/${item.id}/${approve ? 'approve' : 'reject'}`,
        approve ? { role: grantRole[item.id] || grantable[0] } : {})
      setNotice(ok(response.data?.message || ''))
      await Promise.all([load(), loadRequests()])
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not update this request.')
    }
  }

  const pendingRequests = requests.filter((item) => item.status === 'PENDING')
  const decidedRequests = requests.filter((item) => item.status !== 'PENDING')

  // GDPR: right of access (export) and right to erasure.
  // A fresh set-password link: emailed when possible, otherwise shown here to pass on privately.
  const sendLink = async (user) => {
    setAccessLink(null)
    try {
      const response = await api.post(`/users/${user.id}/setup-link`)
      const result = response.data?.data
      setNotice(ok(response.data?.message || ''))
      if (result?.link) setAccessLink({ name: user.name, email: result.email, link: result.link })
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not create a sign-in link.')
    }
  }

  const exportData = async (user) => {
    try {
      await downloadFromApi(`/users/${user.id}/export`, `user-${user.id}-data.json`)
      setNotice(ok(t('Exported all data held about {name}.', { name: user.name })))
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not export this user’s data.')
    }
  }

  const erase = async (user) => {
    const confirmed = window.confirm(
      t('Permanently erase {name} ({email})?\n\nPersonal data (mailbox, notifications, access) is deleted and their name is replaced with “Deleted user”. This cannot be undone.', { name: user.name, email: user.email }),
    )
    if (!confirmed) return
    try {
      const response = await api.post(`/users/${user.id}/erase`)
      setNotice(ok(response.data?.message || 'User erased.'))
      await load()
    } catch (error) {
      setNotice(error.response?.data?.message || 'Could not erase this user.')
    }
  }

  return (
    <section className="feature-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('ADMINISTRATION')}</div>
          <h1>{t('User Management')}</h1>
          <p>{t('Manage user profiles, workspace access and organisational permissions.')}</p>
        </div>
      </div>

      <div className="feature-stats">
        <div className="stat-card">
          <div className="stat-top"><span>{t("Total users")}</span><span className="stat-icon">♙</span></div>
          <strong>{users.length}</strong>
          <small>{t("Registered accounts")}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t("Active users")}</span><span className="stat-icon">✓</span></div>
          <strong>{users.filter((user) => user.status === 'active').length}</strong>
          <small>{t("Enabled accounts")}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t('Suspended for inactivity')}</span><span className="stat-icon">⏸</span></div>
          <strong>{users.filter((user) => user.status === 'suspended' && user.suspended_reason === 'INACTIVITY').length}</strong>
          <small>{t('Use Activate to give access back')}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t("Access roles")}</span><span className="stat-icon">▤</span></div>
          <strong>{roles.length}</strong>
          <small>{t("Configured permissions")}</small>
        </div>
        <div className="stat-card">
          <div className="stat-top"><span>{t('Privacy policy accepted')}</span><span className="stat-icon">🛡</span></div>
          <strong>{users.filter((user) => user.status === 'active' && user.role !== 'admin' && user.privacy_version).length} / {users.filter((user) => user.status === 'active' && user.role !== 'admin').length}</strong>
          <small>{t('Active accounts that accepted the current policy')}</small>
        </div>
      </div>

      {notice && <div className={noticeClass(notice)}>{translateServer(notice)}</div>}
      {accessLink && <AccessLinkCard {...accessLink} onClose={() => setAccessLink(null)} />}

      {canManage && requests.length > 0 && (
        <div className="feature-panel access-requests">
          <div className="panel-heading">
            <div>
              <h3>{t('Intranet access requests')} {pendingRequests.length > 0 && <span className="access-requests-count">{pendingRequests.length}</span>}</h3>
              <p>{t('Members who chose the Intranet. Approve with a staff role, or decline: they stay on the Extranet.')}</p>
            </div>
          </div>
          <div className="feature-list">
            {pendingRequests.map((item) => (
              <div className="users-row" key={item.id}>
                <span className="list-item-icon">🔑</span>
                <span className="list-item-copy">
                  <strong>{item.name}</strong>
                  <span>{item.email} · {t(roleLabel(item.previous_role))}{item.organization ? ` · ${item.organization}` : ''}</span>
                  {item.reason && <span className="access-requests-reason">“{item.reason}”</span>}
                  <span className="users-last-active">{t('Asked {date}', { date: new Date(item.created_at).toLocaleString(dateLocale()) })}</span>
                </span>
                <select aria-label={t('Role')} value={grantRole[item.id] || grantable[0] || ''}
                  onChange={(event) => setGrantRole((current) => ({ ...current, [item.id]: event.target.value }))}>
                  {grantable.map((name) => <option key={name} value={name}>{t(roleLabel(name))}</option>)}
                </select>
                <button type="button" className="access-approve" onClick={() => decide(item, true)}>{t('Approve')}</button>
                <button type="button" className="users-erase" onClick={() => decide(item, false)}>{t('Decline')}</button>
              </div>
            ))}
            {decidedRequests.map((item) => (
              <div className="users-row" key={item.id}>
                <span className="list-item-icon">{item.status === 'APPROVED' ? '✓' : '✕'}</span>
                <span className="list-item-copy">
                  <strong>{item.name}</strong>
                  <span>{item.email}{item.granted_role ? ` · ${t(roleLabel(item.granted_role))}` : ''}</span>
                  <span className="users-last-active">{item.decided_by_name ? `${item.decided_by_name} · ` : ''}{new Date(item.decided_at).toLocaleString(dateLocale())}</span>
                </span>
                <span className={`item-status ${item.status === 'APPROVED' ? 'status-active' : ''}`}>
                  {item.status === 'APPROVED' ? t('Approved') : t('Declined')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {canManage && (
      <div className="feature-panel">
        <div className="panel-heading">
          <div>
            <h3>{isHr ? t("Add an employee") : t("Add a user")}</h3>
            <p>{isHr ? t("HR can add employees and managers to Grupo Global entities.") : t("New accounts receive a role and an optional region.")}</p>
          </div>
        </div>
        {created && (
          <div className="users-created" role="status">
            <p>{t('Account created. Send these sign-in details to {name} privately (not in a group chat):', { name: created.name })}</p>
            <pre>{`${t('Sign-in page')}: ${window.location.origin}/login\n${t('Email address')}: ${created.email}\n${t('Temporary password')}: ${created.password}`}</pre>
            <p className="users-hint">{t('Ask them to change this password after their first sign-in.')}</p>
            <div className="users-created-actions">
              <button
                type="button"
                className="primary-action"
                onClick={() => {
                  const text = `${t('Sign-in page')}: ${window.location.origin}/login\n${t('Email address')}: ${created.email}\n${t('Temporary password')}: ${created.password}`
                  navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})
                }}
              >
                {copied ? `✓ ${t('Copied')}` : t('Copy sign-in details')}
              </button>
              <button type="button" className="users-link" onClick={() => setCreated(null)}>{t('Close')}</button>
            </div>
          </div>
        )}
        <form className="users-form users-form-grid" onSubmit={addUser}>
          <label>
            <span>{t('Full name')}</span>
            <input value={form.name} onChange={change('name')} required autoComplete="off" />
          </label>
          <label>
            <span>{t('Email address')}</span>
            <input type="email" value={form.email} onChange={change('email')} required autoComplete="off" />
          </label>
          <label>
            <span>{t('Temporary password')}</span>
            <span className="users-password">
              <input
                type={showPassword ? 'text' : 'password'}
                value={form.password}
                onChange={change('password')}
                minLength={10}
                required
                autoComplete="new-password"
              />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? t('Hide password') : t('Show password')} title={showPassword ? t('Hide password') : t('Show password')}>
                {showPassword ? '🙈' : '👁'}
              </button>
              <button type="button" onClick={() => { setForm((current) => ({ ...current, password: generatePassword() })); setShowPassword(true) }}>
                {t('Generate')}
              </button>
            </span>
            <small>{t('At least 10 characters. Use Generate for a strong one.')}</small>
          </label>
          <label>
            <span>{t('Role')}</span>
            <select value={form.role_id} onChange={change('role_id')} required>
              <option value="" disabled>{t('Choose a role')}</option>
              {roles
                .filter((role) => canAssignRole(role.name))
                .map((role) => <option key={role.id} value={role.id}>{t(roleLabel(role.name))}</option>)}
            </select>
          </label>
          <label>
            <span>{t('Country corridor (optional)')}</span>
            <select value={form.region_id} onChange={change('region_id')}>
              <option value="">{t("No corridor")}</option>
              {regions.map((region) => <option key={region.id} value={region.id}>{region.code}</option>)}
            </select>
            <small>{t('Decides which country folders and records this person sees. Leave empty for staff who work across all countries.')}</small>
          </label>
          <label>
            <span>{t('Company (optional)')}</span>
            <select value={form.org_id} onChange={change('org_id')}>
              <option value="">{t("No organisation")}</option>
              {organizations
                .filter((org) => !isHr || ['PARENT', 'BUSINESS_UNIT'].includes(org.org_type))
                .map((org) => <option key={org.org_id} value={org.org_id}>{org.legal_name}</option>)}
            </select>
            <small>{t('The Grupo Global company or member company this person belongs to.')}</small>
          </label>
          <div className="users-form-submit">
            <button type="submit" className="primary-action">{t("＋ Add user")}</button>
          </div>
        </form>
      </div>
      )}

      <div className="feature-panel">
        <div className="panel-heading">
          <div>
            <h3>{t("Accounts")}</h3>
            <p>{isHr ? t("Suspend or reactivate employees and managers.") : t("Suspend or reactivate access.")}</p>
          </div>
        </div>
        <div className="feature-list">
          {users.map((user) => (
            <div className="users-row" key={user.id}>
              <span className="list-item-icon">♙</span>
              <span className="list-item-copy">
                <strong>{user.name}</strong>
                <span>{user.email} · {t(roleLabel(user.role)) || user.role_code}{user.region ? ` · ${user.region}` : ''}{user.organization ? ` · ${user.organization}` : ''}</span>
                <span className="users-last-active">{user.last_active_at ? t('Last active {date}', { date: new Date(user.last_active_at).toLocaleDateString(dateLocale()) }) : t('Never signed in')}</span>
              </span>
              <span className={`item-status ${user.status === 'active' ? 'status-active' : ''}`}>
                {user.suspended_reason === 'INACTIVITY' && user.status === 'suspended' ? t('Suspended for inactivity') : t(userStatusLabel(user.status))}
              </span>
              <span className={`item-status ${user.privacy_version ? 'status-active' : ''}`} title={user.privacy_accepted_at ? new Date(user.privacy_accepted_at).toLocaleString(dateLocale()) : ''}>
                {user.role === 'admin' ? t('Policy owner') : user.privacy_version ? t('Privacy accepted') : t('Privacy pending')}
              </span>
              {canChangeStatus(user) && (
                <button type="button" onClick={() => toggleStatus(user)}>
                  {user.status === 'active' ? t("Suspend") : t("Activate")}
                </button>
              )}
              {canChangeStatus(user) && user.status === 'active' && (
                <button type="button" onClick={() => sendLink(user)} title={t('Email a new set-password link (or show it to copy when email is unavailable)')}>
                  {t('Send sign-in link')}
                </button>
              )}
              {isSuperAdmin && user.status !== 'erased' && (
                <>
                  <button type="button" onClick={() => exportData(user)} title={t("GDPR data export")}>{t("Export data")}</button>
                  <button type="button" className="users-erase" onClick={() => erase(user)} title={t("GDPR right to erasure")}>{t("Erase")}</button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

export default UserManagement
