import { Router } from 'express'
import {
  listHosts, hostCandidates, addHost, updateHost, availability, listBookings, createBooking, cancelBooking,
  googleStatus, googleConnect, googleDisconnect,
} from '../controllers/bookings.controller.js'

// Agenda and interview booking. Mounted behind authenticate + requireIntranet; the Google callback is public.
const router = Router()

router.get('/google', googleStatus)
router.get('/google/connect', googleConnect)
router.delete('/google', googleDisconnect)

router.get('/hosts', listHosts)
router.get('/host-candidates', hostCandidates)
router.post('/hosts', addHost)
router.patch('/hosts/:userId', updateHost)
router.get('/hosts/:userId/availability', availability)

router.get('/', listBookings)
router.post('/', createBooking)
router.post('/:id/cancel', cancelBooking)

export default router
