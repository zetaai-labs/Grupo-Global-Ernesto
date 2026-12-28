import { useEffect, useState } from 'react'
import { useLanguage, useT } from '../../../../i18n'
import './EuTenders.css'

/**
 * EU public tenders (client request, 28 Dec 2026): the widget of the EU Publications Office
 * (op.europa.eu, saved search 10793) inside the Intranet and the Extranet.
 * Their loader script is not run on our pages: it would see everything a signed-in person sees.
 * The widget page itself is shown in a frame instead (exactly what their loader would do), and only
 * its height message is used, so the frame grows with the list.
 */

const PORTAL = 'https://op.europa.eu'
const UUID = 'portal2012b13ff10432784d4e94e1112967851bc9'
const WIDGET_ID = '10793'
const WIDGET_TYPE = '8' // public procurement search results
// Languages the EU portal offers among ours; the others see it in English.
const PORTAL_LANGUAGES = ['es', 'en', 'fr']

function widgetUrl(language) {
  const lang = PORTAL_LANGUAGES.includes(language) ? language : 'en'
  return `${PORTAL}/o/opportal-widgets/widget.jsp?ns=${UUID}&widgetType=${WIDGET_TYPE}&id=${WIDGET_ID}&language=${lang}`
}

function EuTenders() {
  const t = useT()
  const language = useLanguage()
  const [height, setHeight] = useState(900)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const prefix = `${UUID}height:`
    const onMessage = (event) => {
      if (event.origin !== PORTAL || typeof event.data !== 'string' || !event.data.startsWith(prefix)) return
      const value = parseInt(event.data.slice(prefix.length), 10)
      if (Number.isFinite(value) && value > 100) setHeight(Math.min(value + 20, 20000))
      setLoaded(true)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  const src = widgetUrl(language)

  return (
    <section className="feature-page eut-page">
      <div className="feature-heading">
        <div>
          <div className="feature-eyebrow">{t('EUROPEAN UNION')}</div>
          <h1>{t('EU public tenders')}</h1>
          <p>{t('Public procurement opportunities from the EU Publications Office, kept up to date by the European Union.')}</p>
        </div>
        <a className="secondary-action eut-open" href={`${PORTAL}/es/web/public-procurement`} target="_blank" rel="noopener noreferrer">
          {t('Open on op.europa.eu')} ↗
        </a>
      </div>

      <div className="feature-panel eut-panel">
        {!loaded && <p className="eut-loading">{t('Loading the tenders from the EU portal…')}</p>}
        <iframe
          key={src}
          className="eut-frame"
          title={t('EU public tenders')}
          src={src}
          style={{ height }}
          loading="lazy"
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-forms"
          onLoad={() => setLoaded(true)}
        />
      </div>
      <p className="eut-source">{t('Source: Publications Office of the European Union (op.europa.eu). Grupo Global does not change this information.')}</p>
    </section>
  )
}

export default EuTenders
