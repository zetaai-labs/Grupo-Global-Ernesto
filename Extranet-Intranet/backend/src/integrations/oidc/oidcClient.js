import { createHash, createPublicKey } from 'node:crypto'
import jwt from 'jsonwebtoken'

import { providerSettings, PROVIDER_IDS } from './providers.js'

/**
 * OpenID Connect sign-in (Technical Spec §2.1) using the authorization code flow with PKCE.
 * Works with any standard provider: a WordPress OIDC server, Google, Microsoft and LinkedIn (see providers.js).
 * Each provider is off until its client ID, secret and callback address are set.
 */

const TIMEOUT_MS = 8000
const MAX_RESPONSE_BYTES = 1024 * 1024
const CACHE_MS = 60 * 60 * 1000
const JWKS_REFRESH_MS = 30 * 1000
const ALLOWED_ALGORITHMS = ['RS256', 'ES256']

const discoveryCache = new Map()
const jwksCache = new Map()

export function resetOidcCache() {
  discoveryCache.clear()
  jwksCache.clear()
}

/** HTTPS only, except plain HTTP to this machine outside production. */
function safeUrl(value) {
  const url = new URL(value)
  if (url.username || url.password) throw new Error('Credentials are not allowed in OIDC URLs.')
  const local = ['localhost', '127.0.0.1'].includes(url.hostname)
  if (url.protocol === 'https:' || (url.protocol === 'http:' && local && process.env.NODE_ENV !== 'production')) return url
  throw new Error('OIDC URLs must use HTTPS.')
}

const resolve = (provider) => (typeof provider === 'string' || provider === undefined ? providerSettings(provider || 'sso') : provider)

export function oidcConfigured(provider) {
  const s = resolve(provider)
  if (!s || !s.issuer || !s.clientId || !s.clientSecret || !s.redirectUri) return false
  try {
    safeUrl(s.issuer)
    safeUrl(s.redirectUri)
    return true
  } catch {
    return false
  }
}

/** The providers that are switched on, in button order. */
export const enabledProviders = () => PROVIDER_IDS.map(providerSettings).filter((s) => oidcConfigured(s))

export const oidcProviderName = () => providerSettings('sso').label

async function fetchJson(url, options = {}) {
  const response = await fetch(safeUrl(url), { ...options, redirect: 'error', signal: AbortSignal.timeout(TIMEOUT_MS) })
  const text = await response.text()
  if (Buffer.byteLength(text) > MAX_RESPONSE_BYTES) throw new Error('OIDC response is too large.')
  if (!response.ok) throw new Error(`OIDC request failed (${response.status}).`)
  return JSON.parse(text)
}

async function discovery(s) {
  const cached = discoveryCache.get(s.issuer)
  if (cached && cached.expires > Date.now()) return cached.document
  const document = await fetchJson(`${s.issuer.replace(/\/$/, '')}/.well-known/openid-configuration`)
  const issuerOk = document.issuer === s.issuer
    || (s.issuerTemplate && (document.issuer === s.issuerTemplate || s.tenantIssuer(document.issuer)))
  if (!issuerOk) throw new Error('OIDC issuer does not match.')
  for (const key of ['authorization_endpoint', 'token_endpoint', 'jwks_uri']) safeUrl(document[key])
  discoveryCache.set(s.issuer, { document, expires: Date.now() + CACHE_MS })
  return document
}

export const pkceChallenge = (verifier) => createHash('sha256').update(verifier).digest('base64url')

export async function authorizationUrl({ state, nonce, verifier }, provider) {
  const s = resolve(provider)
  const url = new URL((await discovery(s)).authorization_endpoint)
  url.search = new URLSearchParams({
    ...Object.fromEntries(url.searchParams),
    response_type: 'code',
    client_id: s.clientId,
    redirect_uri: s.redirectUri,
    scope: s.scopes,
    state,
    nonce,
    ...(s.pkce ? { code_challenge: pkceChallenge(verifier), code_challenge_method: 'S256' } : {}),
  }).toString()
  return url.toString()
}

export async function exchangeCode(code, verifier, provider) {
  const s = resolve(provider)
  const document = await discovery(s)
  const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: s.redirectUri })
  if (s.pkce) body.set('code_verifier', verifier)
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }
  const methods = document.token_endpoint_auth_methods_supported || ['client_secret_basic']
  if (methods.includes('client_secret_basic')) {
    headers.Authorization = `Basic ${Buffer.from(`${encodeURIComponent(s.clientId)}:${encodeURIComponent(s.clientSecret)}`).toString('base64')}`
  } else {
    body.set('client_id', s.clientId)
    body.set('client_secret', s.clientSecret)
  }
  const tokens = await fetchJson(document.token_endpoint, { method: 'POST', headers, body })
  if (typeof tokens.id_token !== 'string') throw new Error('The provider did not return an ID token.')
  return tokens.id_token
}

async function signingKey(s, kid, alg) {
  const { jwks_uri: uri } = await discovery(s)
  const find = (keys) => keys.find((key) => (!kid || key.kid === kid) && (!key.use || key.use === 'sig') && (!key.alg || key.alg === alg) && key.kty === (alg === 'RS256' ? 'RSA' : 'EC'))
  const cached = jwksCache.get(uri)
  const fresh = cached && cached.expires > Date.now()
  let key = fresh ? find(cached.keys) : null
  if (!key && (!cached || Date.now() - cached.fetched > JWKS_REFRESH_MS || !fresh)) {
    const body = await fetchJson(uri)
    const keys = Array.isArray(body.keys) ? body.keys : []
    jwksCache.set(uri, { keys, fetched: Date.now(), expires: Date.now() + CACHE_MS })
    key = find(keys)
  }
  if (!key) throw new Error('No matching OIDC signing key.')
  return createPublicKey({ key, format: 'jwk' })
}

/**
 * The issuers a token may carry. A Microsoft "common" sign-in names the account's own tenant;
 * a single-tenant setup accepts only that tenant.
 */
function expectedIssuers(s, document, decoded) {
  if (!s.issuerTemplate) return s.acceptedIssuers || [s.issuer]
  if (document.issuer !== s.issuerTemplate) return [document.issuer]
  const tid = String(decoded?.payload?.tid || '')
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(tid)) throw new Error('OIDC token has no valid tenant.')
  return [s.issuerTemplate.replace('{tenantid}', tid)]
}

/** Verifies signature, issuer, audience, expiry and nonce, and returns the claims. */
export async function verifyIdToken(idToken, nonce, provider) {
  const s = resolve(provider)
  const decoded = jwt.decode(idToken, { complete: true })
  const alg = decoded?.header?.alg
  if (!ALLOWED_ALGORITHMS.includes(alg)) throw new Error('OIDC token algorithm is not allowed.')
  const key = await signingKey(s, decoded.header.kid, alg)
  const claims = jwt.verify(idToken, key, { algorithms: [alg], issuer: expectedIssuers(s, await discovery(s), decoded), audience: s.clientId, clockTolerance: 60 })
  if (!claims.sub) throw new Error('OIDC token has no subject.')
  if (claims.nonce !== nonce) throw new Error('OIDC nonce does not match.')
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud]
  if ((audiences.length > 1 || claims.azp) && claims.azp !== s.clientId) throw new Error('OIDC authorized party does not match.')
  return claims
}
