// Loads Ernesto's "Curso de conocimientos bilaterales" (21 Dec 2026) into Courses & Events:
// three courses, one each in Spanish, English and Arabic, open on the Intranet and the Extranet.
// Everyone in the audience gets the usual "New course" alert.
//
// Safe to run again: a course whose title already exists is left as it is, except that a copy loaded
// before the Extranet was added (staff only) is opened to everyone, and only the members are told.
//
//   npm run courses:bilateral
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pool from '../../src/config/database.js'
import { EXTERNAL_ROLES } from '../../src/config/roles.js'
import { announceCourse, courseSchema } from '../../src/controllers/courses.controller.js'
import { notifyRoles } from '../../src/services/notification.service.js'
import { bilateralCourses } from '../content/bilateralCourse.js'

async function audit(db, userId, action, itemId, details) {
  await db.query(
    'INSERT INTO audit_logs (user_id, action, entity, entity_id, details) VALUES ($1, $2, \'community_events_courses\', $3, $4)',
    [userId, action, itemId, JSON.stringify({ source: 'bilateral-course-import', ...details })],
  )
}

export async function importBilateralCourses(db = pool) {
  const author = await db.query(
    `SELECT u.id FROM users u JOIN roles r ON r.id = u.role_id
     WHERE r.name = 'admin' AND u.status = 'active' ORDER BY u.id LIMIT 1`,
  )
  const authorId = author.rows[0]?.id || null
  const results = []
  for (const { language, ...course } of bilateralCourses) {
    const parsed = courseSchema.safeParse(course)
    if (!parsed.success) throw new Error(`${language}: ${parsed.error.issues[0]?.message}`)
    const data = parsed.data
    const { rows } = await db.query(
      `INSERT INTO community_events_courses (module_type, title, description, access_tier, pass_mark, lessons, quiz, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (title) DO NOTHING RETURNING item_id`,
      [data.module_type, data.title, data.description, data.access_tier, data.pass_mark,
        JSON.stringify(data.lessons), JSON.stringify(data.quiz), authorId],
    )
    if (rows[0]) {
      await audit(db, authorId, 'COURSE_CREATED', rows[0].item_id, { language })
      await announceCourse(data, authorId)
      results.push({ language, title: data.title, outcome: 'created' })
      continue
    }
    // Loaded earlier for staff only: open it to the Extranet as well and tell the members.
    const opened = await db.query(
      `UPDATE community_events_courses SET access_tier = $2
       WHERE title = $1 AND access_tier = 'ALL_EMPLOYEES' RETURNING item_id`,
      [data.title, data.access_tier],
    )
    if (opened.rows[0]) {
      await audit(db, authorId, 'COURSE_OPENED_TO_EXTRANET', opened.rows[0].item_id, { language, access_tier: data.access_tier })
      await notifyRoles(EXTERNAL_ROLES, { type: 'course', title: `New course: ${data.title}`, link: '/extranet/courses' }, authorId)
      results.push({ language, title: data.title, outcome: 'opened' })
      continue
    }
    results.push({ language, title: data.title, outcome: 'skipped' })
  }
  return results
}

const LABELS = { created: '[OK]', opened: '[OPENED]', skipped: '[SKIP]' }
const NOTES = { created: '', opened: ' (now on the Extranet too)', skipped: ' (already exists)' }

const runDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (runDirectly) {
  try {
    for (const result of await importBilateralCourses()) {
      console.log(`${LABELS[result.outcome]} ${result.language.toUpperCase()}: ${result.title}${NOTES[result.outcome]}`)
    }
    // Phone alerts are sent in the background: give them a moment before the database closes.
    await new Promise((resolve) => { setTimeout(resolve, 3000) })
  } catch (error) {
    console.error(`[FAILED] ${error.message}`)
    process.exitCode = 1
  } finally {
    await pool.end()
  }
}
