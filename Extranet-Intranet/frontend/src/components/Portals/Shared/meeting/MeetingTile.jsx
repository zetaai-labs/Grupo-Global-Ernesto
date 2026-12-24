import { useEffect, useRef, useState } from 'react'
import { Hand, MicOff, Pin, PinOff, EllipsisVertical } from 'lucide-react'
import { useT } from '../../../../i18n'
import { useSpeaking } from './hooks'

function initials(name = '') {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?'
}

/**
 * One person (or one shared screen) in the call. `person` is their entry in the people list:
 * microphone, camera, hand and organiser flags come from there.
 */
function MeetingTile({
  stream, name, person = {}, local = false, screen = false, cameraOff = false, muted = false,
  pinned = false, big = false, speakerId = '', onPin, hostActions = null,
}) {
  const t = useT()
  const videoRef = useRef(null)
  const [menu, setMenu] = useState(false)
  const speaking = useSpeaking(stream, !muted && !screen)

  useEffect(() => {
    if (videoRef.current && videoRef.current.srcObject !== stream) videoRef.current.srcObject = stream || null
  }, [stream])

  // Speaker chosen in Settings (browsers that support choosing the audio output).
  useEffect(() => {
    if (!local && speakerId && videoRef.current?.setSinkId) videoRef.current.setSinkId(speakerId).catch(() => {})
  }, [local, speakerId])

  const showVideo = stream && !cameraOff
  // With a virtual background my own view is not mirrored, so the Grupo Global logo reads the right way.
  const trueView = Boolean(stream?.getVideoTracks()[0]?.ggBackground)
  const classes = ['meet-tile', big && 'meet-tile--big', speaking && 'meet-tile--speaking', screen && 'meet-tile--screen', local && !screen && 'meet-tile--mirror', trueView && 'meet-tile--true-view']
  return (
    <div className={classes.filter(Boolean).join(' ')}>
      <video ref={videoRef} autoPlay playsInline muted={local} className={showVideo ? '' : 'meet-tile-hidden'} />
      {!showVideo && (
        <div className="meet-tile-avatar" aria-hidden="true"><span>{initials(name)}</span></div>
      )}
      {!stream && !local && <div className="meet-tile-wait">{t('Connecting…')}</div>}

      <div className="meet-tile-top">
        {person.hand && <span className="meet-badge meet-badge--hand" title={t('Hand raised')}><Hand size={14} /></span>}
        {muted && !screen && <span className="meet-badge" title={t('Microphone off')}><MicOff size={14} /></span>}
      </div>

      <div className="meet-tile-actions">
        {onPin && (
          <button type="button" onClick={onPin} title={pinned ? t('Unpin') : t('Pin')} aria-label={pinned ? t('Unpin') : t('Pin')}>
            {pinned ? <PinOff size={16} /> : <Pin size={16} />}
          </button>
        )}
        {hostActions && (
          <span className="meet-menu-wrap">
            <button type="button" onClick={() => setMenu((open) => !open)} title={t('More options')} aria-label={t('More options')} aria-expanded={menu}>
              <EllipsisVertical size={16} />
            </button>
            {menu && (
              <span className="meet-menu" role="menu">
                {hostActions.map(([label, action]) => (
                  <button key={label} type="button" role="menuitem" onClick={() => { setMenu(false); action() }}>{label}</button>
                ))}
              </span>
            )}
          </span>
        )}
      </div>

      <span className="meet-tile-name">
        {screen ? t('{name} (presenting)', { name }) : local ? t('You') : name}
        {person.host && !screen ? ` · ${t('Organiser')}` : ''}
      </span>
    </div>
  )
}

export default MeetingTile
