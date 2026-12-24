import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import { importBilateralCourses } from '../database/scripts/import-bilateral-course.js'
import { bilateralCourses } from '../database/content/bilateralCourse.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })
const idOf = async (email) => (await query('SELECT id FROM users WHERE email = $1', [email])).rows[0].id
const alertsFor = async (email, title) => (await query(
  'SELECT link FROM notifications WHERE user_id = $1 AND title = $2', [await idOf(email), title],
)).rows

// Ernesto (21 Dec 2026): the course should be on the Extranet too, "so we attract more people".
describe('courses for everyone (Intranet + Extranet)', () => {
  it('shows an EVERYONE course to members and staff, and tells each in their own portal', async () => {
    const hr = await loginAs('hr@gmail.com')
    const partner = await loginAs('partner@gmail.com')
    const investor = await loginAs('investor@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const open = `Open course ${Date.now()}`
    const staffOnly = `Staff course ${Date.now()}`
    const created = await request(app).post('/api/courses').set(auth(hr)).send({
      module_type: 'COMPLIANCE_COURSE', title: open, access_tier: 'EVERYONE', pass_mark: 100,
      lessons: [{ title: 'Lesson 1', body: 'Work as one team.' }],
      quiz: [{ question: 'Is transparency optional?', options: ['Yes', 'No'], answer: 1 }],
    })
    assert.equal(created.status, 201)
    const id = created.body.data.item_id
    const internal = await request(app).post('/api/courses').set(auth(hr)).send({ module_type: 'COMPLIANCE_COURSE', title: staffOnly })
    assert.equal(internal.status, 201)

    try {
      // Members see the open course but not the staff-only one, and can take it and pass.
      const list = await request(app).get('/api/courses').set(auth(partner))
      assert.equal(list.status, 200)
      assert.ok(list.body.data.some((course) => course.item_id === id))
      assert.equal(list.body.data.some((course) => course.title === staffOnly), false)
      assert.equal((await request(app).get(`/api/courses/${internal.body.data.item_id}`).set(auth(partner))).status, 403)
      assert.equal((await request(app).post(`/api/courses/${id}/enroll`).set(auth(investor))).status, 201)
      const passed = await request(app).post(`/api/courses/${id}/submit`).set(auth(investor)).send({ answers: [1] })
      assert.equal(passed.body.data.passed, true)
      assert.match(passed.body.data.certificate_hash, /^[0-9a-f]{64}$/)
      // Staff still see it.
      assert.ok((await request(app).get('/api/courses').set(auth(employee))).body.data.some((course) => course.item_id === id))
      // Members cannot create courses.
      assert.equal((await request(app).post('/api/courses').set(auth(partner)).send({ module_type: 'EVENT', title: 'x y z' })).status, 403)

      // Each audience is sent to its own portal's course page.
      const title = `New course: ${open}`
      assert.deepEqual((await alertsFor('partner@gmail.com', title)).map((row) => row.link), ['/extranet/courses'])
      assert.deepEqual((await alertsFor('employee@gmail.com', title)).map((row) => row.link), ['/intranet/courses'])
      assert.equal((await alertsFor('partner@gmail.com', `New course: ${staffOnly}`)).length, 0)
    } finally {
      await query('DELETE FROM notifications WHERE title = ANY($1::text[])', [[`New course: ${open}`, `New course: ${staffOnly}`]])
      await query('DELETE FROM course_enrollments WHERE item_id = ANY($1::uuid[])', [[id, internal.body.data.item_id]])
      await query('DELETE FROM community_events_courses WHERE item_id = ANY($1::uuid[])', [[id, internal.body.data.item_id]])
    }
  })

  it('imports the Bilateral course for everyone, alerts once, and opens an older staff-only copy', async () => {
    const titles = bilateralCourses.map((course) => course.title)
    await query('DELETE FROM community_events_courses WHERE title = ANY($1::text[])', [titles])
    await query('DELETE FROM notifications WHERE title = ANY($1::text[])', [titles.map((title) => `New course: ${title}`)])
    try {
      const first = await importBilateralCourses()
      assert.deepEqual(first.map((row) => row.outcome), ['created', 'created', 'created'])
      const tiers = await query('SELECT DISTINCT access_tier FROM community_events_courses WHERE title = ANY($1::text[])', [titles])
      assert.deepEqual(tiers.rows.map((row) => row.access_tier), ['EVERYONE'])
      assert.deepEqual((await alertsFor('supplier@gmail.com', `New course: ${titles[0]}`)).map((row) => row.link), ['/extranet/courses'])
      assert.deepEqual((await alertsFor('employee@gmail.com', `New course: ${titles[0]}`)).map((row) => row.link), ['/intranet/courses'])

      // Running it again changes nothing and sends no second alert.
      const again = await importBilateralCourses()
      assert.deepEqual(again.map((row) => row.outcome), ['skipped', 'skipped', 'skipped'])
      assert.equal((await alertsFor('employee@gmail.com', `New course: ${titles[0]}`)).length, 1)

      // A copy loaded before this change (staff only) is opened to the Extranet; only members are told.
      await query("UPDATE community_events_courses SET access_tier = 'ALL_EMPLOYEES' WHERE title = $1", [titles[1]])
      await query('DELETE FROM notifications WHERE title = $1', [`New course: ${titles[1]}`])
      const opened = await importBilateralCourses()
      assert.deepEqual(opened.map((row) => row.outcome), ['skipped', 'opened', 'skipped'])
      assert.equal((await alertsFor('partner@gmail.com', `New course: ${titles[1]}`)).length, 1)
      assert.equal((await alertsFor('employee@gmail.com', `New course: ${titles[1]}`)).length, 0)
      const audit = await query("SELECT 1 FROM audit_logs WHERE action = 'COURSE_OPENED_TO_EXTRANET'")
      assert.ok(audit.rowCount >= 1)
    } finally {
      await query('DELETE FROM notifications WHERE title = ANY($1::text[])', [titles.map((title) => `New course: ${title}`)])
      await query('DELETE FROM community_events_courses WHERE title = ANY($1::text[])', [titles])
    }
  })
})
