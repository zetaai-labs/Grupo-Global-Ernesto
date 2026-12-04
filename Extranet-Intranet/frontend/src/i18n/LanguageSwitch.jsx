import { LANGUAGES, setLanguage, useLanguage } from './index'
import './LanguageSwitch.css'

/** One small language menu (EN ▾) instead of a row of buttons. */
function LanguageSwitch({ className = '' }) {
  const current = useLanguage()
  return (
    <label className={`language-switch ${className}`} title="Language / Idioma">
      <span aria-hidden="true">🌐</span>
      <select
        aria-label="Language / Idioma"
        value={current}
        onChange={(event) => setLanguage(event.target.value)}
      >
        {LANGUAGES.map((language) => (
          <option key={language.code} value={language.code} lang={language.code}>
            {language.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export default LanguageSwitch
