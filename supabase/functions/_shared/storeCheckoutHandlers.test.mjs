import test from 'node:test'
import assert from 'node:assert/strict'

import {
  createOrderHandler,
  orderStatusHandler,
  paymentWebhookHandler,
  verifyGamingThumbnailUploads,
  verifyInvitationPhotoUploads,
  verifyPaymentHandler
} from './storeCheckoutHandlers.mjs'

const enabledEnv = {
  STORE_PAYMENTS_ENABLED: 'true',
  SUPABASE_URL: 'https://project.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'mock-server-key',
  RAZORPAY_KEY_ID: 'rzp_test_id',
  RAZORPAY_KEY_SECRET: 'mock-server-secret',
  RAZORPAY_WEBHOOK_SECRET: 'mock-webhook-secret',
  STORE_TERMS_POLICY_VERSION: '2026-10-12',
  STORE_PRIVACY_POLICY_VERSION: '2026-10-12',
  STORE_CANCEL_REFUND_POLICY_VERSION: 'store-refund-v1',
  STORE_CHECKOUT_SCHEMA_READY: 'true'
}

const accessToken = 'A'.repeat(43)
const idempotencyToken = 'B'.repeat(43)
const orderNumber = 'TIA-0123456789ABCDEF0123456789ABCDEF'
const productItem = {
  productId: 'career-fresher-resume',
  productSlug: 'fresher-resume',
  packageId: 'india-basic-resume',
  countryCode: 'india',
  resumeTypeId: 'fresher',
  sectorId: 'it-technology',
  industryId: 'software-it',
  jobRoleId: 'software-it-software-developer',
  experienceLevelId: 'graduate-fresher',
  addOnIds: [],
  configuration: { deliverySpeed: 'standard' },
  quantity: 1
}

function customerPayload(overrides = {}) {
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
    items: [productItem],
    ...overrides
  }
}

function request(headers = {}) {
  return new Request('https://functions.example/store', {
    method: 'POST',
    headers: new Headers({
      'content-type': 'application/json',
      origin: 'http://127.0.0.1:5174',
      ...headers
    })
  })
}

function validHeaders() {
  return {
    'idempotency-key': idempotencyToken,
    'x-store-order-token': accessToken
  }
}

function mockService(handlers = {}) {
  const calls = []
  return {
    calls,
    async rpc(name, args) {
      calls.push({ name, args })
      if (handlers[name]) return { data: await handlers[name](args), error: null }
      if (name === 'consume_store_checkout_rate_limit') return { data: true, error: null }
      throw new Error(`Unexpected RPC: ${name}`)
    }
  }
}

function internalOrder(created = true) {
  return { created, orderId: '123e4567-e89b-12d3-a456-426614174000', orderNumber, totalPaise: 9900 }
}

test('requires uploaded photos matching each invitation product before payment confirmation', async () => {
  const expectedPhoto = {
    clientUploadId: '123e4567-e89b-42d3-a456-426614174002',
    productId: 'invitation-wedding-invitation'
  }
  const pricing = {
    items: [{
      categoryId: 'invitations',
      productId: expectedPhoto.productId,
      configuration: { photoUploadIds: [expectedPhoto.clientUploadId] }
    }]
  }
  const makeService = (documents) => ({
    from(table) {
      const filters = {}
      const query = {
        select() { return this },
        eq(field, value) { filters[field] = value; return this },
        in(field, values) { filters[field] = values; return this },
        async maybeSingle() {
          assert.equal(table, 'store_orders')
          assert.equal(filters.order_number, orderNumber)
          assert.equal(filters.customer_access_token_hash, 'c'.repeat(64))
          return { data: { id: '123e4567-e89b-42d3-a456-426614174003' }, error: null }
        },
        then(resolve, reject) {
          assert.equal(table, 'store_customer_documents')
          assert.equal(filters.order_id, '123e4567-e89b-42d3-a456-426614174003')
          assert.deepEqual(filters.client_upload_id, [expectedPhoto.clientUploadId])
          return Promise.resolve({ data: documents, error: null }).then(resolve, reject)
        }
      }
      return query
    }
  })

  await assert.rejects(
    verifyInvitationPhotoUploads(
      makeService([{
        client_upload_id: expectedPhoto.clientUploadId,
        product_id: expectedPhoto.productId,
        upload_status: 'reserved'
      }]),
      orderNumber,
      'c'.repeat(64),
      pricing
    ),
    (error) => error.code === 'invitation_photos_not_uploaded'
  )
  await verifyInvitationPhotoUploads(
    makeService([{
      client_upload_id: expectedPhoto.clientUploadId,
      product_id: expectedPhoto.productId,
      upload_status: 'uploaded'
    }]),
    orderNumber,
    'c'.repeat(64),
    pricing
  )
})

