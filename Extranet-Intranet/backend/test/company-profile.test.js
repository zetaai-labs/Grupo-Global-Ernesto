import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'
import { profileSettings, visibleProfile } from '../src/services/companyProfile.service.js'

const auth = (session) => ({ Authorization: `Bearer ${session.token}` })
const binary = (res, callback) => {
  const chunks = []
  res.on('data', (chunk) => chunks.push(chunk))
  res.on('end', () => callback(null, Buffer.concat(chunks)))
}

describe('One-page company profile', () => {
  it('lets a company choose what others see, and builds the PDF', async () => {
    const customer = await loginAs('customer@gmail.com')
    const partner = await loginAs('partner@gmail.com')
    const hr = await loginAs('hr@gmail.com')
    const employee = await loginAs('employee@gmail.com')
    const orgId = customer.user.org_id || (await query("SELECT org_id FROM users WHERE email = 'customer@gmail.com'")).rows[0].org_id

    try {
      const own = await request(app).get('/api/organizations/me/profile').set(auth(customer))
      assert.equal(own.status, 200)
      assert.equal(own.body.data.full, true)
      assert.equal(own.body.data.settings.shared, false, 'nothing is shared until the company says so')

      // Not shared yet: other members cannot open it; staff always can.
      assert.equal((await request(app).get(`/api/organizations/${orgId}/profile`).set(auth(partner))).status, 404)
      assert.equal((await request(app).get(`/api/organizations/${orgId}/profile`).set(auth(employee))).status, 404)
      const staff = await request(app).get(`/api/organizations/${orgId}/profile`).set(auth(hr))
      assert.equal(staff.status, 200)
      assert.equal(staff.body.data.full, true)

      const saved = await request(app).put('/api/organizations/me/profile').set(auth(customer))
        .send({ summary: 'Retail chain in Spain looking for suppliers in India.', shared: true, show_contact: false, show_people: false, show_size: true, show_revenue: false })
      assert.equal(saved.status, 200)
      assert.equal((await request(app).put('/api/organizations/me/profile').set(auth(customer)).send({ summary: 'x'.repeat(700) })).status, 400)

      const directory = await request(app).get('/api/organizations/directory').set(auth(partner))
      assert.equal(directory.status, 200)
      const listed = directory.body.data.find((item) => item.org_id === orgId)
      assert.ok(listed, 'shared profiles appear in the member directory')
      assert.equal(listed.contact, null, 'contact details stay hidden unless the company shows them')
      assert.equal(listed.tax_id, undefined)
      assert.equal(listed.settings.summary, 'Retail chain in Spain looking for suppliers in India.')
      assert.equal((await request(app).get('/api/organizations/directory').set(auth(employee))).status, 403, 'staff without registry access and outsiders do not browse it')

      const pdf = await request(app).get(`/api/organizations/${orgId}/profile/pdf?lang=es`).set(auth(partner)).buffer().parse(binary)
      assert.equal(pdf.status, 200)
      assert.equal(pdf.headers['content-type'], 'application/pdf')
      assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF')
      const logged = await query("SELECT 1 FROM audit_logs WHERE action = 'COMPANY_PROFILE_DOWNLOADED' AND entity_id = $1 AND user_id = $2", [orgId, partner.user.id])
      assert.ok(logged.rowCount, 'downloads by other members are audited')

      const mine = await request(app).get('/api/organizations/me/profile/pdf').set(auth(customer)).buffer().parse(binary)
      assert.equal(mine.status, 200)
    } finally {
      await query("UPDATE organizations SET profile_settings = '{}'::jsonb WHERE org_id = $1", [orgId])
    }
  })

  it('hides private parts from other members', () => {
    const profile = {
      org_id: 'x', legal_name: 'A', sectors: [], interests: [], countries: '', company_size: '11-50', annual_revenue: 'Over €50M', tax_id: 'B1',
      contact: { name: 'N', email: 'e@x.test' }, people: [{ name: 'P', role: 'DIRECTOR' }], settings: profileSettings({ shared: true }),
    }
    const outside = visibleProfile(profile, false)
    assert.equal(outside.company_size, '11-50')
    assert.equal(outside.annual_revenue, null)
    assert.equal(outside.contact, null)
    assert.deepEqual(outside.people, [])
    assert.equal(outside.tax_id, undefined)
    assert.deepEqual(profileSettings({ shared: 'yes', summary: 5 }), { summary: '', shared: false, show_contact: false, show_people: false, show_size: true, show_revenue: false })
  })
})
