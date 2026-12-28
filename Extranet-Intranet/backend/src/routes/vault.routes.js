import { Router } from 'express'
import {
  guardVault,
  listInvestors,
  createInvestor,
  getInvestor,
  updateInvestor,
  listRooms,
  createRoom,
  updateRoom,
  grantRoom,
  revokeRoom,
  uploadRoomDocument,
  getRoom,
  downloadRoomDocument,
  myVault,
} from '../controllers/vault.controller.js'
import {
  prospectUpload,
  listProspects,
  importProspects,
  getProspect,
  updateProspect,
  addProspectNote,
  promoteProspect,
  deleteProspect,
  roomMatches,
  liveProspects,
} from '../controllers/prospects.controller.js'
import { upload, persistUpload } from '../middleware/upload.js'
import { vaultViewLimit, vaultDownloadLimit } from '../middleware/vaultLimits.js'

// Mounted behind authenticate. Anyone other than the Super Admin or an investor is
// denied, logged and reported (guardVault). Finer checks happen per route.
const router = Router()
router.use(guardVault)
// Anti-copying: investors who open too much too fast are paused, logged and reported.
router.use(vaultViewLimit)

router.get('/me', myVault)
router.get('/investors', listInvestors)
router.post('/investors', createInvestor)
router.get('/investors/:id', getInvestor)
router.patch('/investors/:id', updateInvestor)

// Investor prospects: funds from an investor-matching list that have not joined the platform.
router.get('/prospects', listProspects)
router.get('/prospects/live', liveProspects)
router.post('/prospects/import', prospectUpload.single('file'), importProspects)
router.get('/prospects/:id', getProspect)
router.patch('/prospects/:id', updateProspect)
router.post('/prospects/:id/notes', addProspectNote)
router.post('/prospects/:id/investor', promoteProspect)
router.delete('/prospects/:id', deleteProspect)

router.get('/rooms', listRooms)
router.post('/rooms', createRoom)
router.get('/rooms/:roomId', getRoom)
router.patch('/rooms/:roomId', updateRoom)
router.get('/rooms/:roomId/matches', roomMatches)
router.post('/rooms/:roomId/access', grantRoom)
router.delete('/rooms/:roomId/access/:investorId', revokeRoom)
router.post('/rooms/:roomId/documents', upload.single('file'), persistUpload, uploadRoomDocument)
router.get('/rooms/:roomId/documents/:docId/download', vaultDownloadLimit, downloadRoomDocument)

export default router
