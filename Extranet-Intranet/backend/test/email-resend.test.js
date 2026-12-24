import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { sendMail, smtpConfigured } from '../src/services/email.service.js'

describe('email over the Resend HTTPS API', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
    delete process.env.RESEND_API_KEY
  })

  it('sends through Resend when RESEND_API_KEY is set, attachments included', async () => {
    process.env.RESEND_API_KEY = 're_test_key'
    let sent
    globalThis.fetch = async (url, options) => {
      sent = { url, options, body: JSON.parse(options.body) }
      return new Response(JSON.stringify({ id: 'email_1' }), { status: 200 })
    }

    assert.equal(smtpConfigured(), true)
    await sendMail({
      to: 'user@example.org',
      subject: 'Reset',
      text: 'Link',
      replyTo: 'help@example.org',
      attachments: [{ filename: 'a.pdf', content: Buffer.from('PDF'), contentType: 'application/pdf' }],
    })

    assert.equal(sent.url, 'https://api.resend.com/emails')
    assert.equal(sent.options.headers.Authorization, 'Bearer re_test_key')
    assert.deepEqual(sent.body.to, ['user@example.org'])
    assert.equal(sent.body.reply_to, 'help@example.org')
    assert.deepEqual(sent.body.attachments, [{ filename: 'a.pdf', content: Buffer.from('PDF').toString('base64'), content_type: 'application/pdf' }])
  })

  it('reports a refusal from the provider as an error', async () => {
    process.env.RESEND_API_KEY = 're_test_key'
    globalThis.fetch = async () => new Response(JSON.stringify({ message: 'domain is not verified' }), { status: 403 })
    await assert.rejects(sendMail({ to: 'user@example.org', subject: 'x', text: 'y' }), /403.*domain is not verified/)
  })
})
