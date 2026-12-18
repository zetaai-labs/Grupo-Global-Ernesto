import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import bcrypt from 'bcryptjs'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import { config } from '../src/config/env.js'
import { PDFDocument } from 'pdf-lib'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })

describe('Investor Vault', { skip: !process.env.VAULT_ENCRYPTION_KEY && 'VAULT_ENCRYPTION_KEY not set' }, () => {
  it('encrypts profiles, gates deal rooms behind access + NDA, logs and reports intrusions', async () => {
    const admin = await loginAs('admin@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const stamp = Date.now()
    const orgName = `Vault Test Capital ${stamp}`
    const email = `vault-${stamp}@example.test`
    let orgId

    try {
      // A non-investor, non-admin attempt is denied and reported to the Super Admin.
      const intrusion = await request(app).get('/api/vault/investors').set(auth(employee))
      assert.equal(intrusion.status, 403)
      const alerts = await request(app).get('/api/notifications').set(auth(admin))
      assert.ok(alerts.body.data.some((n) => n.title.startsWith('Security alert: unauthorised Investor Vault')))

      // Temporary investor organisation + user.
      orgId = (await query(
        `INSERT INTO organizations (legal_name, tax_id, country, region_corridor, org_type, verification_status, onboarding_stage)
         VALUES ($1, 'DEMO-TEST', 'ARE', 'UAE_DUBAI', 'INVESTOR', 'VERIFIED', 5) RETURNING org_id`, [orgName],
      )).rows[0].org_id
      await query(
        `INSERT INTO users (name, email, password_hash, role_id, org_id, status)
         VALUES ('Vault Tester', $1, $2, (SELECT id FROM roles WHERE name = 'investor'), $3, 'active')`,
        [email, await bcrypt.hash(config.seedUserPassword, 4), orgId],
      )
      const investorUser = await loginAs(email)

      const created = await request(app).post('/api/vault/investors').set(auth(admin)).send({
        org_id: orgId, investment_ticket_range: 'EUR 1M-5M', sector_focus: ['FINTECH', 'REAL_ESTATE'],
        profile: { full_name: 'Layla Haddad', email: 'layla@example.test', iban: 'AE070331234567890123456' },
      })
      assert.equal(created.status, 201)
      const investorId = created.body.data.investor_id

      const stored = await query('SELECT encrypted_profile FROM investors_vault WHERE investor_id = $1', [investorId])
      assert.ok(stored.rows[0].encrypted_profile.startsWith('v1:'))
      assert.equal(stored.rows[0].encrypted_profile.includes('Layla'), false, 'no plaintext in the database')

      // Investors cannot use admin endpoints (reported as intrusion).
      assert.equal((await request(app).get('/api/vault/investors').set(auth(investorUser))).status, 403)

      // Deal room with a document, granted to the investor.
      const room = await request(app).post('/api/vault/rooms').set(auth(admin)).send({ title: `Test deal ${stamp}`, sector: 'FINTECH', ticket_range: 'EUR 1M-5M' })
      const roomId = room.body.data.room_id
      const doc = await request(app).post(`/api/vault/rooms/${roomId}/documents`).set(auth(admin))
        .attach('file', Buffer.from('%PDF-1.4 confidential term sheet'), 'term-sheet.pdf')
      assert.equal(doc.status, 201)
      assert.equal((await request(app).post(`/api/vault/rooms/${roomId}/access`).set(auth(admin)).send({ investor_id: investorId })).status, 201)

      const listed = await request(app).get('/api/vault/rooms').set(auth(investorUser))
      assert.ok(listed.body.data.some((r) => r.room_id === roomId))
      assert.equal(listed.body.meta.nda_signed, false)

      // Room stays closed until the NDA is signed.
      assert.equal((await request(app).get(`/api/vault/rooms/${roomId}`).set(auth(investorUser))).status, 403)
      await request(app).patch(`/api/vault/investors/${investorId}`).set(auth(admin)).send({ nda_signed: true })
      const opened = await request(app).get(`/api/vault/rooms/${roomId}`).set(auth(investorUser))
      assert.equal(opened.status, 200)
      const download = await request(app).get(`/api/vault/rooms/${roomId}/documents/${doc.body.data.document_id}/download`).set(auth(investorUser))
      assert.equal(download.status, 200)

      // A real PDF reaches the investor stamped with their name; the Super Admin gets the original.
      const source = await PDFDocument.create()
      source.addPage([595, 842])
      const realPdf = await request(app).post(`/api/vault/rooms/${roomId}/documents`).set(auth(admin))
        .attach('file', Buffer.from(await source.save()), 'teaser.pdf')
      assert.equal(realPdf.status, 201)
      const pdfPath = `/api/vault/rooms/${roomId}/documents/${realPdf.body.data.document_id}/download`
      const binary = (r, cb) => { const parts = []; r.on('data', (c) => parts.push(c)); r.on('end', () => cb(null, Buffer.concat(parts))) }
      const stamped = await request(app).get(pdfPath).set(auth(investorUser)).buffer(true).parse(binary)
      assert.equal(stamped.status, 200)
      assert.equal(stamped.headers['content-type'], 'application/pdf')
      assert.equal((await PDFDocument.load(stamped.body, { updateMetadata: false })).getProducer(), 'Grupo Global Investor Vault')
      const plain = await request(app).get(pdfPath).set(auth(admin)).buffer(true).parse(binary)
      assert.notEqual((await PDFDocument.load(plain.body, { updateMetadata: false })).getProducer(), 'Grupo Global Investor Vault')

      // Bulk downloading is paused after 20 documents in 15 minutes, logged and reported.
      let limited
      for (let i = 0; i < 25 && !limited; i += 1) {
        const r = await request(app).get(pdfPath).set(auth(investorUser))
        if (r.status === 429) limited = r
      }
      assert.ok(limited, 'investor is paused after too many downloads')
      assert.equal(limited.body.code, 'VAULT_BULK_LIMIT')
      const bulkAlerts = await request(app).get('/api/notifications').set(auth(admin))
      assert.ok(bulkAlerts.body.data.some((n) => n.title === 'Security alert: possible copying from the Investor Vault'))
      // The Super Admin is never limited.
      assert.equal((await request(app).get(pdfPath).set(auth(admin))).status, 200)

      const mine = await request(app).get('/api/vault/me').set(auth(investorUser))
      assert.equal(mine.body.data.profile.full_name, 'Layla Haddad')

      const detail = await request(app).get(`/api/vault/investors/${investorId}`).set(auth(admin))
      const actions = detail.body.data.access_audit_log.map((entry) => entry.action)
      for (const action of ['CREATE_INVESTOR', 'OPEN_ROOM', 'DOWNLOAD_DOCUMENT', 'VIEW_OWN_PROFILE']) assert.ok(actions.includes(action), action)

      await query('DELETE FROM vault_deal_rooms WHERE room_id = $1', [roomId])
    } finally {
      await query('DELETE FROM users WHERE email = $1', [email])
      if (orgId) await query('DELETE FROM investors_vault WHERE org_id = $1', [orgId])
      if (orgId) await query('DELETE FROM organizations WHERE org_id = $1', [orgId])
      await query("DELETE FROM notifications WHERE title LIKE 'Security alert: unauthorised Investor Vault%' OR title LIKE 'New deal room: Test deal%' OR title = 'Security alert: possible copying from the Investor Vault'")
    }
  })
})

describe('Investor Vault: a fund from an investor list joins later', { skip: !process.env.VAULT_ENCRYPTION_KEY && 'VAULT_ENCRYPTION_KEY not set' }, () => {
  it('links an existing investor record to the company once it is approved; its users then see their deal rooms', async () => {
    const admin = await loginAs('admin@gmail.com')
    const stamp = Date.now()
    const email = `late-investor-${stamp}@example.test`
    const ids = { orgs: [], investors: [] }
    const org = async (name, type) => {
      const id = (await query(
        `INSERT INTO organizations (legal_name, tax_id, country, region_corridor, org_type, verification_status, onboarding_stage)
         VALUES ($1, 'DEMO-TEST', 'ESP', 'SPAIN_EU', $2, 'VERIFIED', 5) RETURNING org_id`, [name, type],
      )).rows[0].org_id
      ids.orgs.push(id)
      return id
    }
    const investor = async () => {
      const created = await request(app).post('/api/vault/investors').set(auth(admin)).send({
        investment_ticket_range: 'EUR 1M-5M', sector_focus: ['FINTECH'], profile: { full_name: `Late Fund ${stamp}`, email },
      })
      assert.equal(created.status, 201)
      ids.investors.push(created.body.data.investor_id)
      return created.body.data.investor_id
    }
    let roomId
    try {
      // Created from a prospect: no company yet, but a deal room is already given.
      const investorId = await investor()
      roomId = (await request(app).post('/api/vault/rooms').set(auth(admin)).send({ title: `Late room ${stamp}`, sector: 'FINTECH', ticket_range: 'EUR 1M-5M' })).body.data.room_id
      assert.equal((await request(app).post(`/api/vault/rooms/${roomId}/access`).set(auth(admin)).send({ investor_id: investorId })).status, 201)

      // The fund registers and is approved: an investor company with one user.
      const orgId = await org(`Late Fund ${stamp} S.L.`, 'INVESTOR')
      const userId = (await query(
        `INSERT INTO users (name, email, password_hash, role_id, org_id, status)
         VALUES ('Late Investor', $1, $2, (SELECT id FROM roles WHERE name = 'investor'), $3, 'active') RETURNING id`,
        [email, await bcrypt.hash(config.seedUserPassword, 4), orgId],
      )).rows[0].id
      const member = await loginAs(email)
      assert.equal(((await request(app).get('/api/vault/rooms').set(auth(member))).body.data || []).some((room) => room.room_id === roomId), false)

      const link = (body) => request(app).patch(`/api/vault/investors/${investorId}`).set(auth(admin)).send(body)
      assert.equal((await link({ org_id: await org(`Not An Investor ${stamp}`, 'CLIENT') })).status, 400)
      const linked = await link({ org_id: orgId })
      assert.equal(linked.status, 200, JSON.stringify(linked.body))
      assert.equal(linked.body.message, 'Investor linked to the company.')
      assert.ok(((await request(app).get('/api/vault/rooms').set(auth(member))).body.data || []).some((room) => room.room_id === roomId), 'the room shows on the Extranet')
      assert.equal((await query("SELECT count(*)::int AS total FROM notifications WHERE user_id = $1 AND title = 'Your deal rooms are ready'", [userId])).rows[0].total, 1)

      // One company, one investor record.
      const other = await investor()
      assert.equal((await request(app).patch(`/api/vault/investors/${other}`).set(auth(admin)).send({ org_id: orgId })).status, 409)
      assert.equal((await link({ org_id: null })).body.message, 'Investor unlinked from the company.')
    } finally {
      if (roomId) await query('DELETE FROM vault_deal_rooms WHERE room_id = $1', [roomId])
      await query('DELETE FROM users WHERE email = $1', [email])
      await query('DELETE FROM investors_vault WHERE investor_id = ANY($1)', [ids.investors])
      await query('DELETE FROM organizations WHERE org_id = ANY($1)', [ids.orgs])
    }
  })
})
