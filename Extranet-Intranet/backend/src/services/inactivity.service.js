import { config } from '../config/env.js'
import { query } from '../config/database.js'
import { EXTERNAL_ROLES } from '../config/roles.js'
import { writeAudit } from './audit.js'
import { sendMail, smtpConfigured } from './email.service.js'
import { notify, notifyRoles } from './notification.service.js'

/**
 * Inactive accounts (client meeting, 11 Dec 2026). Outside members who registered and then stopped
 * using the platform get reminders (by default on day 3 and day 7), and are suspended, never deleted,
 * once INACTIVE_SUSPEND_DAYS have passed. Staff and administrators are never affected. Using the
 * platform, or being reactivated by an administrator, starts the count again.
 */

const DAY_MS = 24 * 60 * 60 * 1000
// Activity is written at most once an hour per person, to keep every request cheap.
const TOUCH_EVERY_MS = 60 * 60 * 1000

/** Records that the person is using the platform (called on every signed-in request). */
export async function touchActivity(user) {
  const last = user.last_active_at ? new Date(user.last_active_at).getTime() : 0
  if (Date.now() - last < TOUCH_EVERY_MS) return
  await query('UPDATE users SET last_active_at = now(), inactivity_notice = 0 WHERE id = $1', [user.id])
}

function daysLeftText(daysLeft) {
  return daysLeft === 1 ? '1 day' : `${daysLeft} days`
}

async function email(to, subject, text) {
  if (!smtpConfigured()) return
  try {
    await sendMail({ to, subject, text })
  } catch {
    // The in-app notification and the audit log still record it.
  }
}

/**
 * One pass of the daily check. Returns what it did, for the job log and the tests.
 * `now` can be passed in so the tests do not have to wait for days.
 */
export async function checkInactiveAccounts(now = new Date()) {
  const { suspendDays, reminderDays } = config.inactivity
  const result = { reminded: 0, suspended: 0 }
  if (!(suspendDays > 0)) return result

  const reminders = reminderDays.filter((day) => day < suspendDays)
  const { rows } = await query(
    `SELECT u.id, u.name, u.email, u.inactivity_notice, COALESCE(u.last_active_at, u.created_at) AS since
     FROM users u JOIN roles r ON r.id = u.role_id
     WHERE u.status = 'active' AND r.name = ANY($1::text[])
       AND COALESCE(u.last_active_at, u.created_at) < $2`,
    [EXTERNAL_ROLES, new Date(now.getTime() - (reminders[0] || suspendDays) * DAY_MS)],
  )
  const login = `${config.frontendOrigin}/login`

  for (const user of rows) {
    const idleDays = Math.floor((now.getTime() - new Date(user.since).getTime()) / DAY_MS)

    if (idleDays >= suspendDays) {
      const { rowCount } = await query(
        `UPDATE users SET status = 'suspended', suspended_reason = 'INACTIVITY', session_version = session_version + 1
         WHERE id = $1 AND status = 'active'`,
        [user.id],
      )
      if (!rowCount) continue
      result.suspended += 1
      await writeAudit(null, 'USER_AUTO_SUSPENDED', 'users', String(user.id), { reason: 'INACTIVITY', idle_days: idleDays })
      await email(user.email, 'Your Grupo Global account has been suspended / Tu cuenta de Grupo Global ha sido suspendida',
        `Hello ${user.name},\n\nYour Grupo Global account has been suspended because it has not been used for ${idleDays} days. `
        + 'Nothing has been deleted. To reactivate it, reply to this email or contact your Grupo Global contact person.\n\n'
        + `Hola ${user.name},\n\nTu cuenta de Grupo Global ha sido suspendida porque no se ha usado en ${idleDays} días. `
        + 'No se ha borrado nada. Para reactivarla, responde a este correo o contacta con tu persona de contacto en Grupo Global.\n')
      continue
    }

    // The highest reminder that is due and not yet sent (a late first run sends only one).
    const due = reminders.filter((day) => idleDays >= day).length
    if (due <= user.inactivity_notice) continue
    await query('UPDATE users SET inactivity_notice = $2 WHERE id = $1', [user.id, due])
    result.reminded += 1
    const left = daysLeftText(suspendDays - idleDays)
    await notify([user.id], {
      type: 'security',
      title: 'Your account will be suspended for inactivity',
      body: `Sign in and use the platform within ${left} to keep your account active.`,
      link: '/extranet',
    })
    await email(user.email, 'Your Grupo Global account is waiting for you / Tu cuenta de Grupo Global te espera',
      `Hello ${user.name},\n\nYou registered on Grupo Global but have not used the platform for ${idleDays} days. `
      + `Sign in within ${left} to keep your account active: ${login}\n\n`
      + `Hola ${user.name},\n\nTe registraste en Grupo Global pero no has usado la plataforma en ${idleDays} días. `
      + `Inicia sesión en los próximos ${suspendDays - idleDays} días para mantener tu cuenta activa: ${login}\n`)
  }

  if (result.suspended) {
    await notifyRoles(['admin'], {
      type: 'security',
      title: 'Inactive accounts suspended',
      body: `${result.suspended} account(s) were suspended for inactivity. You can reactivate them in User Management.`,
      link: '/intranet/user-management',
    })
  }
  return result
}
