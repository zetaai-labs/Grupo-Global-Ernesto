import { query } from '../config/database.js'
import { writeAudit } from '../services/audit.js'
import { createBackup, restoreBackup } from '../services/backup.service.js'

/**
 * Known problems (a missing backup, a wrong type) keep their message. Anything else comes from the
 * database tools or the server (container names, paths), so it goes to the server log, not the screen.
 */
function backupFailed(res, error, message) {
  if (error.status && error.status < 500) return res.status(error.status).json({ message: error.message })
  console.error('[backup]', error.message)
  return res.status(500).json({ message })
}

export async function listBackups(_req, res) {
  const { rows } = await query(
    `SELECT b.id, b.type, b.size_bytes, b.offsite_key, b.created_at, u.name AS created_by
     FROM backups b LEFT JOIN users u ON u.id = b.created_by
     ORDER BY b.id DESC`,
  )
  return res.json({ data: rows })
}

export async function createBackupNow(req, res) {
  const type = req.body?.type || 'database'
  try {
    const backup = await createBackup(type, req.user.sub)
    await writeAudit(req.user.sub, 'BACKUP_CREATED', 'backups', backup.id, { type })
    return res.status(201).json({ data: backup })
  } catch (error) {
    return backupFailed(res, error, 'The backup could not be created. The technical details are in the server log.')
  }
}

export async function restore(req, res) {
  try {
    await restoreBackup(req.params.id, req.user.sub)
    return res.json({ message: 'Backup restored.' })
  } catch (error) {
    return backupFailed(res, error, 'The backup could not be restored. The technical details are in the server log.')
  }
}
