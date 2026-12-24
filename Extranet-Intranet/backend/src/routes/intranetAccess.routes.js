import { Router } from 'express'
import { requireRole } from '../middleware/authorize.js'
import {
  ACCESS_APPROVER_ROLES,
  decideRequest,
  grantableRoles,
  listRequests,
  myLatestRequest,
  requestAccess,
} from '../services/intranetAccess.service.js'

// Mounted behind authenticate in app.js.
const router = Router()
const approvers = requireRole(...ACCESS_APPROVER_ROLES)

// The member's own side: see the latest request, or ask.
router.get('/mine', async (req, res) => {
  res.json({ data: await myLatestRequest(req.user.sub) })
})

router.post('/', async (req, res) => {
  const { created, request } = await requestAccess(req.user, req.body?.reason)
  res.status(created ? 201 : 200).json({
    message: created ? 'Your request was sent to the administrator.' : 'Your request is already waiting for the administrator.',
    data: request,
  })
})

// The approvers' side.
router.get('/', approvers, async (req, res) => {
  res.json({ data: await listRequests(), roles: grantableRoles(req.user.role) })
})

router.post('/:id/approve', approvers, async (req, res) => {
  res.json({ message: 'Intranet access approved.', data: await decideRequest(req.user, req.params.id, { approve: true, role: req.body?.role }) })
})

router.post('/:id/reject', approvers, async (req, res) => {
  res.json({ message: 'Request declined.', data: await decideRequest(req.user, req.params.id, { approve: false }) })
})

export default router
