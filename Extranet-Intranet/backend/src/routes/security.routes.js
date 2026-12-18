import { Router } from 'express'
import { z } from 'zod'
import { listLogins, ipIntelConfigured } from '../services/loginEvents.service.js'
import { writeAudit } from '../services/audit.js'

const router = Router()

const listSchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  flagged: z.enum(['true', 'false']).default('false'),
})

/** Login map: where people signed in from, with VPN/proxy/new-country flags (administrators only). */
router.get('/logins', async (req, res) => {
  const parsed = listSchema.safeParse(req.query)
  if (!parsed.success) return res.status(400).json({ message: 'Invalid filter.' })
  const rows = await listLogins({ days: parsed.data.days, flaggedOnly: parsed.data.flagged === 'true' })
  await writeAudit(req.user.sub, 'LIST_LOGIN_EVENTS', 'login_events', null, { days: parsed.data.days, results: rows.length })
  return res.json({ data: { logins: rows, lookup: ipIntelConfigured() } })
})

export default router
