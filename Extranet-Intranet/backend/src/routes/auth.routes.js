import { Router } from 'express'
import { deleteAvatar, receiveAvatar, saveAvatar } from '../controllers/profile.controller.js'
import { rateLimit } from 'express-rate-limit'
import {
  login,
  me,
  logout,
  mfaSetup,
  mfaEnable,
  mfaDisable,
  mfaVerify,
  requestPasswordReset,
  confirmPasswordReset,
  changePassword,
  logoutEverywhere,
} from '../controllers/auth.controller.js'
import {
  listKeys,
  loginOptions,
  loginVerify,
  registerOptions,
  registerVerify,
  removeKey,
} from '../controllers/webauthn.controller.js'
import { oidcCallback, oidcComplete, oidcSignupProfile, oidcStart, oidcStatus } from '../controllers/oidc.controller.js'
import { authenticate } from '../middleware/authenticate.js'
import { exportMyData } from '../controllers/users.controller.js'
import { acceptPrivacy, myConsents, withdrawPrivacy } from '../controllers/consent.controller.js'

const router = Router()

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Strict in production; relaxed locally so demos/tests can switch accounts freely.
  limit: Number(process.env.LOGIN_RATE_LIMIT || (process.env.NODE_ENV === 'production' ? 10 : 100)),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  // Only failed attempts count: someone who signs in, registers or switches accounts is never locked out.
  skipSuccessfulRequests: true,
  message: { message: 'Too many login attempts. Please try again later.' },
})

// "Continue with Google / Microsoft": the provider checks the person (with state, nonce and PKCE here), and one
// sign-in or registration takes three requests, so it gets its own, wider limit instead of the password one.
const ssoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.SSO_RATE_LIMIT || 60),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { message: 'Too many sign-in attempts. Please wait a few minutes and try again.' },
})

router.post('/login', loginLimiter, login)
router.post('/mfa/verify', loginLimiter, mfaVerify)
router.post('/mfa/webauthn/login/options', loginLimiter, loginOptions)
router.post('/mfa/webauthn/login/verify', loginLimiter, loginVerify)
router.post('/password-reset/request', loginLimiter, requestPasswordReset)
router.post('/password-reset/confirm', loginLimiter, confirmPasswordReset)

router.get('/oidc/status', oidcStatus)
router.get('/oidc/start', ssoLimiter, oidcStart)
router.get('/oidc/callback', ssoLimiter, oidcCallback)
router.post('/oidc/complete', ssoLimiter, oidcComplete)
router.post('/oidc/signup', ssoLimiter, oidcSignupProfile)
// Google, Microsoft and LinkedIn (see integrations/oidc/providers.js).
router.get('/oidc/:provider/start', ssoLimiter, oidcStart)
router.get('/oidc/:provider/callback', ssoLimiter, oidcCallback)

router.get('/me', authenticate, me)
router.put('/me/avatar', authenticate, receiveAvatar, saveAvatar)
router.delete('/me/avatar', authenticate, deleteAvatar)
router.get('/me/export', authenticate, exportMyData)
router.get('/consent', authenticate, myConsents)
router.post('/consent', authenticate, acceptPrivacy)
router.delete('/consent', authenticate, withdrawPrivacy)
router.post('/logout', authenticate, logout)
router.post('/password', authenticate, loginLimiter, changePassword)
router.post('/logout-everywhere', authenticate, logoutEverywhere)
router.post('/mfa/setup', authenticate, mfaSetup)
router.post('/mfa/enable', authenticate, mfaEnable)
router.post('/mfa/disable', authenticate, mfaDisable)
router.get('/mfa/webauthn/credentials', authenticate, listKeys)
router.post('/mfa/webauthn/register/options', authenticate, loginLimiter, registerOptions)
router.post('/mfa/webauthn/register/verify', authenticate, loginLimiter, registerVerify)
router.delete('/mfa/webauthn/credentials/:id', authenticate, loginLimiter, removeKey)

export default router
