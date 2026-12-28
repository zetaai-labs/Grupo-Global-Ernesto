/*
 * Where the "Sign in" and "Register" buttons go: the Grupo Global platform (Intranet / Extranet).
 * On the company's own domain the app is expected at app.<domain>; anywhere else (preview, Render)
 * the current demo address is used. Change APP_URL here if the platform moves.
 */
window.GG_CONFIG = (function () {
  var host = window.location.hostname
  var onOwnDomain = /(^|\.)grupoglobalplataformabilateral\.com\.es$/.test(host)
  return {
    APP_URL: onOwnDomain
      ? 'https://app.grupoglobalplataformabilateral.com.es'
      : 'https://grupo-global-ernesto-1.onrender.com',
  }
})()
