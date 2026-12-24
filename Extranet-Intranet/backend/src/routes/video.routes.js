import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import { createGuestPass, createGuestSession, createVideoSession, guestMeetingInfo } from '../controllers/video.controller.js'

// Mounted behind authenticate. Room access is checked with canJoinMeeting.
const router = Router()
router.post('/session', createVideoSession)

// Public: people without an account who open a meeting link (they ask to join, an organiser decides).
const guestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.NODE_ENV === 'production' ? 60 : 600),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again in a few minutes.' },
})
export const publicMeetingRoutes = Router()
publicMeetingRoutes.use(guestLimiter)
publicMeetingRoutes.post('/session', createGuestSession)
publicMeetingRoutes.get('/:room', guestMeetingInfo)
publicMeetingRoutes.post('/:room/guest', createGuestPass)

export default router
