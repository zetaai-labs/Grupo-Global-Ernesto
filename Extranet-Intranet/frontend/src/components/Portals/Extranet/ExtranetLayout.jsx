
import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import ExtranetSidebar from './ExtranetSidebar'
import ExtranetTopbar from './ExtranetTopbar'
import BottomToolbar from '../Shared/BottomToolbar'
import HelpCenter from '../Shared/help/HelpCenter'
import VisitTracker from '../Shared/workspace/VisitTracker'
import ConsentGate from '../Shared/privacy/ConsentGate'
import NdaBanner from '../Shared/NdaBanner'
import MembershipBanner from '../Shared/MembershipBanner'
import AssistantWidget from '../Shared/assistant/AssistantWidget'
import useMobileMenu from '../Shared/useMobileMenu'
import { useT } from '../../../i18n'
import '../Portal.css'

function ExtranetLayout() {
  const t = useT()
  const menu = useMobileMenu()
  return (
    <ConsentGate>
    <div className={`portal-shell extranet-shell ${menu.open ? 'menu-open' : ''}`}>
      <ExtranetSidebar />
      {menu.open && <button type="button" className="menu-backdrop" aria-label={t('Close menu')} onClick={menu.close} />}

      <div className="portal-main">
        <ExtranetTopbar menuOpen={menu.open} onMenu={menu.show} />

        <main className="portal-content">
          <NdaBanner />
          <MembershipBanner />
          <Suspense fallback={<div className="page-loading" role="status" aria-live="polite" />}><Outlet /></Suspense>
        </main>
      </div>
      <BottomToolbar portal="extranet" />
      <HelpCenter />
      <AssistantWidget raised />
      <VisitTracker portal="extranet" />
    </div>
    </ConsentGate>
  )
}

export default ExtranetLayout
