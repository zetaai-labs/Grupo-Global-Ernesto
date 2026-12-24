import { Navigate, useLocation } from 'react-router-dom'
import { getToken, getUser, canAccessPortal, PORTAL_ROLES } from '../../api/auth'

/**
 * Guards a portal tree. `portal` maps to the role set in api/auth.js.
 * `roles` can further restrict a single route (e.g. admin-only screens).
 */
function ProtectedRoute({ children, portal, roles }) {
  const location = useLocation()
  const token = getToken()
  const user = getUser()

  if (!token) {
    // The login page brings the person back here (meeting links, invoices, shared files…).
    const from = `${location.pathname}${location.search}`
    const query = new URLSearchParams({ ...(portal ? { workspace: portal } : {}), next: from })
    return <Navigate to={`/login?${query}`} replace state={{ from }} />
  }

  // A member who opens an Intranet link can ask for access there.
  if (portal === 'intranet' && PORTAL_ROLES.extranet.includes(String(user?.role))) {
    return <Navigate to="/intranet-access" replace />
  }

  if (portal && !canAccessPortal(portal, user?.role)) {
    return <Navigate to="/unauthorized" replace />
  }

  if (roles && !roles.includes(String(user?.role || '').toLowerCase())) {
    return <Navigate to="/unauthorized" replace />
  }

  return children
}

export default ProtectedRoute
