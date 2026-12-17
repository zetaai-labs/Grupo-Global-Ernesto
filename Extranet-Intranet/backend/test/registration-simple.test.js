import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app } from './helpers.js'
import { query } from '../src/config/database.js'

const pdf = Buffer.from('%PDF-1.4\n% test document\n')
const company = (type, stamp) => ({
  privacy_accepted: true, legal_name: `Simple ${type} ${stamp} S.L.`, tax_id: 'B12345678', country: 'ESP',
  region_corridor: 'SPAIN_EU', org_type: type, contact_name: 'Marta Ruiz', contact_email: `simple-${type.toLowerCase()}-${stamp}@example.test`,
})
const uploadAll = async (token) => {
  for (const docType of ['INCORPORATION_CERTIFICATE', 'LEGAL_REPRESENTATION', 'DIRECTOR_ID']) {
    const res = await request(app).post(`/api/public/onboarding/${token}/documents`).field('doc_type', docType).attach('file', pdf, `${docType}.pdf`)
    assert.equal(res.status, 201)
  }
}

describe('Simple company registration', () => {
  it('registers with only the company and contact, then asks for the membership before sending', async () => {
    const stamp = Date.now()
    const registered = await request(app).post('/api/public/onboarding').send(company('CLIENT', stamp))
    assert.equal(registered.status, 201, registered.body.message)
    const { token, org_id: orgId } = registered.body.data

    try {
      const status = await request(app).get(`/api/public/onboarding/${token}`)
      assert.equal(status.body.data.membership.track, 'MEMBER')
      assert.match(status.body.data.membership.missing, /plan/)

      await uploadAll(token)
      const early = await request(app).post(`/api/public/onboarding/${token}/submit`)
      assert.equal(early.status, 409, 'cannot be sent before the membership step')
      assert.match(early.body.message, /membership/i)

      const incomplete = await request(app).put(`/api/public/onboarding/${token}/membership`)
        .send({ membership_track: 'MEMBER', membership_plan_code: 'MEMBERSHIP_1Y', billing_address: 'Calle Mayor 1, 28013 Madrid, Spain', survey: { company_size: '7' } })
      assert.equal(incomplete.status, 400, 'an unknown survey answer is refused')

      const saved = await request(app).put(`/api/public/onboarding/${token}/membership`).send({
        membership_track: 'MEMBER', membership_plan_code: 'MEMBERSHIP_1Y', billing_address: 'Calle Mayor 1, 28013 Madrid, Spain',
        survey: { interests: ['Business matchmaking'], heard_from: 'Website' }, sectors: ['FINTECH'],
      })
      assert.equal(saved.status, 200, saved.body.message)
      const after = await request(app).get(`/api/public/onboarding/${token}`)
      assert.equal(after.body.data.membership.missing, null)
      assert.equal(after.body.data.membership.plan_code, 'MEMBERSHIP_1Y')
      assert.deepEqual(after.body.data.membership.sectors, ['FINTECH'])

      const sent = await request(app).post(`/api/public/onboarding/${token}/submit`)
      assert.equal(sent.status, 200)
      assert.equal(sent.body.data.passed, true)

      const locked = await request(app).put(`/api/public/onboarding/${token}/membership`).send({ membership_track: 'EXISTING_PARTNER', survey: { referred_by: 'Ernesto' } })
      assert.equal(locked.status, 409, 'nothing changes once it is with Compliance')
    } finally {
      await query('DELETE FROM organizations WHERE org_id = $1', [orgId]).catch(() => {})
    }
  })

  it('lets investors send straight after the documents (no fee, no questions)', async () => {
    const registered = await request(app).post('/api/public/onboarding').send(company('INVESTOR', Date.now()))
    assert.equal(registered.status, 201, registered.body.message)
    const { token, org_id: orgId } = registered.body.data
    try {
      const status = await request(app).get(`/api/public/onboarding/${token}`)
      assert.equal(status.body.data.membership.track, 'INVESTOR')
      assert.equal(status.body.data.membership.missing, null)
      await uploadAll(token)
      const sent = await request(app).post(`/api/public/onboarding/${token}/submit`)
      assert.equal(sent.status, 200)
    } finally {
      await query('DELETE FROM organizations WHERE org_id = $1', [orgId]).catch(() => {})
    }
  })

  it('only fills the form from Google or Microsoft after a real sign-in', async () => {
    const res = await request(app).post('/api/auth/oidc/signup')
    assert.equal(res.status, 404)
    const start = await request(app).get('/api/auth/oidc/google/start?purpose=register')
    assert.equal(start.status, 302)
    assert.match(start.headers.location, /\/onboarding\?sso_error=unavailable$/, 'without keys it returns to the form with a clear message')
  })
})
