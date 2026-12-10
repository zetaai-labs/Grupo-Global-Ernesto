/**
 * Sign-in providers. Each one stays off (no button) until its client ID and secret are set.
 *   sso        a Grupo Global OIDC server, e.g. the WordPress OIDC plugin (Technical Spec §2.1)
 *   google     Google accounts and Google Workspace
 *   microsoft  Microsoft 365 / Entra ID work accounts and personal Microsoft accounts
 *   linkedin   LinkedIn ("Sign In with LinkedIn using OpenID Connect")
 * Callback address to register with each provider: <OAUTH_PUBLIC_URL>/api/auth/oidc/<id>/callback
 * (or set <ID>_REDIRECT_URI). The built-in SSO keeps its own OIDC_REDIRECT_URI.
 */

export const PROVIDER_IDS = ['sso', 'google', 'microsoft', 'linkedin']

// Microsoft's tenant for personal accounts (outlook.com, hotmail.com): Microsoft has verified those emails.
const MICROSOFT_CONSUMER_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad'
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const env = (name) => String(process.env[name] || '').trim()
const list = (name) => env(name).split(',').map((value) => value.trim().toLowerCase()).filter(Boolean)

function callback(id) {
  const own = env(`${id.toUpperCase()}_REDIRECT_URI`)
  if (own) return own
  const base = env('OAUTH_PUBLIC_URL').replace(/\/$/, '')
  return base ? `${base}/api/auth/oidc/${id}/callback` : ''
}

const verifiedEmail = (claims) => claims.email_verified === true || claims.email_verified === 'true'

const BUILDERS = {
  sso: () => ({
    label: env('OIDC_PROVIDER_NAME').slice(0, 60) || 'Grupo Global',
    issuer: env('OIDC_ISSUER'),
    clientId: env('OIDC_CLIENT_ID'),
    clientSecret: String(process.env.OIDC_CLIENT_SECRET || ''),
    redirectUri: env('OIDC_REDIRECT_URI'),
    scopes: env('OIDC_SCOPES') || 'openid email profile',
    pkce: true,
    emailTrusted: verifiedEmail,
  }),
  google: () => ({
    label: 'Google',
    // GOOGLE_ISSUER only for tests against a local stand-in provider.
    issuer: env('GOOGLE_ISSUER') || 'https://accounts.google.com',
    acceptedIssuers: env('GOOGLE_ISSUER') ? [env('GOOGLE_ISSUER')] : ['https://accounts.google.com', 'accounts.google.com'],
    clientId: env('GOOGLE_CLIENT_ID'),
    clientSecret: String(process.env.GOOGLE_CLIENT_SECRET || ''),
    redirectUri: callback('google'),
    scopes: 'openid email profile',
    pkce: true,
    emailTrusted: verifiedEmail,
  }),
  microsoft: () => {
    const tenant = env('MICROSOFT_TENANT') || 'common'
    const trusted = list('MICROSOFT_TRUSTED_TENANTS')
    // MICROSOFT_AUTHORITY only for tests against a local stand-in provider.
    const authority = (env('MICROSOFT_AUTHORITY') || 'https://login.microsoftonline.com').replace(/\/$/, '')
    return {
      label: 'Microsoft',
      issuer: `${authority}/${encodeURIComponent(tenant)}/v2.0`,
      // "common" and "organizations" publish a template issuer; the real one carries the account's tenant.
      issuerTemplate: `${authority}/{tenantid}/v2.0`,
      tenantIssuer: (value) => {
        const prefix = `${authority}/`
        const tid = String(value).startsWith(prefix) && String(value).endsWith('/v2.0') ? String(value).slice(prefix.length, -'/v2.0'.length) : ''
        return GUID.test(tid)
      },
      clientId: env('MICROSOFT_CLIENT_ID'),
      clientSecret: String(process.env.MICROSOFT_CLIENT_SECRET || ''),
      redirectUri: callback('microsoft'),
      scopes: 'openid email profile',
      pkce: true,
      // Microsoft work accounts can carry an email nobody checked, so it counts only when Microsoft
      // vouches for it (email_verified / xms_edov), for personal accounts, or for tenants we trust.
      emailTrusted: (claims) => verifiedEmail(claims) || claims.xms_edov === true || claims.xms_edov === '1'
        || claims.tid === MICROSOFT_CONSUMER_TENANT || trusted.includes(String(claims.tid || '').toLowerCase()),
    }
  },
  linkedin: () => ({
    label: 'LinkedIn',
    // LINKEDIN_ISSUER only for tests against a local stand-in provider.
    issuer: env('LINKEDIN_ISSUER') || 'https://www.linkedin.com/oauth',
    clientId: env('LINKEDIN_CLIENT_ID'),
    clientSecret: String(process.env.LINKEDIN_CLIENT_SECRET || ''),
    redirectUri: callback('linkedin'),
    scopes: 'openid email profile',
    // LinkedIn web apps do not take PKCE; state and nonce still protect the flow.
    pkce: false,
    emailTrusted: verifiedEmail,
  }),
}

/** Settings for one provider, or null if the id is unknown. */
export function providerSettings(id) {
  if (!PROVIDER_IDS.includes(id)) return null
  return { id, ...BUILDERS[id]() }
}
