
import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import IntranetSidebar from './IntranetSidebar'
import IntranetTopbar from './IntranetTopbar'
import BottomToolbar from '../Shared/BottomToolbar'
import HelpCenter from '../Shared/help/HelpCenter'
import VisitTracker from '../Shared/workspace/VisitTracker'
import ConsentGate from '../Shared/privacy/ConsentGate'
import useMobileMenu from '../Shared/useMobileMenu'
import { useT } from '../../../i18n'
import '../Portal.css'

function IntranetLayout() {
  const t = useT()
  const menu = useMobileMenu()
  return (
    <ConsentGate>
    <div className={`portal-shell intranet-shell ${menu.open ? 'menu-open' : ''}`}>
      <IntranetSidebar />
      {menu.open && <button type="button" className="menu-backdrop" aria-label={t('Close menu')} onClick={menu.close} />}

      <div className="portal-main">
        <IntranetTopbar menuOpen={menu.open} onMenu={menu.show} />

        <main className="portal-content">
          <Suspense fallback={<div className="page-loading" role="status" aria-live="polite" />}><Outlet /></Suspense>
        </main>
      </div>
      <BottomToolbar portal="intranet" />
      <HelpCenter />
      <VisitTracker portal="intranet" />
    </div>
    </ConsentGate>
  )
}

export default IntranetLayout
