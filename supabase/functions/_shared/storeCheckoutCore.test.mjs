import test from 'node:test'
import assert from 'node:assert/strict'

import {
  createRazorpayOrder,
  getStorePaymentReadiness,
  razorpayRequest,
  resolveStoreCheckoutAuthenticatedUser,
  StoreCheckoutError,
  validateRazorpayOrder,
  validateRazorpayPayment,
  validateRazorpayRefund,
  validateStoreCustomer,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature
} from './storeCheckoutCore.mjs'

const policyVersions = {
  terms: '2026-10-12',
  privacy: '2026-10-12',
  cancellationRefund: 'store-refund-v1'
}

test('checkout identity requires a valid Auth user result', () => {
  const user = {
    id: '123e4567-e89b-42d3-a456-426614174006',
    email_confirmed_at: null
  }

  assert.deepEqual(
    resolveStoreCheckoutAuthenticatedUser({ data: { user }, error: null }),
    user
  )
  assert.throws(
    () => resolveStoreCheckoutAuthenticatedUser({
      data: { user: null },
      error: { status: 401 }
    }),
    (error) => error instanceof StoreCheckoutError && error.status === 401
  )
  assert.throws(
    () => resolveStoreCheckoutAuthenticatedUser({
      data: { user: null },
      error: { status: 503 }
    }),
    (error) => error instanceof StoreCheckoutError && error.status === 503
  )
})