test('requires Gaming photo and reference uploads to match the same product order item', async () => {
  const photoId = '123e4567-e89b-42d3-a456-426614174004'
  const referenceId = '123e4567-e89b-42d3-a456-426614174005'
  const productId = 'gaming-thumbnail'
  const pricing = {
    items: [{
      categoryId: 'gaming',
      productId,
      configuration: {
        customerPhotoIncluded: 'yes',
        customerPhotoUploadId: photoId,
        referenceUploadId: referenceId
      }
    }]
  }
  const makeService = (documents) => ({
    from(table) {
      const filters = {}
      const orderItemId = '123e4567-e89b-42d3-a456-426614174007'
      const query = {
        select() { return this },
        eq(field, value) { filters[field] = value; return this },
        in(field, values) { filters[field] = values; return this },
        async maybeSingle() {
          assert.equal(table, 'store_orders')
          return { data: { id: '123e4567-e89b-42d3-a456-426614174006' }, error: null }
        },
        then(resolve, reject) {
          if (table === 'store_order_items') {
            assert.equal(filters.order_id, '123e4567-e89b-42d3-a456-426614174006')
            return Promise.resolve({
              data: [{
                id: orderItemId,
                product_id: productId,
                configuration: {
                  customerPhotoUploadId: photoId,
                  referenceUploadId: referenceId
                }
              }],
              error: null
            }).then(resolve, reject)
          }
          assert.equal(table, 'store_customer_documents')
          assert.deepEqual(filters.client_upload_id, [photoId, referenceId])
          return Promise.resolve({
            data: documents.map((document) => ({
              order_item_id: orderItemId,
              ...document
            })),
            error: null
          }).then(resolve, reject)
        }
      }
      return query
    }
  })
  const uploadedDocuments = [photoId, referenceId].map((client_upload_id) => ({
    client_upload_id,
    product_id: productId,
    upload_status: 'uploaded'
  }))

  await assert.rejects(
    verifyGamingThumbnailUploads(
      makeService([{ ...uploadedDocuments[0], product_id: 'gaming-live-stream-thumbnail' }, uploadedDocuments[1]]),
      orderNumber,
      'c'.repeat(64),
      pricing
    ),
    (error) => error.code === 'gaming_uploads_not_uploaded'
  )
  await assert.rejects(
    verifyGamingThumbnailUploads(
      makeService([{ ...uploadedDocuments[0], order_item_id: '123e4567-e89b-42d3-a456-426614174008' }, uploadedDocuments[1]]),
      orderNumber,
      'c'.repeat(64),
      pricing
    ),
    (error) => error.code === 'gaming_uploads_not_uploaded'
  )
  await verifyGamingThumbnailUploads(
    makeService(uploadedDocuments),
    orderNumber,
    'c'.repeat(64),
    pricing
  )
})

function paymentAttempt(state = 'creating', razorpayOrderId = null) {
  return {
    attemptId: '123e4567-e89b-12d3-a456-426614174001',
    orderId: '123e4567-e89b-12d3-a456-426614174000',
    orderNumber,
    receipt: 'TIA-receipt123',
    amountPaise: 9900,
    state,
    razorpayOrderId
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

test('rejects order creation while activation is disabled without database or provider calls', async () => {
  let calls = 0
  await assert.rejects(
    () => createOrderHandler({
      request: request(validHeaders()),
      body: customerPayload(),
      env: { ...enabledEnv, STORE_PAYMENTS_ENABLED: 'false' },
      service: { rpc: async () => { calls += 1; return { data: true } } },
      fetchImpl: async () => { calls += 1 }
    }),
    (error) => error.code === 'payments_disabled'
  )
  assert.equal(calls, 0)
})

test('creates an internal order and Razorpay order using only authoritative paise totals', async () => {
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    prepare_store_payment_attempt: () => paymentAttempt(),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })
  let providerCalls = 0
  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload(),
    env: enabledEnv,
    service,
    fetchImpl: async (url, options) => {
      providerCalls += 1
      assert.equal(url, 'https://api.razorpay.com/v1/orders')
      assert.equal(JSON.parse(options.body).amount, 9900)
      assert.equal(JSON.parse(options.body).currency, 'INR')
      return new Response(JSON.stringify({
        id: 'order_abc123',
        amount: 9900,
        currency: 'INR',
        receipt: 'TIA-receipt123',
        status: 'created'
      }), { status: 200 })
    }
  })
  assert.equal(result.razorpayOrderId, 'order_abc123')
  assert.equal(result.amountPaise, 9900)
  assert.equal(result.keyId, enabledEnv.RAZORPAY_KEY_ID)
  assert.equal(Object.keys(result).includes('keySecret'), false)
  assert.equal(providerCalls, 1)

  const createRpc = service.calls.find((call) => call.name === 'create_store_order_atomic')
  assert.equal(createRpc.args.p_total_paise, 9900)
  assert.equal(createRpc.args.p_tax_paise, 0)
  assert.equal(createRpc.args.p_items[0].unit_price_paise, 9900)
  assert.equal(createRpc.args.p_customer_email, 'ada@example.com')
  assert.equal(
    service.calls.some((call) => call.name === 'save_store_customer_service_requirements'),
    false
  )
})

test('defers payment initiation until after requirements and document upload stage', async () => {
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    save_store_customer_service_requirements: () => true
  })
  let providerCalls = 0
  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload({
      deferPayment: true,
      serviceRequirements: [{
        productId: 'career-fresher-resume',
        requirements: 'Emphasize project experience.'
      }]
    }),
    env: enabledEnv,
    service,
    fetchImpl: async () => {
      providerCalls += 1
      throw new Error('Payment provider must not be called in deferred stage.')
    }
  })
  assert.deepEqual(result, {
    orderNumber,
    paymentStatus: 'pending',
    paymentDeferred: true
  })
  assert.equal(providerCalls, 0)
  assert.equal(
    service.calls.some((call) => call.name === 'prepare_store_payment_attempt'),
    false
  )
  const requirementsRpc = service.calls.find(
    (call) => call.name === 'save_store_customer_service_requirements'
  )
  assert.equal(requirementsRpc.args.p_requirements, 'Emphasize project experience.')
  assert.deepEqual(requirementsRpc.args.p_product_ids, ['career-fresher-resume'])
})

