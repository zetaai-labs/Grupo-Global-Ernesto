import fs from 'node:fs'
import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import multer from 'multer'
import { config } from '../config/env.js'
import { requireAdmin } from '../middleware/authorize.js'
import { persistUpload } from '../services/storage.service.js'
import {
  listSections, accessOptions, createSection, updateSection, deleteSection, setAccess,
  listDocuments, checkPdf, uploadDocument, updateDocument, replaceDocument, deleteDocument,
  viewDocument, downloadDocument,
} from '../controllers/pdfLibrary.controller.js'

fs.mkdirSync(config.uploadDir, { recursive: true })

// PDFs only, up to 50 MB (scanned documents are often larger than the 25 MB general limit).
const pdfUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, config.uploadDir),
    filename: (_req, _file, callback) => callback(null, `${Date.now()}-${randomUUID()}.pdf`),
  }),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => callback(null, /\.pdf$/i.test(file.originalname) && /pdf/i.test(file.mimetype)),
})

/** One PDF per request; a file that is too large gets a clear message. */
function receivePdf(req, res, next) {
  pdfUpload.single('file')(req, res, (error) => {
    if (!error) return next()
    if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'The PDF is larger than 50 MB.' })
    if (error instanceof multer.MulterError) return res.status(400).json({ message: 'Upload one PDF at a time.' })
    return next(error)
  })
}

const store = [receivePdf, checkPdf, persistUpload]
const router = Router()

router.get('/sections', listSections)
router.get('/access-options', accessOptions)
router.post('/sections', createSection)
router.patch('/sections/:id', updateSection)
router.delete('/sections/:id', deleteSection)
router.put('/sections/:id/access', setAccess)

router.get('/documents', listDocuments)
router.post('/documents', requireAdmin, ...store, uploadDocument)
router.patch('/documents/:id', updateDocument)
router.put('/documents/:id/file', requireAdmin, ...store, replaceDocument)
router.delete('/documents/:id', deleteDocument)
router.get('/documents/:id/view', viewDocument)
router.get('/documents/:id/download', downloadDocument)

export default router
