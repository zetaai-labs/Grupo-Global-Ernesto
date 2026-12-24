import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { config } from '../config/env.js'
import { persistUpload } from '../services/storage.service.js'
import { listRecordings, uploadRecording, playbackLink, deleteRecording } from '../controllers/meetingRecordings.controller.js'

fs.mkdirSync(config.uploadDir, { recursive: true })

const MAX_BYTES = 1024 * 1024 * 1024 // 1 GB, about 2 hours at the recorder's bitrate.

const videoUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, config.uploadDir),
    filename: (_req, file, callback) => callback(null, `${Date.now()}-${randomUUID()}.${/mp4/i.test(file.mimetype) ? 'mp4' : 'webm'}`),
  }),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => callback(null, /^video\/(webm|mp4)/i.test(file.mimetype)),
})

function receiveVideo(req, res, next) {
  videoUpload.single('file')(req, res, (error) => {
    if (!error) return next()
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'The recording is larger than 1 GB.' })
    if (error instanceof multer.MulterError) return res.status(400).json({ message: 'Upload one recording at a time.' })
    return next(error)
  })
}

const router = Router()
router.get('/', listRecordings)
router.post('/', receiveVideo, persistUpload, uploadRecording)
router.get('/:id/link', playbackLink)
router.delete('/:id', deleteRecording)

export default router
