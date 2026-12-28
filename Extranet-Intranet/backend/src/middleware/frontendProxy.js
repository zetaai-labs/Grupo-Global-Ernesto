import { createHash, timingSafeEqual } from 'node:crypto'
import net from 'node:net'

/**
 * The visitor's real address when the site runs as two services (Render: the frontend's nginx passes
 * /api on to the backend). Cloudflare tells the frontend who the visitor is; on the second hop the backend
 * would only see the frontend server. nginx sends the address in X-GG-Client-IP together with
 * X-GG-Proxy-Secret, and it is believed only when that secret equals FRONTEND_PROXY_SECRET, so nobody can
 * choose their own location by sending the header themselves. Off unless the secret is set (32+ characters).
 */
const digest = (value) => createHash('sha256').update(String(value)).digest()

export function frontendProxySecretValid(supplied) {
  const secret = process.env.FRONTEND_PROXY_SECRET || ''
  if (secret.length < 32 || !supplied) return false
  return timingSafeEqual(digest(supplied), digest(secret))
}

export function frontendProxyClient(req, _res, next) {
  const clientIp = String(req.get('x-gg-client-ip') || '').trim()
  if (net.isIP(clientIp) && frontendProxySecretValid(req.get('x-gg-proxy-secret'))) {
    Object.defineProperty(req, 'ip', { configurable: true, enumerable: true, get: () => clientIp })
  }
  return next()
}
