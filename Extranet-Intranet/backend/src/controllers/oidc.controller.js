import { createCipheriv, createDecipheriv, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'
import { config } from '../config/env.js'
import { query } from '../config/database.js'
import { MFA_REQUIRED_ROLES } from '../config/roles.js'
import { audit, sessionResponse, USER_FIELDS } from './auth.controller.js'
import { authorizationUrl, enabledProviders, exchangeCode, oidcConfigured, oidcProviderName, verifyIdToken } from '../integrations/oidc/oidcClient.js'
import { providerSettings } from '../integrations/oidc/providers.js'
import { newAccessToken } from '../services/kyc.service.js'

/**
 * Single sign-on routes. The session token never appears in a URL: the callback leaves a short-lived
 * encrypted cookie, and the login page exchanges it once through a same-site POST.
 */

const FLOW_COOKIE = 'gg_oidc_flow'
const RESULT_COOKIE = 'gg_oidc_result'
// A new company registering "with Google/Microsoft": the provider proves the contact's name and email.
const SIGNUP_COOKIE = 'gg_oidc_signup'
const SIGNUP_SECONDS = 3600
const COOKIE_PATH = '/api/auth/oidc'
const FLOW_SECONDS = 600
const RESULT_SECONDS = 60
/** These accounts may use SSO only with their own MFA on top, since the provider's login alone is not enough. */
const SSO_NEEDS_MFA = [...MFA_REQUIRED_ROLES, 'investor']

const cookieKey = () => Buffer.from(hkdfSync('sha256', config.jwtSecret, Buffer.alloc(0), 'gg-oidc-cookie-v1', 32))

function seal(purpose, payload, seconds) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', cookieKey(), iv)
  cipher.setAAD(Buffer.from(purpose))
  const body = Buffer.concat([cipher.update(JSON.stringify({ ...payload, exp: Date.now() + seconds * 1000 }), 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), body].map((part) => part.toString('base64url')).join('.')
}

function unseal(purpose, value) {
  try {
    const [iv, tag, body] = String(value).split('.').map((part) => Buffer.from(part, 'base64url'))
    const decipher = createDecipheriv('aes-256-gcm', cookieKey(), iv)
    decipher.setAAD(Buffer.from(purpose))
    decipher.setAuthTag(tag)
    const payload = JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8'))
    return payload.exp > Date.now() ? payload : null
  } catch {
    return null
  }
}

function readCookie(req, name) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const index = part.indexOf('=')
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim()
  }
  return null
}

const cookieOptions = (maxAge) => ({
  httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: COOKIE_PATH, maxAge: maxAge * 1000,
})
const clearCookie = (res, name) => res.clearCookie(name, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: COOKIE_PATH })
const loginPage = () => config.frontendOrigin.split(',')[0].trim().replace(/\/$/, '')
const WORKSPACES = ['intranet', 'extranet']
const workspaceParam = (value) => (WORKSPACES.includes(value) ? `&workspace=${value}` : '')
const backToLogin = (res, code, workspace) => res.redirect(302, `${loginPage()}/login?sso_error=${code}${workspaceParam(workspace)}`)

function sameValue(a, b) {
  const left = Buffer.from(String(a))
  const right = Buffer.from(String(b))
  return left.length === right.length && timingSafeEqual(left, right)
}

const ssoAllowed = (user) => !SSO_NEEDS_MFA.includes(user.role) || Boolean(user.mfa_enabled)

/** Which sign-in buttons to show. "enabled"/"provider" describe the Grupo Global SSO, as before. */
export function oidcStatus(_req, res) {
  const enabled = oidcConfigured('sso')
  const providers = enabledProviders().map(({ id, label }) => ({ id, label }))
  return res.json({ data: { enabled, provider: enabled ? oidcProviderName() : null, providers } })
}

/** /oidc/start and /oidc/callback are the Grupo Global SSO; /oidc/:provider/... are the others. */
const providerFrom = (req) => providerSettings(req.params.provider || 'sso')

async function findLinkedUser(provider, issuer, subject) {
  if (provider.id === 'sso') {
    return (await query(`${USER_FIELDS} WHERE u.oidc_issuer = $1 AND u.oidc_subject = $2 AND u.status = 'active'`, [issuer, subject])).rows[0]
  }
  return (await query(
    `${USER_FIELDS} WHERE u.status = 'active' AND u.id = (SELECT user_id FROM user_identities WHERE issuer = $1 AND subject = $2)`,
    [issuer, subject],
  )).rows[0]
}

