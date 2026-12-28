import { afterEach, describe, it } from 'node:test'
import assert from 'node:assert/strict'
import express from 'express'
import request from 'supertest'
import { frontendProxyClient } from '../src/middleware/frontendProxy.js'

const SECRET = 'a-shared-secret-of-at-least-32-characters!'
const app = express()
app.use(frontendProxyClient)
app.get('/ip', (req, res) => res.json({ ip: req.ip }))

const ipFor = async (headers) => (await request(app).get('/ip').set(headers)).body.ip

// Render runs the site as two services: the visitor's address reaches the backend only through the
// frontend's nginx, which proves itself with the shared secret (sign-in map, rate limits).
describe('visitor address from the frontend proxy', () => {
  afterEach(() => { delete process.env.FRONTEND_PROXY_SECRET })

  it('uses the forwarded address only with the right secret', async () => {
    process.env.FRONTEND_PROXY_SECRET = SECRET
    assert.equal(await ipFor({ 'X-GG-Client-IP': '85.48.10.20', 'X-GG-Proxy-Secret': SECRET }), '85.48.10.20')
    assert.equal(await ipFor({ 'X-GG-Client-IP': '2a02:9130::1', 'X-GG-Proxy-Secret': SECRET }), '2a02:9130::1')
    // Someone sending the header themselves cannot choose their location.
    assert.notEqual(await ipFor({ 'X-GG-Client-IP': '85.48.10.20', 'X-GG-Proxy-Secret': 'guess' }), '85.48.10.20')
    assert.notEqual(await ipFor({ 'X-GG-Client-IP': '85.48.10.20' }), '85.48.10.20')
    // Not an address: ignored.
    assert.notEqual(await ipFor({ 'X-GG-Client-IP': 'evil, 1.2.3.4', 'X-GG-Proxy-Secret': SECRET }), 'evil, 1.2.3.4')
  })

  it('is off without a long enough secret on the server', async () => {
    assert.notEqual(await ipFor({ 'X-GG-Client-IP': '85.48.10.20', 'X-GG-Proxy-Secret': '' }), '85.48.10.20')
    process.env.FRONTEND_PROXY_SECRET = 'short'
    assert.notEqual(await ipFor({ 'X-GG-Client-IP': '85.48.10.20', 'X-GG-Proxy-Secret': 'short' }), '85.48.10.20')
  })
})