test('deferred and payment stages reuse the same idempotent internal order', async () => {
  let createCount = 0
  const service = mockService({
    create_store_order_atomic: () => internalOrder(createCount++ === 0),
    save_store_customer_service_requirements: () => true,
    get_store_order_status: () => ({ paymentStatus: 'pending', orderNumber }),
    prepare_store_payment_attempt: () => paymentAttempt(),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })
  const body = customerPayload({
    deferPayment: true,
    serviceRequirements: [{
      productId: 'career-fresher-resume',
      requirements: 'Focus on leadership.'
    }]
  })
  const deferred = await createOrderHandler({
    request: request(validHeaders()),
    body,
    env: enabledEnv,
    service,
    fetchImpl: async () => { throw new Error('Deferred stage must not create payment.') }
  })
  const payment = await createOrderHandler({
    request: request(validHeaders()),
    body: { ...body, deferPayment: false },
    env: enabledEnv,
    service,
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      receipt: 'TIA-receipt123',
      status: 'created'
    }), { status: 200 })
  })
  const createCalls = service.calls.filter(
    (call) => call.name === 'create_store_order_atomic'
  )
  assert.equal(deferred.paymentDeferred, true)
  assert.equal(payment.razorpayOrderId, 'order_abc123')
  assert.equal(createCount, 2)
  assert.equal(createCalls[0].args.p_idempotency_hash, createCalls[1].args.p_idempotency_hash)
  assert.equal(createCalls[0].args.p_request_hash, createCalls[1].args.p_request_hash)
})

test('confirms a fully discounted coupon order only after its deferred stage without creating payment', async () => {
  const customerId = '123e4567-e89b-42d3-a456-426614174003'
  let createCount = 0
  const service = mockService({
    create_store_coupon_order_atomic: () => ({
      ...internalOrder(createCount++ === 0),
      totalPaise: 0,
      couponCode: 'Dt2418'
    }),
    get_store_order_status: () => ({ paymentStatus: 'pending', orderNumber }),
    finalize_store_coupon_order: () => ({
      valid: true,
      couponApplied: true,
      orderConfirmed: true,
      paymentStatus: 'free',
      orderStatus: 'confirmed',
      totalPaise: 0,
      orderNumber
    }),
    link_store_order_to_verified_customer_service: () => true
  })
  const body = customerPayload({
    couponCode: 'Dt2418',
    deferPayment: true
  })
  const authenticatedUser = {
    id: customerId,
    email_confirmed_at: '2026-12-12T00:00:00.000Z'
  }
  const deferred = await createOrderHandler({
    request: request(validHeaders()),
    body,
    env: { ...enabledEnv, STORE_COUPON_IDENTITY_SECRET: 'synthetic-local-test-secret-with-at-least-32-chars' },
    service,
    authenticatedUser,
    fetchImpl: async () => { throw new Error('Zero-value orders must not contact a payment provider.') }
  })
  const confirmed = await createOrderHandler({
    request: request(validHeaders()),
    body: { ...body, deferPayment: false },
    env: { ...enabledEnv, STORE_COUPON_IDENTITY_SECRET: 'synthetic-local-test-secret-with-at-least-32-chars' },
    service,
    authenticatedUser,
    fetchImpl: async () => { throw new Error('Zero-value orders must not contact a payment provider.') }
  })

  assert.equal(deferred.paymentDeferred, true)
  assert.equal(confirmed.paymentStatus, 'free')
  assert.equal(confirmed.orderConfirmed, true)
  assert.equal(createCount, 2)
  const creates = service.calls.filter((call) => call.name === 'create_store_coupon_order_atomic')
  assert.equal(creates[0].args.p_coupon_code, 'Dt2418')
  assert.equal(creates[0].args.p_subtotal_paise, 9900)
  assert.equal(creates[0].args.p_customer_user_id, customerId)
  assert.equal(creates[0].args.p_idempotency_hash, creates[1].args.p_idempotency_hash)
  assert.equal(creates[0].args.p_request_hash, creates[1].args.p_request_hash)
  assert.equal(
    service.calls.some((call) => call.name === 'prepare_store_payment_attempt'),
    false
  )
  const ownershipLinks = service.calls.filter(
    (call) => call.name === 'link_store_order_to_verified_customer_service'
  )
  assert.equal(ownershipLinks.length, 1)
  assert.equal(ownershipLinks[0].args.p_customer_id, customerId)
  const finalization = service.calls.find(
    (call) => call.name === 'finalize_store_coupon_order'
  )
  assert.equal(finalization.args.p_customer_user_id, customerId)
})

test('links a registered customer order before Razorpay', async () => {
  const customerId = '123e4567-e89b-42d3-a456-426614174004'
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    link_store_order_to_verified_customer_service: () => true,
    prepare_store_payment_attempt: () => paymentAttempt(),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })

  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload(),
    env: enabledEnv,
    service,
    authenticatedUser: {
      id: customerId,
      email_confirmed_at: '2026-12-12T00:00:00.000Z'
    },
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      receipt: 'TIA-receipt123',
      status: 'created'
    }), { status: 200 })
  })

  assert.equal(result.razorpayOrderId, 'order_abc123')
  const ownershipLink = service.calls.find(
    (call) => call.name === 'link_store_order_to_verified_customer_service'
  )
  assert.equal(ownershipLink.args.p_customer_id, customerId)
})

