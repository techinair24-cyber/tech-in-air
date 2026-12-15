import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildTextEmailTemplate,
  getStaleNotificationState,
  MAX_NOTIFICATION_ATTEMPTS,
  notificationEventKey,
  notificationProcessorSecretMatches,
  NOTIFICATION_EVENT_TEMPLATES
} from './notificationCore.mjs'

test('notification processor authentication compares only configured non-empty secrets', async () => {
  assert.equal(await notificationProcessorSecretMatches('secret-value', 'secret-value'), true)
  assert.equal(await notificationProcessorSecretMatches('secret-value', 'wrong-secret'), false)
  assert.equal(await notificationProcessorSecretMatches('', ''), false)
  assert.equal(await notificationProcessorSecretMatches('secret-value', 'x'.repeat(1025)), false)
})

test('notification processor accepts a 64-character secret from a case-insensitive HTTP header', async () => {
  const generatedSecret = 'ab'.repeat(32)
  const headers = new Headers({ 'X-Store-Notification-Secret': generatedSecret })
  const supplied = headers.get('x-store-notification-secret') || ''

  assert.equal(generatedSecret.length, 64)
  assert.equal(await notificationProcessorSecretMatches(generatedSecret, supplied), true)
  assert.equal(await notificationProcessorSecretMatches(generatedSecret, `${supplied}\n`), false)
})

test('stale processing recovery retries within the attempt limit and exhausts at the limit', () => {
  assert.deepEqual(getStaleNotificationState(MAX_NOTIFICATION_ATTEMPTS - 1), {
    status: 'pending',
    historyStatus: 'retry_scheduled'
  })
  assert.deepEqual(getStaleNotificationState(MAX_NOTIFICATION_ATTEMPTS), {
    status: 'failed',
    historyStatus: 'failed'
  })
})

test('notification idempotency keys include channel, order and event', () => {
  assert.equal(
    notificationEventKey('TIA-123', 'payment_successful', 'email'),
    'email:TIA-123:payment_successful'
  )
  assert.equal(notificationEventKey('', 'payment_successful', 'email'), null)
  assert.equal(notificationEventKey('TIA-123', 'payment_successful', 'sms'), null)
})

test('email templates remain branded and include no secret values', () => {
  const template = buildTextEmailTemplate({
    eventType: 'payment_successful',
    customerName: '  Test Customer  ',
    orderNumber: 'TIA-TEST',
    status: 'paid',
    order: {
      currency: 'INR',
      total_paise: 125000,
      order_status: 'confirmed'
    },
    items: [{ product_name: 'Website package', quantity: 1, total_price_paise: 125000 }]
  })
  assert.equal(template.subject, 'Payment confirmed')
  assert.match(template.text, /Hello Test Customer/)
  assert.match(template.text, /TIA-TEST/)
  assert.match(template.text, /Order total: INR 1250\.00/)
  assert.match(template.text, /Website package/)
  assert.match(template.html, /<html lang="en">/)
  assert.match(template.html, /View your account/)
  assert.match(template.text, /Tech in Air/)
  assert.equal(template.text.includes('rzp_'), false)
})

test('free coupon order confirmation states no payment was taken and includes its discount', () => {
  const template = buildTextEmailTemplate({
    eventType: 'order_confirmation',
    customerName: 'Test Customer',
    order: {
      order_number: 'TIA-FREE',
      payment_status: 'free',
      order_status: 'confirmed',
      currency: 'INR',
      subtotal_paise: 9900,
      discount_paise: 9900,
      coupon_code: 'Dt2418',
      total_paise: 0
    },
    items: [{ product_name: 'Resume service', quantity: 1, total_price_paise: 9900 }]
  })

  assert.match(template.text, /No payment due \(fully discounted\)/)
  assert.match(template.text, /Original subtotal: INR 99\.00/)
  assert.match(template.text, /Coupon Dt2418 discount: INR 99\.00/)
  assert.match(template.html, /No payment due \(fully discounted\)/)
  assert.doesNotMatch(template.text, /payment receipt/i)
})

test('email templates cover account verification, order updates and safely escape customer data', () => {
  const welcome = buildTextEmailTemplate({
    eventType: 'welcome',
    customerName: '<Customer>',
    status: 'verified'
  })
  assert.match(welcome.text, /email is verified/)
  assert.match(welcome.html, /&lt;Customer&gt;/)

  const requirements = buildTextEmailTemplate({
    eventType: 'requirements_received',
    customerName: 'Customer',
    order: {
      order_number: 'TIA-42',
      payment_status: 'paid',
      order_status: 'requirements_received',
      customer_requirements: '<script>not markup</script>',
      total_paise: 50000
    }
  })
  assert.match(requirements.text, /Requirements:/)
  assert.match(requirements.html, /&lt;script&gt;not markup&lt;\/script&gt;/)
  assert.doesNotMatch(requirements.html, /<script>not markup<\/script>/)

  for (const eventType of [
    'order_confirmation',
    'payment_successful',
    'payment_failed',
    'project_accepted',
    'project_in_progress',
    'ready_for_delivery',
    'order_delivered',
    'order_completed',
    'order_cancelled',
    'refund_processed',
    'account_deletion_requested'
  ]) {
    assert.ok(buildTextEmailTemplate({ eventType }), `${eventType} email template exists`)
  }
})

test('optional notification event mapping is explicitly supported', () => {
  assert.equal(NOTIFICATION_EVENT_TEMPLATES.ready_for_delivery.whatsappTemplate, 'ready_for_delivery')
  assert.equal(NOTIFICATION_EVENT_TEMPLATES.payment_failed.whatsappTemplate, null)
  assert.equal(NOTIFICATION_EVENT_TEMPLATES.refund_processed.emailSubject, 'Refund processed')
  assert.equal(NOTIFICATION_EVENT_TEMPLATES.account_deletion_requested.whatsappTemplate, null)
  const deletion = buildTextEmailTemplate({
    eventType: 'account_deletion_requested',
    customerName: 'Customer'
  })
  assert.match(deletion.text, /have not been deleted/i)
  assert.doesNotMatch(deletion.text, /deletion reason/i)
})
