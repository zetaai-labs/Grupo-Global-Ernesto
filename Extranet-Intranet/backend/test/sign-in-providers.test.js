import { describe, it, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync } from 'node:crypto'
import http from 'node:http'
import jwt from 'jsonwebtoken'
import request from 'supertest'
import { app } from './helpers.js'
import { query } from '../src/config/database.js'
import { resetOidcCache } from '../src/integrations/oidc/oidcClient.js'

// Sign in with Google, Microsoft and LinkedIn, against a local stand-in for each provider.
// A dedicated account, because other test files run in parallel with the seeded accounts.
const EMAIL = 'sign-in-providers@example.test'
const TENANT = '11111111-2222-3333-4444-555555555555'
const NAMES = ['GOOGLE_ISSUER', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'MICROSOFT_AUTHORITY', 'MICROSOFT_CLIENT_ID',
  'MICROSOFT_CLIENT_SECRET', 'MICROSOFT_TENANT', 'MICROSOFT_TRUSTED_TENANTS', 'LINKEDIN_ISSUER', 'LINKEDIN_CLIENT_ID',
  'LINKEDIN_CLIENT_SECRET', 'OAUTH_PUBLIC_URL']
const saved = Object.fromEntries(NAMES.map((name) => [name, process.env[name]]))
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' }

let server
let base
let token // what the stand-in puts in the next ID token
let lastTokenRequest
let userId

const cookieFrom = (response, name) => (response.headers['set-cookie'] || []).map((value) => value.split(';')[0]).find((value) => value.startsWith(`${name}=`) && value.length > name.length + 1)
const errorOf = (response) => new URL(response.headers.location).searchParams.get('sso_error')

async function signIn(id, { workspace, callbackAs } = {}) {
  const start = await request(app).get(`/api/auth/oidc/${id}/start`).query(workspace ? { workspace } : {})
  assert.equal(start.status, 302)
  const url = new URL(start.headers.location)
  token.nonce = token.nonce ?? url.searchParams.get('nonce')
  token.challenge = url.searchParams.get('code_challenge')
  const callback = await request(app).get(`/api/auth/oidc/${callbackAs || id}/callback`)
    .query({ code: 'code', state: url.searchParams.get('state') }).set('Cookie', cookieFrom(start, 'gg_oidc_flow'))
  return { url, callback }
}

before(async () => {
  server = http.createServer((req, res) => {
    const send = (body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)) }
    const discovery = (prefix, issuer, methods = ['client_secret_basic']) => send({
      issuer, authorization_endpoint: `${base}${prefix}/authorize`, token_endpoint: `${base}${prefix}/token`, jwks_uri: `${base}/jwks`, token_endpoint_auth_methods_supported: methods,
    })
    if (req.url === '/google/.well-known/openid-configuration') return discovery('/google', `${base}/google`)
    if (req.url === '/ms/common/v2.0/.well-known/openid-configuration') return discovery('/ms', `${base}/ms/{tenantid}/v2.0`)
    if (req.url === '/linkedin/.well-known/openid-configuration') return discovery('/linkedin', `${base}/linkedin`, ['client_secret_post'])
    if (req.url === '/jwks') return send({ keys: [jwk] })
    if (req.url.endsWith('/token')) {
      let raw = ''
      req.on('data', (chunk) => { raw += chunk })
      req.on('end', () => {
        lastTokenRequest = { form: new URLSearchParams(raw), authorization: req.headers.authorization }
        const verifier = lastTokenRequest.form.get('code_verifier')
        if (token.challenge && createHash('sha256').update(String(verifier)).digest('base64url') !== token.challenge) return send({ error: 'invalid_grant' }, 400)
        const claims = { sub: token.sub, email: token.email, nonce: token.nonce, ...token.claims }
        return send({ id_token: jwt.sign(claims, privateKey, { algorithm: 'RS256', keyid: 'k1', issuer: token.issuer, audience: token.audience, expiresIn: 300 }) })
      })
      return undefined
    }
    return send({}, 404)
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  base = `http://127.0.0.1:${server.address().port}`
  Object.assign(process.env, {
    OAUTH_PUBLIC_URL: 'http://localhost:5173',
    GOOGLE_ISSUER: `${base}/google`, GOOGLE_CLIENT_ID: 'google-client', GOOGLE_CLIENT_SECRET: 'google-secret',
    MICROSOFT_AUTHORITY: `${base}/ms`, MICROSOFT_CLIENT_ID: 'ms-client', MICROSOFT_CLIENT_SECRET: 'ms-secret', MICROSOFT_TENANT: 'common', MICROSOFT_TRUSTED_TENANTS: '',
    LINKEDIN_ISSUER: `${base}/linkedin`, LINKEDIN_CLIENT_ID: 'li-client', LINKEDIN_CLIENT_SECRET: 'li-secret',
  })
  resetOidcCache()
  userId = (await query(
    `INSERT INTO users (name, email, password_hash, role_id, status)
     SELECT 'Sign-in Providers Test', $1, 'no-password', id, 'active' FROM roles WHERE name = 'partner'
     ON CONFLICT (email) DO UPDATE SET status = 'active' RETURNING id`,
    [EMAIL],
  )).rows[0].id
  await query('DELETE FROM user_identities WHERE user_id = $1', [userId])
})

