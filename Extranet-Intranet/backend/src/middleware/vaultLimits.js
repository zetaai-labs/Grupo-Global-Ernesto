import { rateLimit } from 'express-rate-limit'
import { writeAudit } from '../services/audit.js'
import { notifyRoles } from '../services/notification.service.js'

const WINDOW_MS = 15 * 60 * 1000
const MESSAGE = 'Too many Investor Vault requests in a short time. This has been logged. Try again in 15 minutes.'

// One admin alert per person per window, so a blocked script does not flood the Super Admin.
const alerted = new Map()

function blocked(kind) {
  return async (req, res) => {
    const key = `${kind}:${req.user?.sub}`
    const now = Date.now()
    if (!alerted.has(key) || now - alerted.get(key) > WINDOW_MS) {
      alerted.set(key, now)
      try {
        await writeAudit(req.user?.sub || null, 'VAULT_BULK_ACCESS_BLOCKED', 'investors_vault', null, { ip: req.ip, path: req.originalUrl, kind })
        await notifyRoles(['admin'], {
          type: 'security',
          title: 'Security alert: possible copying from the Investor Vault',
          body: `${req.user?.name || 'Unknown user'} opened too many vault ${kind === 'download' ? 'documents' : 'pages'} in a short time and was paused for 15 minutes.`,
          link: '/intranet/audit-log',
        })
      } catch {
        // The block itself must still happen if the alert cannot be written.
      }
    }
    res.status(429).json({ code: 'VAULT_BULK_LIMIT', message: MESSAGE })
  }
}

const limiter = (kind, limit) => rateLimit({
  windowMs: WINDOW_MS,
  limit,
  keyGenerator: (req) => `vault-${kind}-${req.user?.sub ?? 'anon'}`,
  skip: (req) => req.user?.role === 'admin',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: blocked(kind),
})

/** Investors: at most 150 vault requests and 20 document downloads per 15 minutes. The Super Admin is not limited. */
export const vaultViewLimit = limiter('view', 150)
export const vaultDownloadLimit = limiter('download', 20)
