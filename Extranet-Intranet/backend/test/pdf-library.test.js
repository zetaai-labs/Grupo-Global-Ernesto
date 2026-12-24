import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { PDFDocument } from 'pdf-lib'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import { insertData } from '../src/zylax/storage.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

async function samplePdf() {
  const pdf = await PDFDocument.create()
  pdf.addPage([300, 300]).drawText('Grupo Global test', { x: 20, y: 150, size: 14 })
  return Buffer.from(await pdf.save())
}

describe('PDF Library', () => {
  it('lets only the Super Admin edit, opens sections by role, department or person, and blocks downloads in protected sections', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const manager = await loginAs('manager@gmail.com')
    const stamp = Date.now()
    const sections = []
    let departmentId
    let profileId
    let movedProfile

    try {
      // Only the Super Admin creates sections.
      assert.equal((await request(app).post('/api/pdf-library/sections').set(auth(employee)).send({ name: 'Nope' })).status, 403)
      const open = await request(app).post('/api/pdf-library/sections').set(auth(admin)).send({ name: `Procedures ${stamp}` })
      const locked = await request(app).post('/api/pdf-library/sections').set(auth(admin)).send({ name: `Confidential ${stamp}`, protected: true })
      assert.equal(open.status, 201)
      assert.equal(locked.body.data.protected, true)
      sections.push(open.body.data.section_id, locked.body.data.section_id)

      // Only real PDFs, and only from the Super Admin.
      const pdf = await samplePdf()
      const notPdf = await request(app).post('/api/pdf-library/documents').set(auth(admin))
        .field('section_id', open.body.data.section_id).attach('file', Buffer.from('hello'), 'fake.pdf')
      assert.equal(notPdf.status, 400)
      assert.equal((await request(app).post('/api/pdf-library/documents').set(auth(employee))
        .field('section_id', open.body.data.section_id).attach('file', pdf, 'x.pdf')).status, 403)

      const openDoc = await request(app).post('/api/pdf-library/documents').set(auth(admin))
        .field('section_id', open.body.data.section_id).attach('file', pdf, 'Opening procedure.pdf')
      const lockedDoc = await request(app).post('/api/pdf-library/documents').set(auth(admin))
        .field('section_id', locked.body.data.section_id).attach('file', pdf, 'Board minutes.pdf')
      assert.equal(openDoc.status, 201)
      assert.equal(openDoc.body.data.title, 'Opening procedure')
      const openId = openDoc.body.data.document_id
      const lockedId = lockedDoc.body.data.document_id

      // Nobody sees a section until the Super Admin names them.
      assert.equal((await request(app).get('/api/pdf-library/sections').set(auth(employee))).body.data.some((s) => sections.includes(s.section_id)), false)
      assert.equal((await request(app).get(`/api/pdf-library/documents/${openId}/view`).set(auth(employee))).status, 404)

      // Open section: given to the employee role. Protected section: given to a department the employee belongs to.
      departmentId = (await query(
        `INSERT INTO zx_records (ref_no, module, entity, title, status) VALUES ($1, 'people', 'departments', $2, 'ACTIVE') RETURNING record_id`,
        [`PDFT-D-${stamp}`, `Legal ${stamp}`],
      )).rows[0].record_id
      await insertData({ query }, 'people', 'departments', departmentId, {})
      // One profile per person (the database enforces it): reuse the employee's profile if there is one.
      const existing = (await query('SELECT record_id, department FROM zx_people_profiles WHERE "user" = $1', [employee.user.id])).rows[0]
      if (existing) {
        movedProfile = existing
        await query('UPDATE zx_people_profiles SET department = $2 WHERE record_id = $1', [existing.record_id, departmentId])
      } else {
        profileId = (await query(
          `INSERT INTO zx_records (ref_no, module, entity, title, status)
           VALUES ($1, 'people', 'profiles', 'Wade Warren', 'ACTIVE') RETURNING record_id`,
          [`PDFT-P-${stamp}`],
        )).rows[0].record_id
        await insertData({ query }, 'people', 'profiles', profileId, { user: employee.user.id, job_title: 'Lawyer', department: departmentId })
      }

      assert.equal((await request(app).put(`/api/pdf-library/sections/${open.body.data.section_id}/access`).set(auth(employee))
        .send({ rules: [{ kind: 'role', value: 'employee' }] })).status, 403)
      assert.equal((await request(app).put(`/api/pdf-library/sections/${open.body.data.section_id}/access`).set(auth(admin))
        .send({ rules: [{ kind: 'role', value: 'nobody' }] })).status, 400)
      assert.equal((await request(app).put(`/api/pdf-library/sections/${open.body.data.section_id}/access`).set(auth(admin))
        .send({ rules: [{ kind: 'role', value: 'employee' }] })).status, 200)
      assert.equal((await request(app).put(`/api/pdf-library/sections/${locked.body.data.section_id}/access`).set(auth(admin))
        .send({ rules: [{ kind: 'department', value: departmentId }] })).status, 200)

      const options = await request(app).get('/api/pdf-library/access-options').set(auth(admin))
      assert.ok(options.body.data.departments.some((d) => d.id === departmentId))
      assert.equal((await request(app).get('/api/pdf-library/access-options').set(auth(employee))).status, 403)

      const seen = (await request(app).get('/api/pdf-library/sections').set(auth(employee))).body.data.map((s) => s.section_id)
      assert.ok(seen.includes(open.body.data.section_id) && seen.includes(locked.body.data.section_id))
      // The manager has neither the role nor the department.
      const managerSeen = (await request(app).get('/api/pdf-library/sections').set(auth(manager))).body.data.map((s) => s.section_id)
      assert.equal(managerSeen.some((id) => sections.includes(id)), false)
      assert.equal((await request(app).get(`/api/pdf-library/documents/${lockedId}/view`).set(auth(manager))).status, 404)

      // Search across visible sections.
      const found = await request(app).get('/api/pdf-library/documents').query({ q: 'board minutes' }).set(auth(employee))
      assert.deepEqual(found.body.data.map((d) => d.document_id), [lockedId])
      assert.equal(found.body.data[0].can_download, false)

      // Open section: view and download.
      const view = await request(app).get(`/api/pdf-library/documents/${openId}/view`).set(auth(employee))
      assert.equal(view.status, 200)
      assert.equal(view.headers['content-type'], 'application/pdf')
      assert.equal(view.headers['content-disposition'], 'inline')
      assert.equal((await request(app).get(`/api/pdf-library/documents/${openId}/download`).set(auth(employee))).status, 200)

      // Protected section: opens with the viewer's name stamped on it, never downloads.
      const lockedView = await request(app).get(`/api/pdf-library/documents/${lockedId}/view`).set(auth(employee))
        .buffer(true).parse((res, done) => { const chunks = []; res.on('data', (c) => chunks.push(c)); res.on('end', () => done(null, Buffer.concat(chunks))) })
      assert.equal(lockedView.status, 200)
      assert.equal((await PDFDocument.load(lockedView.body, { updateMetadata: false })).getProducer(), 'Grupo Global PDF Library')
      assert.equal((await request(app).get(`/api/pdf-library/documents/${lockedId}/download`).set(auth(employee))).status, 403)
      assert.equal((await request(app).get(`/api/pdf-library/documents/${lockedId}/download`).set(auth(admin))).status, 200)

      // Staff cannot rename, replace or delete.
      assert.equal((await request(app).patch(`/api/pdf-library/documents/${openId}`).set(auth(employee)).send({ title: 'Hacked' })).status, 403)
      assert.equal((await request(app).delete(`/api/pdf-library/documents/${openId}`).set(auth(employee))).status, 403)
      assert.equal((await request(app).put(`/api/pdf-library/documents/${openId}/file`).set(auth(employee)).attach('file', pdf, 'v2.pdf')).status, 403)

      // The Super Admin can.
      assert.equal((await request(app).patch(`/api/pdf-library/documents/${openId}`).set(auth(admin)).send({ title: 'Opening procedure v2' })).status, 200)
      assert.equal((await request(app).put(`/api/pdf-library/documents/${openId}/file`).set(auth(admin)).attach('file', pdf, 'v2.pdf')).status, 200)

      // Every open, download and blocked download is in the audit log.
      const audit = await query(
        `SELECT action FROM audit_logs WHERE entity = 'pdf_documents' AND entity_id = ANY($1::text[])`,
        [[openId, lockedId]],
      )
      const actions = audit.rows.map((row) => row.action)
      for (const action of ['PDF_UPLOADED', 'PDF_VIEWED', 'PDF_DOWNLOADED', 'PDF_DOWNLOAD_BLOCKED', 'PDF_REPLACED']) {
        assert.ok(actions.includes(action), `${action} is audited`)
      }

      // A section with PDFs cannot be deleted; delete the PDFs first.
      assert.equal((await request(app).delete(`/api/pdf-library/sections/${open.body.data.section_id}`).set(auth(admin))).status, 409)
      for (const id of [openId, lockedId]) {
        assert.equal((await request(app).delete(`/api/pdf-library/documents/${id}`).set(auth(admin))).status, 200)
      }
    } finally {
      await query('DELETE FROM pdf_documents WHERE section_id = ANY($1::uuid[])', [sections])
      await query('DELETE FROM pdf_sections WHERE section_id = ANY($1::uuid[])', [sections])
      if (profileId) await query('DELETE FROM zx_records WHERE record_id = $1', [profileId])
      if (movedProfile) await query('UPDATE zx_people_profiles SET department = $2 WHERE record_id = $1', [movedProfile.record_id, movedProfile.department])
      if (departmentId) await query('DELETE FROM zx_records WHERE record_id = $1', [departmentId])
    }
  })
})