function validPayload(overrides = {}) {
  return {
    customer: {
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '+918310808011',
      whatsapp: '',
      useSamePhoneForWhatsApp: true
    },
    deliveryMethod: 'both',
    additionalRequirements: '',
    consent: {
      termsAccepted: true,
      privacyAccepted: true,
      cancellationRefundAccepted: true
    },
    items: [{}],
    ...overrides
  }
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const bytes = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(message)
  )
  return Array.from(new Uint8Array(bytes), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

test('validates customer contact, delivery and consent without accepting unknown fields', () => {
  const customer = validateStoreCustomer(validPayload(), policyVersions)
  assert.equal(customer.customer.whatsapp, customer.customer.phone)
  assert.equal(customer.deliveryMethod, 'both')
  assert.equal(customer.consentSnapshot.cancellationRefundVersion, 'store-refund-v1')
  assert.equal(customer.customer.email, 'ada@example.com')

  assert.throws(
    () => validateStoreCustomer(validPayload({
      customer: { ...validPayload().customer, unexpected: 'value' }
    }), policyVersions),
    (error) => error.code === 'invalid_request'
  )
})

test('validates optional per-service requirements and deferred payment requests', () => {
  const valid = validateStoreCustomer(validPayload({
    deferPayment: true,
    serviceRequirements: [{
      productId: 'career-fresher-resume',
      requirements: 'Emphasize project experience.'
    }]
  }), policyVersions)
  assert.equal(valid.deferPayment, true)
  assert.deepEqual(valid.serviceRequirements, [{
    productId: 'career-fresher-resume',
    requirements: 'Emphasize project experience.'
  }])

  assert.throws(
    () => validateStoreCustomer(validPayload({ deferPayment: 'true' }), policyVersions),
    (error) => error.code === 'invalid_request'
  )
  assert.throws(
    () => validateStoreCustomer(validPayload({
      serviceRequirements: [{
        productId: 'unrelated-product',
        requirements: 'Notes'
      }]
    }), policyVersions),
    (error) => error.code === 'invalid_requirements'
  )
})

test('requires a valid WhatsApp number when WhatsApp delivery is selected', () => {
  assert.throws(
    () => validateStoreCustomer(validPayload({
      customer: {
        ...validPayload().customer,
        useSamePhoneForWhatsApp: false,
        whatsapp: ''
      },
      deliveryMethod: 'whatsapp'
    }), policyVersions),
    (error) => error.code === 'invalid_delivery'
  )
  assert.throws(
    () => validateStoreCustomer(validPayload({
      customer: { ...validPayload().customer, phone: '83108088011' }
    }), policyVersions),
    (error) => error.code === 'invalid_customer'
  )
})

test('requires explicit acceptance of all policies and a published policy version', () => {
  for (const field of [
    'termsAccepted',
    'privacyAccepted',
    'cancellationRefundAccepted'
  ]) {
    const consent = { ...validPayload().consent, [field]: false }
    assert.throws(
      () => validateStoreCustomer(validPayload({ consent }), policyVersions),
      (error) => error.code === 'missing_consent'
    )
  }

  const missingRefundConsent = { ...validPayload().consent }
  delete missingRefundConsent.cancellationRefundAccepted
  assert.throws(
    () => validateStoreCustomer(validPayload({ consent: missingRefundConsent }), policyVersions),
    (error) => error.code === 'missing_consent'
  )

  assert.throws(
    () => validateStoreCustomer(validPayload(), {
      terms: '2026-10-12',
      privacy: '2026-10-12'
    }),
    (error) => error.code === 'missing_consent'
  )
})

test('payment readiness defaults off and requires live configuration plus owner readiness flags', () => {
  const configured = {
    STORE_PAYMENTS_ENABLED: 'true',
    SUPABASE_URL: 'https://project.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'server-only',
    RAZORPAY_KEY_ID: 'rzp_live_public',
    RAZORPAY_KEY_SECRET: 'server-only',
    RAZORPAY_WEBHOOK_SECRET: 'server-only',
    STORE_TERMS_POLICY_VERSION: '2026-10-12',
    STORE_PRIVACY_POLICY_VERSION: '2026-10-12',
    STORE_CANCEL_REFUND_POLICY_VERSION: 'store-refund-v1',
    STORE_CHECKOUT_SCHEMA_READY: 'true'
  }
  assert.equal(getStorePaymentReadiness({}).enabled, false)
  assert.equal(getStorePaymentReadiness({ ...configured, STORE_PAYMENTS_ENABLED: 'false' }).enabled, false)
  assert.equal(getStorePaymentReadiness({ ...configured, STORE_CHECKOUT_SCHEMA_READY: 'false' }).enabled, false)
  assert.equal(getStorePaymentReadiness(configured).enabled, true)
  assert.equal(getStorePaymentReadiness(configured).publicKey, 'rzp_live_public')
})

test('verifies payment signatures using the server order ID and rejects invalid signatures', async () => {
  const signature = await hmac('payment-secret', 'order_123|pay_456')
  assert.equal(await verifyRazorpayPaymentSignature({
    secret: 'payment-secret',
    razorpayOrderId: 'order_123',
    razorpayPaymentId: 'pay_456',
    signature
  }), true)
  assert.equal(await verifyRazorpayPaymentSignature({
    secret: 'payment-secret',
    razorpayOrderId: 'order_attacker',
    razorpayPaymentId: 'pay_456',
    signature
  }), false)
  assert.equal(await verifyRazorpayPaymentSignature({
    secret: 'payment-secret',
    razorpayOrderId: 'order_123',
    razorpayPaymentId: 'pay_456',
    signature: 'invalid'
  }), false)
})

test('verifies webhook signatures over the unchanged raw request body', async () => {
  const rawBody = '{"id":"evt_1","event":"payment.captured"}'
  const signature = await hmac('webhook-secret', rawBody)
  assert.equal(await verifyRazorpayWebhookSignature({
    secret: 'webhook-secret',
    rawBody,
    signature
  }), true)
  assert.equal(await verifyRazorpayWebhookSignature({
    secret: 'webhook-secret',
    rawBody: '{ "event" : "payment.captured", "id" : "evt_1" }',
    signature
  }), false)
  assert.equal(await verifyRazorpayWebhookSignature({
    secret: 'webhook-secret',
    rawBody: `${rawBody} `,
    signature
  }), false)
})

test('validates Razorpay order, payment amount, currency, mapping and capture status', () => {
  assert.equal(validateRazorpayOrder({
    id: 'order_abc123',
    amount: 9900,
    currency: 'INR',
    receipt: 'TIA-receipt',
    status: 'created'
  }, { amountPaise: 9900, receipt: 'TIA-receipt' }).id, 'order_abc123')

  const expected = { razorpayOrderId: 'order_abc123', amountPaise: 9900 }
  assert.equal(validateRazorpayPayment({
    id: 'pay_abc123',
    order_id: 'order_abc123',
    amount: 9900,
    currency: 'INR',
    status: 'captured',
    method: 'upi'
  }, expected).status, 'captured')
  assert.equal(validateRazorpayPayment({
    id: 'pay_abc124',
    order_id: 'order_abc123',
    amount: 9900,
    currency: 'INR',
    status: 'authorized'
  }, expected).status, 'authorized')
  assert.equal(validateRazorpayPayment({
    id: 'pay_abc125',
    order_id: 'order_abc123',
    amount: 9900,
    currency: 'INR',
    status: 'failed'
  }, expected).status, 'failed')

  assert.throws(
    () => validateRazorpayPayment({
      id: 'pay_abc123',
      order_id: 'order_wrong',
      amount: 9900,
      currency: 'INR',
      status: 'captured'
    }, expected),
    (error) => error.code === 'provider_payment_mismatch'
  )
  assert.throws(
    () => validateRazorpayPayment({
      id: 'pay_abc123',
      order_id: 'order_abc123',
      amount: 9901,
      currency: 'INR',
      status: 'captured'
    }, expected),
    (error) => error.code === 'provider_payment_mismatch'
  )
  assert.throws(
    () => validateRazorpayPayment({
      id: 'pay_abc123',
      order_id: 'order_abc123',
      amount: 9900,
      currency: 'USD',
      status: 'captured'
    }, expected),
    (error) => error.code === 'provider_payment_mismatch'
  )
})

test('validates refund provider identity, amount and state', () => {
  const refund = validateRazorpayRefund({
    id: 'rfnd_abc123',
    payment_id: 'pay_abc123',
    amount: 2500,
    currency: 'INR',
    status: 'processed'
  }, { razorpayPaymentId: 'pay_abc123' })
  assert.equal(refund.amountPaise, 2500)
  assert.equal(validateRazorpayRefund({
    id: 'rfnd_abc124',
    payment_id: 'pay_abc123',
    amount: 2500,
    currency: 'INR',
    status: 'failed'
  }, { razorpayPaymentId: 'pay_abc123' }).status, 'failed')

  assert.throws(
    () => validateRazorpayRefund({
      id: 'rfnd_abc123',
      payment_id: 'pay_other',
      amount: 2500,
      currency: 'INR',
      status: 'processed'
    }, { razorpayPaymentId: 'pay_abc123' }),
    (error) => error.code === 'provider_refund_mismatch'
  )
})

test('Razorpay order diagnostics contain field names but no response values', () => {
  assert.throws(
    () => validateRazorpayOrder({
      id: 'invalid-order-id',
      amount: 9900,
      currency: 'INR',
      receipt: 'sensitive-receipt',
      status: 'created'
    }, { amountPaise: 10000, receipt: 'expected-receipt' }),
    (error) => {
      assert.equal(error.status, 502)
      assert.deepEqual(error.diagnostics, {
        stage: 'razorpay_order_validation',
        mismatches: ['id', 'amount', 'receipt']
      })
      assert.equal(JSON.stringify(error.diagnostics).includes('sensitive-receipt'), false)
      return true
    }
  )
})

test('creates INR Razorpay orders from backend amounts and never retries ambiguous responses', async () => {
  let calls = 0
  const order = await createRazorpayOrder({
    keyId: 'rzp_test_id',
    keySecret: 'mock-only',
    amountPaise: 9900,
    receipt: 'TIA-receipt',
    fetchImpl: async (url, options) => {
      calls += 1
      assert.equal(url, 'https://api.razorpay.com/v1/orders')
      assert.equal(options.method, 'POST')
      assert.deepEqual(JSON.parse(options.body), {
        amount: 9900,
        currency: 'INR',
        receipt: 'TIA-receipt',
        notes: { source: 'tech-in-air-store' }
      })
      return new Response(JSON.stringify({
        id: 'order_abc123',
        amount: 9900,
        currency: 'INR',
        receipt: 'TIA-receipt',
        status: 'created'
      }), { status: 200 })
    }
  })
  assert.equal(order.id, 'order_abc123')
  assert.equal(calls, 1)

  calls = 0
  await assert.rejects(
    () => createRazorpayOrder({
      keyId: 'rzp_test_id',
      keySecret: 'mock-only',
      amountPaise: 9900,
      receipt: 'TIA-receipt',
      fetchImpl: async () => {
        calls += 1
        throw new TypeError('network timeout')
      }
    }),
    (error) => error instanceof TypeError
  )
  assert.equal(calls, 1)
})

test('Razorpay rejection diagnostics expose only safe status and provider code', async () => {
  await assert.rejects(
    () => razorpayRequest('/orders', {
      keyId: 'rzp_test_id',
      keySecret: 'mock-only',
      method: 'POST',
      body: { amount: 9900, currency: 'INR' },
      fetchImpl: async () => new Response(JSON.stringify({
        error: {
          code: 'BAD_REQUEST_ERROR',
          description: 'Sensitive provider response text'
        }
      }), { status: 401 })
    }),
    (error) => {
      assert.equal(error.status, 502)
      assert.deepEqual(error.diagnostics, {
        stage: 'razorpay_api',
        providerStatus: 401,
        providerCode: 'BAD_REQUEST_ERROR'
      })
      assert.equal(JSON.stringify(error.diagnostics).includes('Sensitive'), false)
      return true
    }
  )
})