test('keeps an unregistered Google identity checkout as a secure guest order', async () => {
  const customerId = '123e4567-e89b-42d3-a456-426614174007'
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    link_store_order_to_verified_customer_service: () => false,
    prepare_store_payment_attempt: () => paymentAttempt(),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })

  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload(),
    env: enabledEnv,
    service,
    authenticatedUser: {
      id: customerId,
      email_confirmed_at: '2026-12-12T00:00:00.000Z'
    },
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      receipt: 'TIA-receipt123',
      status: 'created'
    }), { status: 200 })
  })

  assert.equal(result.razorpayOrderId, 'order_abc123')
  assert.equal(
    service.calls.some((call) => call.name === 'link_store_order_to_verified_customer_service'),
    true
  )
})

test('leaves unverified identities on the secure guest checkout path', async () => {
  const customerId = '123e4567-e89b-42d3-a456-426614174008'
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    prepare_store_payment_attempt: () => paymentAttempt(),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })

  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload(),
    env: enabledEnv,
    service,
    authenticatedUser: { id: customerId, email_confirmed_at: null },
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      receipt: 'TIA-receipt123',
      status: 'created'
    }), { status: 200 })
  })

  assert.equal(result.razorpayOrderId, 'order_abc123')
  assert.equal(
    service.calls.some((call) => call.name === 'link_store_order_to_verified_customer_service'),
    false
  )
})

test('fails checkout instead of silently skipping a missing ownership linker', async () => {
  const customerId = '123e4567-e89b-42d3-a456-426614174005'
  const service = mockService({
    create_store_order_atomic: () => internalOrder()
  })
  const rpc = service.rpc.bind(service)
  service.rpc = async (name, args) => {
    if (name === 'link_store_order_to_verified_customer_service') {
      service.calls.push({ name, args })
      return { data: null, error: { code: 'PGRST202' } }
    }
    return rpc(name, args)
  }

  await assert.rejects(
    createOrderHandler({
      request: request(validHeaders()),
      body: customerPayload({ deferPayment: true }),
      env: enabledEnv,
      service,
      authenticatedUser: {
        id: customerId,
        email_confirmed_at: '2026-12-12T00:00:00.000Z'
      },
      fetchImpl: async () => { throw new Error('Deferred stage must not create payment.') }
    }),
    (error) => error.status === 503
  )
})

test('retries ownership against the same idempotent order after a linker failure', async () => {
  const customerId = '123e4567-e89b-42d3-a456-426614174009'
  let createCount = 0
  let linkCount = 0
  const service = mockService({
    create_store_order_atomic: () => internalOrder(createCount++ === 0),
    get_store_order_status: () => ({ paymentStatus: 'pending', orderNumber })
  })
  const rpc = service.rpc.bind(service)
  service.rpc = async (name, args) => {
    if (name === 'link_store_order_to_verified_customer_service') {
      service.calls.push({ name, args })
      linkCount += 1
      return linkCount === 1
        ? { data: null, error: { code: '08006' } }
        : { data: true, error: null }
    }
    return rpc(name, args)
  }
  const options = {
    request: request(validHeaders()),
    body: customerPayload({ deferPayment: true }),
    env: enabledEnv,
    service,
    authenticatedUser: {
      id: customerId,
      email_confirmed_at: '2026-12-12T00:00:00.000Z'
    },
    fetchImpl: async () => { throw new Error('Deferred stage must not create payment.') }
  }

  await assert.rejects(
    createOrderHandler(options),
    (error) => error.status === 503
  )
  const retry = await createOrderHandler(options)

  assert.equal(retry.paymentDeferred, true)
  assert.equal(createCount, 2)
  assert.equal(linkCount, 2)
  const creates = service.calls.filter((call) => call.name === 'create_store_order_atomic')
  assert.equal(creates[0].args.p_idempotency_hash, creates[1].args.p_idempotency_hash)
  assert.equal(creates[0].args.p_request_hash, creates[1].args.p_request_hash)
})

test('creates a Razorpay order for the backend-confirmed partial coupon total', async () => {
  const service = mockService({
    create_store_coupon_order_atomic: () => ({
      ...internalOrder(),
      totalPaise: 5000,
      couponCode: 'PARTIAL'
    }),
    finalize_store_coupon_order: () => ({
      valid: true,
      couponApplied: true,
      orderConfirmed: false,
      paymentStatus: 'pending',
      totalPaise: 5000,
      orderNumber
    }),
    prepare_store_payment_attempt: () => ({
      ...paymentAttempt(),
      amountPaise: 5000
    }),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })

  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload({ couponCode: 'PARTIAL' }),
    env: { ...enabledEnv, STORE_COUPON_IDENTITY_SECRET: 'synthetic-local-test-secret-with-at-least-32-chars' },
    service,
    fetchImpl: async (_url, options) => {
      assert.equal(JSON.parse(options.body).amount, 5000)
      return new Response(JSON.stringify({
        id: 'order_abc123',
        amount: 5000,
        currency: 'INR',
        receipt: 'TIA-receipt123',
        status: 'created'
      }), { status: 200 })
    }
  })

  assert.equal(result.amountPaise, 5000)
  assert.equal(result.razorpayOrderId, 'order_abc123')
  const finalization = service.calls.find((call) => call.name === 'finalize_store_coupon_order')
  assert.equal(finalization.args.p_customer_user_id, null)
  assert.equal(
    service.calls.some((call) => call.name === 'create_store_order_atomic'),
    false
  )
})