/** Binds the account to this provider identity. False if it is already bound to a different one. */
async function linkUser(provider, user, issuer, subject) {
  if (provider.id === 'sso') {
    const linked = await query(
      `UPDATE users SET oidc_issuer = $2, oidc_subject = $3, oidc_linked_at = now() WHERE id = $1 AND oidc_subject IS NULL`,
      [user.id, issuer, subject],
    )
    return linked.rowCount > 0
  }
  const linked = await query(
    `INSERT INTO user_identities (id, user_id, provider, issuer, subject) VALUES (gen_random_uuid(), $1, $2, $3, $4)
     ON CONFLICT DO NOTHING`,
    [user.id, provider.id, issuer, subject],
  )
  return linked.rowCount > 0
}

const backToRegister = (res, code) => res.redirect(302, `${loginPage()}/onboarding?sso_error=${code}`)

export async function oidcStart(req, res) {
  const provider = providerFrom(req)
  const workspace = WORKSPACES.includes(req.query.workspace) ? req.query.workspace : null
  // Registering is offered with the public providers only (Google, Microsoft, LinkedIn), not the staff SSO.
  const register = req.query.purpose === 'register' && provider?.id !== 'sso'
  if (!provider || !oidcConfigured(provider)) return register ? backToRegister(res, 'unavailable') : backToLogin(res, 'unavailable', workspace)
  const flow = {
    provider: provider.id,
    workspace,
    register,
    state: randomBytes(32).toString('base64url'),
    nonce: randomBytes(32).toString('base64url'),
    verifier: randomBytes(48).toString('base64url'),
  }
  try {
    const url = await authorizationUrl(flow, provider)
    res.cookie(FLOW_COOKIE, seal(FLOW_COOKIE, flow, FLOW_SECONDS), cookieOptions(FLOW_SECONDS))
    return res.redirect(302, url)
  } catch {
    return register ? backToRegister(res, 'unavailable') : backToLogin(res, 'unavailable', workspace)
  }
}

