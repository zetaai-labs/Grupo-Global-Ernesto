import { after, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import { app, loginAs } from './helpers.js'
import { query } from '../src/config/database.js'

const auth = (s) => ({ Authorization: `Bearer ${s.token}` })
const stamp = Date.now()
const future = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)
const created = { products: [], quotes: [], orders: [] }

after(async () => {
  await query('DELETE FROM zx_orders WHERE order_id = ANY($1::uuid[])', [created.orders])
  await query('DELETE FROM zx_quotes WHERE quote_id = ANY($1::uuid[])', [created.quotes])
  await query('DELETE FROM zx_products WHERE product_id = ANY($1::uuid[])', [created.products])
})

async function make(session, body) {
  const res = await request(app).post('/api/zylax/products').set(auth(session)).send({ tax_rate: 21, ...body })
  assert.equal(res.status, 201, res.body.message)
  created.products.push(res.body.data.product_id)
  return res.body.data
}

describe('Commercial portfolio', () => {
  it('lists products and services for sellers, with search, categories and a sales guide managers keep', async () => {
    const [admin, manager, employee, finance, partner, hr, customer] = await Promise.all(
      ['admin', 'manager', 'employee', 'finance', 'partner', 'hr', 'customer'].map((name) => loginAs(`${name}@gmail.com`)),
    )
    const category = `Cloud ${stamp}`
    const product = await make(admin, { sku: `PF-${stamp}-P`, name: `Backup Box ${stamp}`, category, unit_price_eur: 100, stock_qty: 4, specifications: '2 TB, encrypted' })
    const service = await make(admin, { sku: `PF-${stamp}-S`, name: `Setup Service ${stamp}`, kind: 'SERVICE', category: category.toLowerCase(), unit_price_eur: 50, stock_qty: 0 })
    assert.equal(product.kind, 'PRODUCT', 'products are the default')
    assert.equal(service.kind, 'SERVICE')
    assert.equal((await request(app).post('/api/zylax/products').set(auth(admin)).send({ sku: `PF-${stamp}-X`, name: 'Bad kind', kind: 'THING', unit_price_eur: 1 })).status, 400)

    // Who can open it: commercial staff and partners; not HR or customers.
    for (const session of [admin, manager, employee, finance, partner]) {
      assert.equal((await request(app).get('/api/portfolio').set(auth(session))).status, 200, session.user.role)
    }
    assert.equal((await request(app).get('/api/portfolio').set(auth(hr))).status, 403)
    assert.equal((await request(app).get('/api/portfolio').set(auth(customer))).status, 403)
    assert.equal((await request(app).get('/api/portfolio')).status, 401)

    // Search by name, filter by category (any letter case) and by kind; prices with and without VAT.
    const found = await request(app).get('/api/portfolio').query({ q: `box ${stamp}` }).set(auth(employee))
    assert.deepEqual(found.body.data.map((item) => item.product_id), [product.product_id])
    assert.equal(found.body.data[0].price_with_tax_eur, 121)
    assert.equal(found.body.data[0].specifications, '2 TB, encrypted')
    assert.equal(found.body.data[0].has_guide, false)
    const inCategory = await request(app).get('/api/portfolio').query({ category: category.toUpperCase() }).set(auth(employee))
    assert.equal(inCategory.body.data.length, 2, 'one category, whatever the letter case')
    assert.equal(inCategory.body.meta.categories.filter((c) => c.name.toLowerCase() === category.toLowerCase()).length, 1)
    assert.equal(inCategory.body.meta.can_edit, false)
    const services = await request(app).get('/api/portfolio').query({ category, kind: 'service' }).set(auth(employee))
    assert.deepEqual(services.body.data.map((item) => item.product_id), [service.product_id])
    assert.equal(services.body.data[0].stock_qty, null, 'services have no stock')
    assert.equal((await request(app).get('/api/portfolio').query({ q: '%' }).set(auth(employee))).body.data.some((i) => i.product_id === product.product_id), false, 'wildcards are literal')

    // The sales guide: managers write it, sellers read it.
    const guide = {
      selling_points: ['Restores a full office in under an hour', 'No monthly fee'],
      needs_solved: ['Fear of losing client files'],
      faqs: [{ question: 'Does it work offline?', answer: 'Yes, it keeps local copies.' }, { question: 'Warranty?', answer: 'Three years.' }],
    }
    assert.equal((await request(app).put(`/api/portfolio/${product.product_id}/guide`).set(auth(employee)).send(guide)).status, 403)
    assert.equal((await request(app).put(`/api/portfolio/${product.product_id}/guide`).set(auth(partner)).send(guide)).status, 403)
    assert.equal((await request(app).put(`/api/portfolio/${product.product_id}/guide`).set(auth(manager)).send({ faqs: [{ question: 'No answer?', answer: ' ' }] })).status, 400)
    assert.equal((await request(app).put(`/api/portfolio/${product.product_id}/guide`).set(auth(manager)).send({ selling_points: Array(31).fill('Point') })).status, 400)
    const saved = await request(app).put(`/api/portfolio/${product.product_id}/guide`).set(auth(manager)).send(guide)
    assert.equal(saved.status, 200, saved.body.message)
    assert.deepEqual(saved.body.data.guide.selling_points, guide.selling_points)

    const read = await request(app).get(`/api/portfolio/${product.product_id}`).set(auth(employee))
    assert.equal(read.status, 200)
    assert.deepEqual(read.body.data.guide.needs_solved, guide.needs_solved)
    assert.deepEqual(read.body.data.guide.faqs, guide.faqs, 'questions keep their order')
    assert.equal(read.body.data.guide.updated_by, manager.user.name)
    assert.equal(read.body.data.has_guide, true)
    assert.equal(read.body.data.can_edit, false)
    const forPartner = await request(app).get(`/api/portfolio/${product.product_id}`).set(auth(partner))
    assert.equal(forPartner.body.data.guide.faqs.length, 2)
    assert.equal(forPartner.body.data.guide.updated_by, null, 'staff names stay internal')

    // Saving again replaces the guide, questions included.
    await request(app).put(`/api/portfolio/${product.product_id}/guide`).set(auth(admin)).send({ selling_points: ['Only one'], faqs: [] })
    const replaced = (await request(app).get(`/api/portfolio/${product.product_id}`).set(auth(employee))).body.data.guide
    assert.deepEqual([replaced.selling_points, replaced.needs_solved, replaced.faqs], [['Only one'], [], []])
    const audit = await query("SELECT count(*)::int AS n FROM audit_logs WHERE action = 'PORTFOLIO_GUIDE_UPDATED' AND entity_id = $1", [product.product_id])
    assert.equal(audit.rows[0].n, 2)

    // Inactive items leave the portfolio; unknown ids are 404.
    await request(app).patch(`/api/zylax/products/${product.product_id}`).set(auth(admin)).send({ active: false })
    assert.equal((await request(app).get(`/api/portfolio/${product.product_id}`).set(auth(employee))).status, 404)
    assert.equal((await request(app).get('/api/portfolio/not-an-id').set(auth(employee))).status, 400)
  })

  it('sells a service without touching stock', async () => {
    const [admin, employee] = await Promise.all(['admin', 'employee'].map((name) => loginAs(`${name}@gmail.com`)))
    const iberia = (await query("SELECT org_id FROM organizations WHERE legal_name = 'Iberia Retail S.L.'")).rows[0].org_id
    const service = await make(admin, { sku: `PF-${stamp}-Q`, name: `Training ${stamp}`, kind: 'SERVICE', unit_price_eur: 80, stock_qty: 0 })
    const quote = await request(app).post('/api/zylax/quotes').set(auth(employee)).send({ customer_org_id: iberia, valid_until: future, lines: [{ product_id: service.product_id, qty: 3 }] })
    assert.equal(quote.status, 201, quote.body.message)
    created.quotes.push(quote.body.data.quote_id)
    const sent = await request(app).post(`/api/zylax/quotes/${quote.body.data.quote_id}/send`).set(auth(employee))
    assert.equal(sent.status, 200, sent.body.message)
    const order = await query('SELECT order_id FROM zx_orders WHERE quote_id = $1', [quote.body.data.quote_id])
    created.orders.push(...order.rows.map((row) => row.order_id))
    assert.equal((await query('SELECT stock_qty FROM zx_products WHERE product_id = $1', [service.product_id])).rows[0].stock_qty, 0)
  })
})
