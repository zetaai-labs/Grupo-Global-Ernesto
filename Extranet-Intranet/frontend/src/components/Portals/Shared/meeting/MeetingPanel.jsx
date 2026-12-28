import { useEffect, useRef, useState } from 'react'
import { Copy, Hand, Mic, MicOff, Send, X } from 'lucide-react'
import { useT } from '../../../../i18n'
import { IMAGE_BACKGROUNDS, backgroundSupported } from './virtualBackground'

const TITLES = { people: 'People', chat: 'In-call messages', info: 'Meeting details', settings: 'Settings' }

function timeOf(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function PeopleList({ roster, me, host, knocks, onAnswer, onMute, onRemove, onLowerHand }) {
  const t = useT()
  const hands = roster.filter((person) => person.hand).sort((a, b) => a.hand - b.hand)
  return (
    <>
      {host && knocks.length > 0 && (
        <section className="meet-panel-section">
          <h4>{t('Waiting to join')} · {knocks.length}</h4>
          {knocks.map((knock) => (
            <div key={knock.id} className="meet-person">
              <span className="meet-person-name">{knock.name}{knock.guest && <small>{t('Guest (no account)')}</small>}</span>
              <button type="button" className="meet-text-button" onClick={() => onAnswer(knock.id, false)}>{t('Deny')}</button>
              <button type="button" className="meet-text-button meet-text-button--primary" onClick={() => onAnswer(knock.id, true)}>{t('Admit')}</button>
            </div>
          ))}
        </section>
      )}
      {hands.length > 0 && (
        <section className="meet-panel-section">
          <h4>{t('Raised hands')} · {hands.length}</h4>
          {hands.map((person) => (
            <div key={person.id} className="meet-person">
              <Hand size={15} aria-hidden="true" />
              <span className="meet-person-name">{person.id === me ? t('You') : person.name}</span>
              {(host || person.id === me) && (
                <button type="button" className="meet-text-button" onClick={() => onLowerHand(person.id)}>{t('Lower hand')}</button>
              )}
            </div>
          ))}
        </section>
      )}
      <section className="meet-panel-section">
        <h4>{t('In the meeting')} · {roster.length}</h4>
        {roster.map((person) => (
          <div key={person.id} className="meet-person">
            <span className="meet-person-name">
              {person.id === me ? t('{name} (you)', { name: person.name }) : person.name}
              {person.host && <small>{t('Organiser')}</small>}
            </span>
            <span className="meet-person-mic" title={person.muted ? t('Microphone off') : t('Microphone on')}>
              {person.muted ? <MicOff size={15} /> : <Mic size={15} />}
            </span>
            {host && person.id !== me && (
              <>
                {!person.muted && <button type="button" className="meet-text-button" onClick={() => onMute(person.id)}>{t('Mute')}</button>}
                <button type="button" className="meet-text-button meet-text-button--danger" onClick={() => onRemove(person)}>{t('Remove')}</button>
              </>
            )}
          </div>
        ))}
      </section>
    </>
  )
}

function Chat({ messages, me, onSend }) {
  const t = useT()
  const [text, setText] = useState('')
  const endRef = useRef(null)
  useEffect(() => {
    endRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages.length])
  const send = (event) => {
    event.preventDefault()
    if (!text.trim()) return
    onSend(text)
    setText('')
  }
  return (
    <>
      <p className="meet-panel-note">{t('Only people in the call see these messages. They are deleted when the call ends.')}</p>
      <div className="meet-chat-list">
        {messages.map((message) => (
          <div key={message.id} className="meet-chat-message">
            <div><strong>{message.from === me ? t('You') : message.name}</strong> <time>{timeOf(message.at)}</time></div>
            <p>{message.text}</p>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      <form className="meet-chat-form" onSubmit={send}>
        <input value={text} maxLength={500} onChange={(event) => setText(event.target.value)} placeholder={t('Send a message')} aria-label={t('Send a message')} />
        <button type="button" onClick={send} disabled={!text.trim()} title={t('Send')} aria-label={t('Send')}><Send size={16} /></button>
      </form>
    </>
  )
}

function Info({ link, room, onCopy }) {
  const t = useT()
  return (
    <section className="meet-panel-section">
      <h4>{t('Joining information')}</h4>
      <p className="meet-link">{link}</p>
      <button type="button" className="meet-text-button meet-text-button--primary" onClick={onCopy}><Copy size={15} /> {t('Copy joining info')}</button>
      <p className="meet-panel-note">{t('Meeting code: {room}', { room })}</p>
      <p className="meet-panel-note">{t('People who are not invited can ask to join. An organiser lets them in.')}</p>
    </section>
  )
}

export function DeviceSettings({ devices, selected, onChange, noiseReduction, onNoiseReduction, background, onBackground }) {
  const t = useT()
  const select = (kind, label) => {
    const list = devices.filter((device) => device.kind === kind)
    if (!list.length) return null
    return (
      <label className="meet-field">{label}
        <select value={selected[kind] || ''} onChange={(event) => onChange(kind, event.target.value)}>
          {list.map((device, index) => <option key={device.deviceId || index} value={device.deviceId}>{device.label || `${label} ${index + 1}`}</option>)}
        </select>
      </label>
    )
  }
  return (
    <section className="meet-panel-section">
      {select('audioinput', t('Microphone'))}
      {select('audiooutput', t('Speakers'))}
      {select('videoinput', t('Camera'))}
      {onBackground && backgroundSupported() && (
        <label className="meet-field">{t('Background')}
          <select value={background} onChange={(event) => onBackground(event.target.value)}>
            {IMAGE_BACKGROUNDS.map((item) => <option key={item.id} value={item.id}>{t(item.label)}</option>)}
            <option value="blur">{t('Blur my background')}</option>
            <option value="none">{t('No background')}</option>
          </select>
        </label>
      )}
      {onNoiseReduction && (
        <label className="meet-check">
          <input type="checkbox" checked={noiseReduction} onChange={(event) => onNoiseReduction(event.target.checked)} />
          {t('Reduce background noise')}
        </label>
      )}
    </section>
  )
}

function MeetingPanel({ panel, onClose, ...props }) {
  const t = useT()
  return (
    <aside className="meet-panel" aria-label={t(TITLES[panel])}>
      <header>
        <h3>{t(TITLES[panel])}</h3>
        <button type="button" onClick={onClose} title={t('Close')} aria-label={t('Close')}><X size={18} /></button>
      </header>
      <div className="meet-panel-body">
        {panel === 'people' && <PeopleList {...props.people} />}
        {panel === 'chat' && <Chat {...props.chat} />}
        {panel === 'info' && <Info {...props.info} />}
        {panel === 'settings' && <DeviceSettings {...props.settings} />}
      </div>
    </aside>
  )
}

export default MeetingPanel
