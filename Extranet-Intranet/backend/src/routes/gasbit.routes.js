import { Router } from 'express'
import { decideGasbit, listGasbit, myGasbit, openGasbit, requestGasbit } from '../controllers/gasbit.controller.js'

// Mounted behind authenticate: every signed-in member, Intranet or Extranet.
const router = Router()
router.get('/me', myGasbit)
router.post('/request', requestGasbit)
router.post('/open', openGasbit)
router.get('/admin', listGasbit)
router.patch('/admin/:userId', decideGasbit)

export default router
