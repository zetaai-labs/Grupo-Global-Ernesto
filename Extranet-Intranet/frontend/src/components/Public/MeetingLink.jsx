import { Navigate, useParams } from 'react-router-dom'
import { getToken, getUser, PORTAL_ROLES } from '../../api/auth'
import LanguageSwitch from '../../i18n/LanguageSwitch'
import VideoWorkspace from '../Portals/Shared/VideoWorkspace'
import '../Portals/Portal.css'

/**
 * The link people share for a meeting (/meet/<room>). Signed-in people go to the meeting inside their
 * own portal; anyone else can ask to join as a guest, and an organiser lets them in.
 */
function MeetingLink() {
  const { room = '' } = useParams()
  const user = getUser()
  if (getToken() && user) {
    const portal = PORTAL_ROLES.intranet.includes(String(user.role)) ? 'intranet' : 'extranet'
    return <Navigate to={`/${portal}/video-conferencing?room=${encodeURIComponent(room)}`} replace />
  }
  return (
    <div className="meet-guest-page">
      <div className="meet-guest-top"><LanguageSwitch /></div>
      <VideoWorkspace guestRoom={room} />
    </div>
  )
}

export default MeetingLink