export async function oidcCallback(req, res) {
  const flow = unseal(FLOW_COOKIE, readCookie(req, FLOW_COOKIE))
  clearCookie(res, FLOW_COOKIE)
  const provider = providerFrom(req)
  const workspace = flow?.workspace
  if (!provider || !oidcConfigured(provider)) return backToLogin(res, 'unavailable', workspace)
  if (!flow || flow.provider !== provider.id || typeof req.query.state !== 'string' || !sameValue(flow.state, req.query.state)) {
    await audit(null, 'SSO_LOGIN_REJECTED', { reason: 'state', provider: provider.id })
    return backToLogin(res, 'failed', workspace)
  }
  if (req.query.error) return backToLogin(res, 'denied', workspace)
  if (typeof req.query.code !== 'string' || !req.query.code || req.query.code.length > 4096) return backToLogin(res, 'failed', workspace)

  let claims
  try {
    claims = await verifyIdToken(await exchangeCode(req.query.code, flow.verifier, provider), flow.nonce, provider)
  } catch {
    await audit(null, 'SSO_LOGIN_REJECTED', { reason: 'token', provider: provider.id })
    return backToLogin(res, 'failed', workspace)
  }

  // An account is bound to the provider's permanent subject on its first SSO sign-in.
  // After that only that subject can open it, whatever email the provider later reports.
  const issuer = String(claims.iss)
  const subject = String(claims.sub)

  if (flow.register) {
    // Only a provider-verified email is used. Nothing is created yet: the applicant still fills in the
    // company. After approval, signing in with the same provider and email opens the new account.
    if (!provider.emailTrusted(claims) || typeof claims.email !== 'string') return backToRegister(res, 'not_verified')
    const email = claims.email.trim().toLowerCase()
    const existing = await query('SELECT 1 FROM users WHERE LOWER(email) = $1', [email])
    if (existing.rowCount) return res.redirect(302, `${loginPage()}/login?sso_error=account_exists`)
    const name = String(claims.name || [claims.given_name, claims.family_name].filter(Boolean).join(' ') || '').trim().slice(0, 255)
    res.cookie(SIGNUP_COOKIE, seal(SIGNUP_COOKIE, { provider: provider.id, label: provider.label, email, name }, SIGNUP_SECONDS), cookieOptions(SIGNUP_SECONDS))
    await audit(null, 'REGISTRATION_IDENTITY_VERIFIED', { provider: provider.id })
    return res.redirect(302, `${loginPage()}/onboarding?sso=1`)
  }

  let user = await findLinkedUser(provider, issuer, subject)

  if (!user) {
    // First sign-in: only a provider-verified email can match an account. Accounts are never created here.
    if (!provider.emailTrusted(claims) || typeof claims.email !== 'string') {
      await audit(null, 'SSO_LOGIN_REJECTED', { reason: 'email_not_verified', provider: provider.id })
      return backToLogin(res, 'not_allowed', workspace)
    }
    user = (await query(`${USER_FIELDS} WHERE LOWER(u.email) = LOWER($1) AND u.status = 'active'`, [claims.email.trim()])).rows[0]
    if (user && ssoAllowed(user)) {
      if (!(await linkUser(provider, user, issuer, subject))) {
        await audit(user.id, 'SSO_LOGIN_REJECTED', { reason: 'linked_to_another_identity', provider: provider.id })
        return backToLogin(res, 'not_allowed', workspace)
      }
      await audit(user.id, 'SSO_ACCOUNT_LINKED', { provider: provider.id })
    }
  }
  if (!user && provider.emailTrusted(claims) && typeof claims.email === 'string') {
    // A company that registered but is not approved yet has no account: tell the applicant it is waiting
    // for review instead of "not linked". The provider proved the email, so nothing leaks to a stranger.
    // Not sent yet (details or documents missing): back to the registration page to finish it, with a fresh
    // private link (only a hash of the old one is kept). Sent: the "waiting for approval" pop-up.
    const pending = await query(
      `SELECT a.application_id, a.submitted_at FROM kyc_applications a JOIN organizations o ON o.org_id = a.org_id
       WHERE LOWER(a.contact_email) = LOWER($1) AND o.verification_status = 'PENDING'
       ORDER BY a.submitted_at IS NOT NULL DESC, a.created_at DESC LIMIT 1`,
      [claims.email.trim()],
    )
    const application = pending.rows[0]
    if (application && !application.submitted_at) {
      const { token, hash } = newAccessToken()
      await query('UPDATE kyc_applications SET access_token_hash = $2 WHERE application_id = $1', [application.application_id, hash])
      await audit(null, 'KYC_REGISTRATION_RESUMED', { provider: provider.id })
      return res.redirect(302, `${loginPage()}/onboarding?ref=${token}&resume=1`)
    }
    if (application) {
      await audit(null, 'SSO_LOGIN_REJECTED', { reason: 'application_pending', provider: provider.id })
      return backToLogin(res, 'pending_approval', workspace)
    }
  }
  if (!user || !ssoAllowed(user)) {
    await audit(user?.id || null, 'SSO_LOGIN_REJECTED', { reason: user ? 'mfa_required' : 'no_account', provider: provider.id })
    return backToLogin(res, 'not_allowed', workspace)
  }

  await audit(user.id, 'LOGIN_SUCCESS', { method: 'oidc', provider: provider.id })
  res.cookie(RESULT_COOKIE, seal(RESULT_COOKIE, { user_id: user.id }, RESULT_SECONDS), cookieOptions(RESULT_SECONDS))
  return res.redirect(302, `${loginPage()}/login?sso=1${workspaceParam(workspace)}`)
}

/** The verified name and email for the registration form (after "Register with Google/Microsoft"). */
export function oidcSignupProfile(req, res) {
  const profile = readSignupProfile(req)
  if (!profile) return res.status(404).json({ message: 'Your Google or Microsoft sign-in expired. Please try again.' })
  return res.json({ data: { provider: profile.provider, label: profile.label, email: profile.email, name: profile.name } })
}

export function readSignupProfile(req) {
  return unseal(SIGNUP_COOKIE, readCookie(req, SIGNUP_COOKIE))
}

export function clearSignupProfile(res) {
  clearCookie(res, SIGNUP_COOKIE)
}

export async function oidcComplete(req, res) {
  const result = unseal(RESULT_COOKIE, readCookie(req, RESULT_COOKIE))
  clearCookie(res, RESULT_COOKIE)
  if (!result) return res.status(401).json({ message: 'Single sign-on could not be completed. Please try again.' })
  const { rows } = await query(`${USER_FIELDS} WHERE u.id = $1 AND u.status = 'active'`, [result.user_id])
  if (!rows[0] || !ssoAllowed(rows[0])) return res.status(401).json({ message: 'Single sign-on could not be completed. Please try again.' })
  return res.json({ data: await sessionResponse(rows[0], req, 'single_sign_on') })
}
