import test from 'node:test'
import assert from 'node:assert/strict'
import { buildGmailRawMessage, sendGmailEmail } from './gmailProvider.mjs'

const credentials = {
  GMAIL_CLIENT_ID: 'client-id',
  GMAIL_CLIENT_SECRET: 'client-secret',
  GMAIL_REFRESH_TOKEN: 'refresh-token',
  GMAIL_SENDER_EMAIL: 'tech.in.air24@gmail.com'
}

test('Gmail message is UTF-8 encoded as a base64url multipart message', () => {
  const raw = buildGmailRawMessage({
    from: credentials.GMAIL_SENDER_EMAIL,
    to: 'customer@example.com',
    subject: 'Payment confirmed',
    text: 'Payment received: ₹1,250.00',
    html: '<p>Payment received: ₹1,250.00</p>'
  })
  const mime = atob(raw.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - raw.length % 4) % 4))
  const encodedParts = [...mime.matchAll(/Content-Transfer-Encoding: base64\r\n\r\n([A-Za-z0-9+/=\r\n]+)/g)]
  const decodedParts = encodedParts.map((match) =>
    new TextDecoder().decode(
      Uint8Array.from(atob(match[1].replace(/\s/g, '')), (character) => character.charCodeAt(0))
    )
  )

  assert.match(raw, /^[A-Za-z0-9_-]+$/)
  assert.match(mime, /From: Tech in Air <tech\.in\.air24@gmail\.com>/)
  assert.match(mime, /multipart\/alternative/)
  assert.match(mime, /Content-Type: text\/html; charset=UTF-8/)
  assert.equal(decodedParts.length, 2)
  assert.match(decodedParts.join('\n'), /₹1,250\.00/)
})

test('Gmail sender refreshes OAuth credentials and sends through the Gmail API', async () => {
  const calls = []
  const result = await sendGmailEmail({
    to: 'customer@example.com',
    subject: 'Order update',
    text: 'Your order is ready.',
    html: '<p>Your order is ready.</p>',
    env: credentials,
    fetchImpl: async (url, options) => {
      calls.push({ url, options })
      if (url === 'https://oauth2.googleapis.com/token') {
        return Response.json({ access_token: 'short-lived-token' })
      }
      return Response.json({ id: 'gmail-message-id' })
    }
  })

  assert.deepEqual(result, { ok: true, messageId: 'gmail-message-id' })
  assert.equal(calls.length, 2)
  assert.equal(calls[1].options.headers.Authorization, 'Bearer short-lived-token')
  assert.equal(calls[1].url, 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send')
  assert.equal(JSON.parse(calls[1].options.body).raw.includes('='), false)
})

test('Gmail configuration and provider failures return retryable error codes', async () => {
  const missing = await sendGmailEmail({
    to: 'customer@example.com',
    subject: 'Order update',
    text: 'Text',
    html: '<p>Text</p>',
    env: {}
  })
  assert.deepEqual(missing, { ok: false, errorCode: 'email_configuration_incomplete' })

  const failedToken = await sendGmailEmail({
    to: 'customer@example.com',
    subject: 'Order update',
    text: 'Text',
    html: '<p>Text</p>',
    env: credentials,
    fetchImpl: async () => Response.json({ error: 'invalid_grant' }, { status: 400 })
  })
  assert.deepEqual(failedToken, { ok: false, errorCode: 'gmail_token_refresh_failed' })
})

test('Gmail send network and HTTP failures are returned for outbox retry handling', async () => {
  let requests = 0
  const unavailable = await sendGmailEmail({
    to: 'customer@example.com',
    subject: 'Order update',
    text: 'Text',
    html: '<p>Text</p>',
    env: credentials,
    fetchImpl: async () => {
      requests += 1
      if (requests === 1) return Response.json({ access_token: 'short-lived-token' })
      throw new Error('network unavailable')
    }
  })
  assert.deepEqual(unavailable, { ok: false, errorCode: 'gmail_provider_request_failed' })

  requests = 0
  const rejected = await sendGmailEmail({
    to: 'customer@example.com',
    subject: 'Order update',
    text: 'Text',
    html: '<p>Text</p>',
    env: credentials,
    fetchImpl: async () => {
      requests += 1
      if (requests === 1) return Response.json({ access_token: 'short-lived-token' })
      return Response.json({ error: 'quota exceeded' }, { status: 429 })
    }
  })
  assert.deepEqual(rejected, { ok: false, errorCode: 'gmail_provider_failed' })
})
