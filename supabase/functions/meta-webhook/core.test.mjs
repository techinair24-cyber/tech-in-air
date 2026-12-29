import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import {
  claimMetaWebhookEvent,
  extractMetaEvents,
  MetaWebhookError,
  verifyMetaChallenge,
  verifyMetaSignature,
} from '../_shared/metaWebhookCore.mjs'

test('verifies a valid Meta webhook challenge', () => {
  const challenge = verifyMetaChallenge(
    'https://example.test/functions/v1/meta-webhook?hub.mode=subscribe&hub.verify_token=local-test-token&hub.challenge=abc123',
    'local-test-token'
  )
  assert.equal(challenge, 'abc123')
})

test('rejects an invalid verify token', () => {
  assert.throws(
    () => verifyMetaChallenge(
      'https://example.test/functions/v1/meta-webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=abc123',
      'local-test-token'
    ),
    (error) => error instanceof MetaWebhookError && error.status === 403
  )
})

test('accepts a valid Meta HMAC signature', async () => {
  const rawBody = '{"object":"whatsapp_business_account","entry":[]}'
  const signature = `sha256=${crypto
    .createHmac('sha256', 'test-app-secret')
    .update(rawBody)
    .digest('hex')}`

  await assert.doesNotReject(() =>
    verifyMetaSignature(rawBody, signature, 'test-app-secret')
  )
})

test('rejects an invalid Meta HMAC signature', async () => {
  await assert.rejects(
    () => verifyMetaSignature(
      '{"object":"whatsapp_business_account","entry":[]}',
      'sha256=' + '0'.repeat(64),
      'test-app-secret'
    ),
    (error) => error instanceof MetaWebhookError && error.status === 403
  )
})

test('extracts incoming messages and delivery statuses safely', () => {
  const events = extractMetaEvents({
    object: 'whatsapp_business_account',
    entry: [{
      id: 'page-1',
      time: 1700000000,
      changes: [{
        value: {
          metadata: { phone_number_id: 'phone-1' },
          messages: [{
            id: 'message-1',
            from: '919000000000',
            timestamp: '1700000001',
            type: 'text',
            text: { body: 'Hello' },
          }],
          statuses: [{
            id: 'message-1',
            recipient_id: '919000000000',
            status: 'delivered',
            timestamp: '1700000002',
          }],
        },
      }],
    }],
  })

  assert.equal(events.length, 2)
  assert.equal(events[0].eventType, 'incoming_message')
  assert.equal(events[1].eventType, 'delivery_status')
  assert.equal(events[0].payload.sender, '919000000000')
})

test('protects against duplicate Meta events', async () => {
  const claimed = new Set()
  const service = {
    from() {
      return {
        insert(row) {
          return {
            select() {
              return {
                async maybeSingle() {
                  if (claimed.has(row.provider_event_id)) {
                    return { data: null, error: { code: '23505' } }
                  }
                  claimed.add(row.provider_event_id)
                  return { data: { id: 'event-row-1' }, error: null }
                },
              }
            },
          }
        },
      }
    },
  }
  const event = {
    providerEventId: 'message:page-1:message-1',
    eventType: 'incoming_message',
    payload: { messageId: 'message-1' },
  }

  assert.equal((await claimMetaWebhookEvent(service, event)).duplicate, false)
  assert.equal((await claimMetaWebhookEvent(service, event)).duplicate, true)
})
