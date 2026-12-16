import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { createApp } from '../src/app.js'
import { frontendDir } from '../src/frontendStatic.js'

describe('single-app hosting (FRONTEND_DIST)', () => {
  let dir
  let app

  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gg-dist-'))
    fs.mkdirSync(path.join(dir, 'assets'))
    fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><div id="root"></div>')
    fs.writeFileSync(path.join(dir, 'assets', 'app-123.js'), 'console.log(1)')
    process.env.FRONTEND_DIST = dir
    app = createApp()
  })

  after(() => {
    delete process.env.FRONTEND_DIST
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('serves the screens with page security headers and keeps the API as it was', async () => {
    const home = await request(app).get('/')
    assert.equal(home.status, 200)
    assert.match(home.text, /id="root"/)
    assert.match(home.headers['content-security-policy'], /script-src 'self'/)
    assert.equal(home.headers['x-frame-options'], 'DENY')
    assert.equal(home.headers['cache-control'], 'no-cache')

    // A page address the browser reloads is the single-page app too.
    const deep = await request(app).get('/intranet/overview')
    assert.equal(deep.status, 200)
    assert.match(deep.text, /id="root"/)

    const asset = await request(app).get('/assets/app-123.js')
    assert.equal(asset.status, 200)
    assert.match(asset.headers['cache-control'], /immutable/)

    // The API still answers with JSON and its own strict policy; unknown API paths stay 404.
    const health = await request(app).get('/api/health')
    assert.equal(health.body.status, 'success')
    assert.match(health.headers['content-security-policy'], /default-src 'none'/)
    assert.equal((await request(app).get('/api/no-such-route')).status, 404)
  })

  it('stays off without the setting', async () => {
    delete process.env.FRONTEND_DIST
    const plain = createApp()
    process.env.FRONTEND_DIST = dir
    const home = await request(plain).get('/')
    assert.match(home.text, /backend is running/)
    assert.equal((await request(plain).get('/intranet/overview')).status, 404)
  })

  it('on Render, looks for the screens in frontend/dist without the setting', () => {
    delete process.env.FRONTEND_DIST
    process.env.RENDER = 'true'
    try {
      const found = frontendDir()
      const expected = path.resolve(import.meta.dirname, '../../frontend/dist')
      if (fs.existsSync(path.join(expected, 'index.html'))) assert.equal(found, expected)
      else assert.equal(found, null)
    } finally {
      delete process.env.RENDER
      process.env.FRONTEND_DIST = dir
    }
  })
})