after(async () => {
  await query('DELETE FROM users WHERE id = $1', [userId])
  for (const name of NAMES) {
    if (saved[name] === undefined) delete process.env[name]
    else process.env[name] = saved[name]
  }
  resetOidcCache()
  await new Promise((resolve) => server.close(resolve))
})

const google = (extra = {}) => ({ issuer: `${base}/google`, audience: 'google-client', sub: 'google-1', email: EMAIL, claims: { email_verified: true, azp: 'google-client' }, ...extra })
const microsoft = (extra = {}) => ({ issuer: `${base}/ms/${TENANT}/v2.0`, audience: 'ms-client', sub: 'ms-1', email: EMAIL, claims: { tid: TENANT }, ...extra })

describe('sign in with Google, Microsoft and LinkedIn', () => {
  beforeEach(() => { token = google() })

  it('shows a button only for providers that are set up', async () => {
    const ids = (await request(app).get('/api/auth/oidc/status')).body.data.providers.map((p) => p.id)
    for (const id of ['google', 'microsoft', 'linkedin']) assert.ok(ids.includes(id), id)
    const secret = process.env.LINKEDIN_CLIENT_SECRET
    delete process.env.LINKEDIN_CLIENT_SECRET
    assert.equal((await request(app).get('/api/auth/oidc/status')).body.data.providers.some((p) => p.id === 'linkedin'), false)
    assert.equal(errorOf(await request(app).get('/api/auth/oidc/linkedin/start')), 'unavailable')
    process.env.LINKEDIN_CLIENT_SECRET = secret
    assert.equal(errorOf(await request(app).get('/api/auth/oidc/facebook/start')), 'unavailable')
  })

  it('Google: links the existing account, keeps the chosen workspace, and signs in', async () => {
    const { url, callback } = await signIn('google', { workspace: 'extranet' })
    assert.equal(url.searchParams.get('redirect_uri'), 'http://localhost:5173/api/auth/oidc/google/callback')
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
    assert.match(callback.headers.location, /\/login\?sso=1&workspace=extranet$/)
    const link = (await query('SELECT provider, subject FROM user_identities WHERE user_id = $1', [userId])).rows
    assert.deepEqual(link.map((row) => [row.provider, row.subject]), [['google', 'google-1']])
    const done = await request(app).post('/api/auth/oidc/complete').set('Cookie', cookieFrom(callback, 'gg_oidc_result'))
    assert.equal(done.status, 200)
    assert.equal(done.body.data.user.email, EMAIL)

    // A different Google identity with the same email cannot take the account over.
    token = google({ sub: 'google-2' })
    assert.equal(errorOf((await signIn('google')).callback), 'not_allowed')
  })

  it('refuses a callback for a different provider than the one started', async () => {
    const { callback } = await signIn('google', { callbackAs: 'microsoft' })
    assert.equal(errorOf(callback), 'failed')
  })

  it('Microsoft: trusts the email only when Microsoft vouches for it, and checks the tenant', async () => {
    token = microsoft()
    assert.equal(errorOf((await signIn('microsoft')).callback), 'not_allowed', 'unverified work email')

    token = microsoft({ issuer: `${base}/ms/99999999-2222-3333-4444-555555555555/v2.0` })
    assert.equal(errorOf((await signIn('microsoft')).callback), 'failed', 'issuer of another tenant')

    token = microsoft({ claims: { tid: TENANT, xms_edov: true } })
    assert.match((await signIn('microsoft')).callback.headers.location, /sso=1$/)

    // Once linked, the same identity signs in by its subject.
    token = microsoft({ email: 'changed@example.test' })
    assert.match((await signIn('microsoft')).callback.headers.location, /sso=1$/)
  })

  it('LinkedIn: no PKCE, client secret in the body', async () => {
    token = { issuer: `${base}/linkedin`, audience: 'li-client', sub: 'li-1', email: EMAIL, claims: { email_verified: true } }
    const { url, callback } = await signIn('linkedin')
    assert.equal(url.searchParams.get('code_challenge'), null)
    assert.equal(lastTokenRequest.form.get('code_verifier'), null)
    assert.equal(lastTokenRequest.form.get('client_secret'), 'li-secret')
    assert.match(callback.headers.location, /sso=1$/)
  })

  it('the admin can remove all sign-in links of a user', async () => {
    const admin = (await request(app).post('/api/auth/login').send({ email: 'admin@gmail.com', password: process.env.SEED_USER_PASSWORD })).body.data
    assert.equal((await request(app).delete(`/api/users/${userId}/sso-link`).set('Authorization', `Bearer ${admin.token}`)).status, 200)
    assert.equal((await query('SELECT count(*)::int AS n FROM user_identities WHERE user_id = $1', [userId])).rows[0].n, 0)
  })
})