test('binds coupon reservations and order ownership to a verified customer account', async () => {
  const customerId = '123e4567-e89b-42d3-a456-426614174002'
  const service = mockService({
    create_store_coupon_order_atomic: () => ({
      ...internalOrder(),
      totalPaise: 5000,
      couponCode: 'PARTIAL'
    }),
    finalize_store_coupon_order: () => ({
      valid: true,
      couponApplied: true,
      orderConfirmed: false,
      paymentStatus: 'pending',
      totalPaise: 5000,
      orderNumber
    }),
    link_store_order_to_verified_customer_service: () => true,
    prepare_store_payment_attempt: () => ({
      ...paymentAttempt(),
      amountPaise: 5000
    }),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })

  await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload({ couponCode: 'PARTIAL' }),
    env: {
      ...enabledEnv,
      STORE_COUPON_IDENTITY_SECRET: 'synthetic-local-test-secret-with-at-least-32-chars'
    },
    service,
    authenticatedUser: {
      id: customerId,
      email_confirmed_at: '2026-12-12T00:00:00.000Z'
    },
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'order_abc123',
      amount: 5000,
      currency: 'INR',
      receipt: 'TIA-receipt123',
      status: 'created'
    }), { status: 200 })
  })

  const orderCreate = service.calls.find(
    (call) => call.name === 'create_store_coupon_order_atomic'
  )
  const finalization = service.calls.find(
    (call) => call.name === 'finalize_store_coupon_order'
  )
  assert.equal(orderCreate.args.p_customer_user_id, customerId)
  assert.equal(finalization.args.p_customer_user_id, customerId)
  assert.equal(
    service.calls.some((call) => call.name === 'link_store_order_to_verified_customer_service'),
    true
  )
})

test('guest checkout saves optional notes against the selected service without an account link', async () => {
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    save_store_customer_service_requirements: () => true,
    prepare_store_payment_attempt: () => paymentAttempt(),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })
  await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload({ additionalRequirements: 'Include my internship project.' }),
    env: enabledEnv,
    service,
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      receipt: 'TIA-receipt123',
      status: 'created'
    }), { status: 200 })
  })
  assert.equal(
    service.calls.some((call) => call.name === 'save_store_customer_service_requirements'),
    true
  )
  assert.equal(
    service.calls.some((call) => call.name === 'link_store_order_to_verified_customer_service'),
    false
  )
})

test('persists additional requirements against each applicable ordered service', async () => {
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    save_store_customer_service_requirements: () => true,
    link_store_order_to_verified_customer_service: () => true,
    prepare_store_payment_attempt: () => paymentAttempt(),
    attach_store_razorpay_order: () => ({ razorpayOrderId: 'order_abc123' })
  })
  await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload({ additionalRequirements: 'Please emphasize project experience.' }),
    env: enabledEnv,
    service,
    authenticatedUser: {
      id: '123e4567-e89b-42d3-a456-426614174002',
      email_confirmed_at: '2026-12-12T00:00:00.000Z'
    },
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      receipt: 'TIA-receipt123',
      status: 'created'
    }), { status: 200 })
  })
  const requirementsRpc = service.calls.find(
    (call) => call.name === 'save_store_customer_service_requirements'
  )
  assert.equal(requirementsRpc.args.p_order_number, orderNumber)
  assert.equal(requirementsRpc.args.p_requirements, 'Please emphasize project experience.')
  assert.deepEqual(requirementsRpc.args.p_product_ids, ['career-fresher-resume'])
  assert.equal(
    service.calls.some((call) => call.name === 'link_store_order_to_verified_customer_service'),
    true
  )
})

test('rejects manipulated price fields before any order record is written', async () => {
  const service = mockService()
  await assert.rejects(
    () => createOrderHandler({
      request: request(validHeaders()),
      body: customerPayload({
        items: [{ ...productItem, pricePaise: 1 }]
      }),
      env: enabledEnv,
      service,
      fetchImpl: async () => { throw new Error('must not fetch') }
    }),
    (error) => error.code === 'invalid_item'
  )
  assert.equal(service.calls.some((call) => call.name === 'create_store_order_atomic'), false)
})

test('reuses an idempotent provider order after refresh without creating a second provider order', async () => {
  let createCalls = 0
  const service = mockService({
    create_store_order_atomic: () => internalOrder(false),
    get_store_order_status: () => ({ paymentStatus: 'pending', orderNumber }),
    prepare_store_payment_attempt: () => paymentAttempt('provider_order_created', 'order_abc123')
  })
  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload(),
    env: enabledEnv,
    service,
    fetchImpl: async (url) => {
      createCalls += 1
      assert.equal(url, 'https://api.razorpay.com/v1/orders/order_abc123')
      return new Response(JSON.stringify({
        id: 'order_abc123',
        amount: 9900,
        currency: 'INR',
        receipt: 'TIA-receipt123',
        status: 'created'
      }), { status: 200 })
    }
  })
  assert.equal(result.razorpayOrderId, 'order_abc123')
  assert.equal(createCalls, 1)
  assert.equal(service.calls.filter((call) => call.name === 'create_store_order_atomic').length, 1)
})

