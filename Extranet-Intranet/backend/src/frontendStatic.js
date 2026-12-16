import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'

/**
 * Optional single-app hosting (Plesk Node.js, any host without nginx): when FRONTEND_DIST points to the
 * built frontend (`npm run build` → frontend/dist), the backend also serves the screens, with the same
 * security headers as frontend/deploy/security-headers.conf. Unset, nothing changes.
 */
const PAGE_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'credentialless',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob: https:; media-src 'self' blob: https:; connect-src 'self' ws: wss: https:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
}

const NO_CACHE = new Set(['/index.html', '/sw.js', '/manifest.webmanifest'])

/** On Render (RENDER=true) the build step leaves the screens in frontend/dist, next to this backend. */
const RENDER_DIST = fileURLToPath(new URL('../../frontend/dist', import.meta.url))

/** The built frontend folder, or null when single-app hosting is off or the folder is missing. */
export function frontendDir() {
  const dir = process.env.FRONTEND_DIST || (process.env.RENDER === 'true' ? RENDER_DIST : '')
  if (!dir) return null
  const resolved = path.resolve(dir)
  return fs.existsSync(path.join(resolved, 'index.html')) ? resolved : null
}

export function serveFrontend(app, dir) {
  const setPageHeaders = (res) => { for (const [name, value] of Object.entries(PAGE_HEADERS)) res.setHeader(name, value) }

  app.use(express.static(dir, {
    index: false,
    setHeaders: (res, filePath) => {
      setPageHeaders(res)
      const name = `/${path.relative(dir, filePath).split(path.sep).join('/')}`
      if (name.startsWith('/assets/')) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
      else if (NO_CACHE.has(name)) res.setHeader('Cache-Control', 'no-cache')
      if (name === '/manifest.webmanifest') res.setHeader('Content-Type', 'application/manifest+json')
    },
  }))

  // Every other page address (/intranet/overview, /login…) is the single-page app. API and socket paths keep their 404s.
  app.get(/^\/(?!api\/|api$|socket\.io\/).*/, (_req, res) => {
    setPageHeaders(res)
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(path.join(dir, 'index.html'))
  })
}
