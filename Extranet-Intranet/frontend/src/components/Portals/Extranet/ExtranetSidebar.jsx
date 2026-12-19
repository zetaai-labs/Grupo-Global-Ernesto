
import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { getUser, PORTAL_ROLES } from '../../../api/auth'
import { useT } from '../../../i18n'
import { sidebarSections } from '../Shared/navigation'
import { openHelp } from '../Shared/help/helpEvents'

const OPEN_KEY = 'gg_extranet_sidebar_open_groups'
const readOpen = () => {
  try { return JSON.parse(localStorage.getItem(OPEN_KEY)) || [] } catch { return [] }
}

function SideLink({ item, t }) {
  return (
    <NavLink to={item.path} className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}>
      <span className="sidebar-link-icon">{item.icon}</span>
      <span>{t(item.name)}</span>
    </NavLink>
  )
}

const WORKSPACE_LABELS = {
  partner: 'PARTNER WORKSPACE',
  client: 'CLIENT WORKSPACE',
  supplier: 'SUPPLIER WORKSPACE',
  investor: 'INVESTOR WORKSPACE',
}

function ExtranetSidebar() {
  const t = useT()
  const navigate = useNavigate()
  const role = String(getUser()?.role || '').toLowerCase()
  const isStaff = PORTAL_ROLES.intranet.includes(role)
  const workspaceLabel = WORKSPACE_LABELS[role] || (isStaff ? 'ADMIN VIEW' : 'EXTERNAL WORKSPACE')
  const location = useLocation()
  // Members see their few main screens first; everything else waits under "More", one click away.
  const { main, groups } = sidebarSections('extranet', role)
  const [open, setOpen] = useState(readOpen)
  const toggle = (label) => {
    const next = open.includes(label) ? open.filter((item) => item !== label) : [...open, label]
    setOpen(next)
    localStorage.setItem(OPEN_KEY, JSON.stringify(next))
  }
  const holdsPage = (group) => group.items.some((item) => location.pathname.startsWith(item.path))

  return (
    <aside className="portal-sidebar" id="portal-menu">
      <div className="sidebar-brand">
        <div className="sidebar-logo">GG</div>
        <div>
          <h2>GLOBAL GROUP</h2>
          <span>{t(workspaceLabel)}</span>
        </div>
      </div>

      <div className="sidebar-workspace-label">
        <span className="status-dot green-dot" />
        {t('EXTRANET')}
      </div>

      <nav className="sidebar-navigation">
        <div className="nav-group nav-main">
          {main.map((item) => <SideLink key={item.path} item={item} t={t} />)}
        </div>

        {groups.length > 0 && <p className="nav-more-label">{t('More')}</p>}
        {groups.map((group) => {
          const isOpen = open.includes(group.label) || holdsPage(group)
          return (
            <div className={`nav-group nav-fold ${isOpen ? 'is-open' : ''}`} key={group.label}>
              <button type="button" className="nav-fold-toggle" aria-expanded={isOpen} onClick={() => toggle(group.label)}>
                <span className="nav-fold-name">{t(group.label)}</span>
                <span className="nav-fold-count">{group.items.length}</span>
                <span className="nav-fold-arrow" aria-hidden="true">›</span>
              </button>
              {isOpen && group.items.map((item) => <SideLink key={item.path} item={item} t={t} />)}
            </div>
          )
        })}
      </nav>

      <div className="sidebar-bottom">
        <button type="button" className="sidebar-help" onClick={openHelp}>
          <div className="help-icon">?</div>
          <div>
            <strong>{t('Support')}</strong>
            <span>{t('Get help with your workspace')}</span>
          </div>
        </button>

        {isStaff && (
          <button type="button" className="switch-workspace" onClick={() => navigate('/intranet')}>
            <span>⇄</span> {t('Switch to Intranet')}
          </button>
        )}

        <div className="sidebar-version">
          GLOBAL GROUP · WORKSPACE
        </div>
      </div>
    </aside>
  )
}

export default ExtranetSidebar