test('reconciles an ambiguous provider timeout by receipt and never blindly retries order creation', async () => {
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    prepare_store_payment_attempt: () => paymentAttempt(),
    set_store_payment_attempt_state: () => true
  })
  let createCalls = 0
  let listCalls = 0
  const result = await createOrderHandler({
    request: request(validHeaders()),
    body: customerPayload(),
    env: enabledEnv,
    service,
    fetchImpl: async (url) => {
      if (url === 'https://api.razorpay.com/v1/orders') {
        createCalls += 1
        throw new TypeError('network interruption')
      }
      listCalls += 1
      return new Response(JSON.stringify({ items: [] }), { status: 200 })
    }
  })
  assert.equal(result.paymentStatus, 'verification_pending')
  assert.equal(createCalls, 1)
  assert.equal(listCalls, 1)
})

test('does not create another provider order while an attempt is already in progress', async () => {
  const service = mockService({
    create_store_order_atomic: () => internalOrder(),
    prepare_store_payment_attempt: () => paymentAttempt('in_progress')
  })
  let providerCalls = 0

  await assert.rejects(
    () => createOrderHandler({
      request: request(validHeaders()),
      body: customerPayload(),
      env: enabledEnv,
      service,
      fetchImpl: async () => {
        providerCalls += 1
        throw new Error('an active attempt must not create another provider order')
      }
    }),
    (error) => error.code === 'payment_attempt_unavailable' && error.status === 503
  )
  assert.equal(providerCalls, 0)
})

test('verifies payment against the server order mapping and confirms only provider-captured payments', async () => {
  const service = mockService({
    get_store_payment_context: () => ({
      orderId: '123e4567-e89b-12d3-a456-426614174000',
      orderNumber,
      totalPaise: 9900,
      paymentStatus: 'pending',
      razorpayOrderId: 'order_abc123'
    }),
    confirm_store_payment_atomic: () => ({
      paymentStatus: 'paid',
      orderStatus: 'confirmed',
      duplicateCapture: false
    })
  })
  const signature = await hmac(
    enabledEnv.RAZORPAY_KEY_SECRET,
    'order_abc123|pay_abc123'
  )
  const result = await verifyPaymentHandler({
    request: request({ 'x-store-order-token': accessToken }),
    body: {
      orderNumber,
      razorpay_order_id: 'order_abc123',
      razorpay_payment_id: 'pay_abc123',
      razorpay_signature: signature
    },
    env: enabledEnv,
    service,
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'pay_abc123',
      order_id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      status: 'captured',
      method: 'upi'
    }), { status: 200 })
  })
  assert.equal(result.paymentStatus, 'paid')
  assert.equal(service.calls.some((call) => call.name === 'confirm_store_payment_atomic'), true)
})

test('authorized payments remain pending and incorrect amount or invalid signature never confirms', async () => {
  const calls = []
  const service = mockService({
    get_store_payment_context: () => ({
      orderId: '123e4567-e89b-12d3-a456-426614174000',
      orderNumber,
      totalPaise: 9900,
      razorpayOrderId: 'order_abc123'
    }),
    record_store_payment_authorized: () => ({ paymentStatus: 'authorized' })
  })
  const signature = await hmac(
    enabledEnv.RAZORPAY_KEY_SECRET,
    'order_abc123|pay_auth123'
  )
  const result = await verifyPaymentHandler({
    request: request({ 'x-store-order-token': accessToken }),
    body: {
      orderNumber,
      razorpay_order_id: 'order_abc123',
      razorpay_payment_id: 'pay_auth123',
      razorpay_signature: signature
    },
    env: enabledEnv,
    service,
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'pay_auth123',
      order_id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      status: 'authorized'
    }), { status: 200 })
  })
  assert.equal(result.paymentStatus, 'authorized')

  const wrongAmountSignature = await hmac(
    enabledEnv.RAZORPAY_KEY_SECRET,
    'order_abc123|pay_wrong123'
  )
  await assert.rejects(
    () => verifyPaymentHandler({
      request: request({ 'x-store-order-token': accessToken }),
      body: {
        orderNumber,
        razorpay_order_id: 'order_abc123',
        razorpay_payment_id: 'pay_bad123',
        razorpay_signature: '0'.repeat(64)
      },
      env: enabledEnv,
      service: mockService({
        get_store_payment_context: () => ({
          orderNumber,
          totalPaise: 9900,
          razorpayOrderId: 'order_abc123'
        })
      }),
      fetchImpl: async () => { calls.push('provider'); throw new Error('must not fetch') }
    }),
    (error) => error.code === 'invalid_signature'
  )
  assert.equal(calls.length, 0)

  await assert.rejects(
    () => verifyPaymentHandler({
      request: request({ 'x-store-order-token': accessToken }),
      body: {
        orderNumber,
        razorpay_order_id: 'order_abc123',
        razorpay_payment_id: 'pay_wrong123',
        razorpay_signature: wrongAmountSignature
      },
      env: enabledEnv,
      service: mockService({
        get_store_payment_context: () => ({
          orderNumber,
          totalPaise: 9900,
          razorpayOrderId: 'order_abc123'
        })
      }),
      fetchImpl: async () => new Response(JSON.stringify({
        id: 'pay_wrong123',
        order_id: 'order_abc123',
        amount: 9899,
        currency: 'INR',
        status: 'captured'
      }), { status: 200 })
    }),
    (error) => error.code === 'provider_payment_mismatch'
  )
})

test('a failed webhook cannot downgrade a provider-captured payment', async () => {
  const rawBody = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.failed',
    contains: ['payment'],
    payload: {
      payment: {
        entity: { id: 'pay_abc123', order_id: 'order_abc123' }
      }
    },
    created_at: 1700000000
  })
  const service = mockService({
    claim_store_webhook_event: () => ({
      status: 'claimed',
      processingToken: '123e4567-e89b-12d3-a456-426614174002'
    }),
    get_store_payment_context_by_provider_order: () => ({
      orderId: '123e4567-e89b-12d3-a456-426614174000',
      orderNumber,
      totalPaise: 9900,
      razorpayOrderId: 'order_abc123'
    }),
    confirm_store_payment_atomic: () => ({ paymentStatus: 'paid' }),
    finish_store_webhook_event: () => true
  })
  const signature = await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, rawBody)
  const result = await paymentWebhookHandler({
    request: request({
      'x-razorpay-signature': signature,
      'x-razorpay-event-id': 'evt_captured'
    }),
    rawBody,
    env: enabledEnv,
    service,
    fetchImpl: async () => new Response(JSON.stringify({
      id: 'pay_abc123',
      order_id: 'order_abc123',
      amount: 9900,
      currency: 'INR',
      status: 'captured'
    }), { status: 200 })
  })
  assert.equal(result.status, 'captured')
  assert.equal(service.calls.some((call) => call.name === 'confirm_store_payment_atomic'), true)
  assert.equal(service.calls.some((call) => call.name === 'record_store_payment_failed'), false)
  const claim = service.calls.find((call) => call.name === 'claim_store_webhook_event')
  assert.equal(claim.args.p_provider_event_id, 'evt_captured')
  assert.equal(claim.args.p_event_type, 'payment.failed')
})

test('webhook duplicates are acknowledged without repeating provider work', async () => {
  const rawBody = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.captured',
    contains: ['payment'],
    payload: {
      payment: {
        entity: { id: 'pay_abc123', order_id: 'order_abc123' }
      }
    },
    created_at: 1700000000
  })
  const service = mockService({
    claim_store_webhook_event: () => ({ status: 'processed' })
  })
  const signature = await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, rawBody)
  const result = await paymentWebhookHandler({
    request: request({
      'x-razorpay-signature': signature,
      'x-razorpay-event-id': 'evt_duplicate'
    }),
    rawBody,
    env: enabledEnv,
    service,
    fetchImpl: async () => { throw new Error('duplicate events must not call Razorpay') }
  })
  assert.equal(result.duplicate, true)
  assert.equal(service.calls.length, 1)
})

test('actively processing webhook events are acknowledged as duplicates', async () => {
  const rawBody = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.captured',
    contains: ['payment'],
    payload: {
      payment: {
        entity: { id: 'pay_abc123', order_id: 'order_abc123' }
      }
    },
    created_at: 1700000000
  })
  const service = mockService({
    claim_store_webhook_event: () => ({ status: 'processing' })
  })
  const signature = await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, rawBody)

  const result = await paymentWebhookHandler({
    request: request({
      'x-razorpay-signature': signature,
      'x-razorpay-event-id': 'evt_active'
    }),
    rawBody,
    env: enabledEnv,
    service,
    fetchImpl: async () => { throw new Error('an active claim must not call Razorpay') }
  })
  assert.equal(result.received, true)
  assert.equal(result.duplicate, true)
  assert.equal(service.calls.some((call) => call.name === 'finish_store_webhook_event'), false)
})

test('claimed webhook events can be durably deferred for asynchronous reconciliation', async () => {
  const rawBody = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.captured',
    contains: ['payment'],
    payload: {
      payment: {
        entity: { id: 'pay_abc123', order_id: 'order_abc123' }
      }
    },
    created_at: 1700000000
  })
  const service = mockService({
    claim_store_webhook_event: () => ({
      status: 'claimed',
      processingToken: '123e4567-e89b-12d3-a456-426614174004'
    })
  })
  const signature = await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, rawBody)
  const result = await paymentWebhookHandler({
    request: request({
      'x-razorpay-signature': signature,
      'x-razorpay-event-id': 'evt_deferred'
    }),
    rawBody,
    env: enabledEnv,
    service,
    deferProcessing: true,
    fetchImpl: async () => { throw new Error('deferred events must not process before acknowledgement') }
  })
  assert.equal(result.received, true)
  assert.equal(result.deferred, true)
  assert.equal(result.eventId, 'evt_deferred')
  assert.equal(result.processingToken, '123e4567-e89b-12d3-a456-426614174004')
})

test('failed payment RPC results leave webhook events retryable', async () => {
  const rawBody = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.failed',
    contains: ['payment'],
    payload: {
      payment: {
        entity: { id: 'pay_abc123', order_id: 'order_abc123' }
      }
    },
    created_at: 1700000000
  })
  const service = mockService({
    claim_store_webhook_event: () => ({
      status: 'claimed',
      processingToken: '123e4567-e89b-12d3-a456-426614174003'
    }),
    get_store_payment_context_by_provider_order: () => ({
      orderId: '123e4567-e89b-12d3-a456-426614174000',
      orderNumber,
      totalPaise: 9900,
      razorpayOrderId: 'order_abc123'
    }),
    record_store_payment_failed: () => false,
    finish_store_webhook_event: () => true
  })
  const signature = await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, rawBody)

  await assert.rejects(
    () => paymentWebhookHandler({
      request: request({
        'x-razorpay-signature': signature,
        'x-razorpay-event-id': 'evt_unrecorded_failure'
      }),
      rawBody,
      env: enabledEnv,
      service,
      fetchImpl: async () => new Response(JSON.stringify({
        id: 'pay_abc123',
        order_id: 'order_abc123',
        amount: 9900,
        currency: 'INR',
        status: 'failed'
      }), { status: 200 })
    }),
    (error) => error.code === 'payment_state_unavailable' && error.status === 503
  )
  assert.equal(
    service.calls.find((call) => call.name === 'finish_store_webhook_event')
      .args.p_processing_status,
    'failed'
  )
})

test('refund failure webhooks are recorded without applying a refund amount', async () => {
  const rawBody = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'refund.failed',
    contains: ['refund'],
    payload: {
      refund: {
        entity: { id: 'rfnd_abc123', payment_id: 'pay_abc123' }
      }
    },
    created_at: 1700000000
  })
  const service = mockService({
    claim_store_webhook_event: () => ({
      status: 'claimed',
      processingToken: '123e4567-e89b-12d3-a456-426614174004'
    }),
    get_store_payment_context_by_payment_id: () => ({
      orderId: '123e4567-e89b-12d3-a456-426614174000',
      orderNumber,
      totalPaise: 9900,
      razorpayOrderId: 'order_abc123'
    }),
    record_store_refund_failed: () => ({
      duplicate: false,
      paymentStatus: 'paid'
    }),
    finish_store_webhook_event: () => true
  })
  const signature = await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, rawBody)
  const result = await paymentWebhookHandler({
    request: request({
      'x-razorpay-signature': signature,
      'x-razorpay-event-id': 'evt_refund_failed'
    }),
    rawBody,
    env: enabledEnv,
    service,
    fetchImpl: async (url) => {
      assert.equal(url, 'https://api.razorpay.com/v1/refunds/rfnd_abc123')
      return new Response(JSON.stringify({
        id: 'rfnd_abc123',
        payment_id: 'pay_abc123',
        amount: 500,
        currency: 'INR',
        status: 'failed'
      }), { status: 200 })
    }
  })

  assert.equal(result.status, 'failed')
  assert.equal(service.calls.some((call) => call.name === 'record_store_refund_failed'), true)
  assert.equal(service.calls.some((call) => call.name === 'apply_store_refund_atomic'), false)
  assert.equal(
    service.calls.find((call) => call.name === 'finish_store_webhook_event')
      .args.p_processing_status,
    'processed'
  )
})

test('rejects missing event IDs, invalid signatures, and malformed or unsupported payloads before claiming', async () => {
  const service = mockService()
  const validPayload = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.captured',
    contains: ['payment'],
    payload: {
      payment: {
        entity: { id: 'pay_abc123', order_id: 'order_abc123' }
      }
    },
    created_at: 1700000000
  })

  const assertRejectedBeforeClaim = async ({ rawBody, signature, eventId, code }) => {
    await assert.rejects(
      () => paymentWebhookHandler({
        request: request({
          'x-razorpay-signature': signature,
          ...(eventId ? { 'x-razorpay-event-id': eventId } : {})
        }),
        rawBody,
        env: enabledEnv,
        service
      }),
      (error) => error.code === code && error.status === 400
    )
    assert.equal(service.calls.length, 0)
  }

  const validSignature = await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, validPayload)
  await assertRejectedBeforeClaim({
    rawBody: validPayload,
    signature: validSignature,
    code: 'invalid_webhook_event_id'
  })
  await assertRejectedBeforeClaim({
    rawBody: validPayload,
    signature: '0'.repeat(64),
    eventId: 'evt_bad_signature',
    code: 'invalid_webhook_signature'
  })

  const malformedBody = '{'
  await assertRejectedBeforeClaim({
    rawBody: malformedBody,
    signature: await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, malformedBody),
    eventId: 'evt_bad_json',
    code: 'invalid_webhook_payload'
  })

  const unsupportedPayload = JSON.stringify({
    entity: 'event',
    account_id: 'acc_test',
    event: 'payment.pending',
    contains: ['payment'],
    payload: {},
    created_at: 1700000000
  })
  await assertRejectedBeforeClaim({
    rawBody: unsupportedPayload,
    signature: await hmac(enabledEnv.RAZORPAY_WEBHOOK_SECRET, unsupportedPayload),
    eventId: 'evt_unsupported',
    code: 'invalid_webhook_payload'
  })
})

test('secure order status returns the verified payment reference without customer PII', async () => {
  const service = mockService({
    get_store_order_status: () => ({
      orderNumber,
      paymentStatus: 'paid',
      totalPaise: 9900,
      paymentReference: 'pay_verified123',
      paymentReconciliationRequired: false,
      statusEvents: [
        { status: 'confirmed', createdAt: '2026-01-02T03:04:05.000Z' }
      ],
      items: []
    })
  })
  const result = await orderStatusHandler({
    request: request({ 'x-store-order-token': accessToken }),
    body: { orderNumber },
    env: enabledEnv,
    service
  })
  assert.equal(result.orderNumber, orderNumber)
  assert.equal(result.paymentReference, 'pay_verified123')
  assert.equal(result.paymentReconciliationRequired, false)
  assert.deepEqual(result.statusEvents, [
    { status: 'confirmed', createdAt: '2026-01-02T03:04:05.000Z' }
  ])
  assert.equal(Object.hasOwn(result, 'customerEmail'), false)
})
