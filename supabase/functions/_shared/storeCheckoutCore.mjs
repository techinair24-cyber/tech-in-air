import { priceStoreCheckoutItems } from '../../../src/lib/storeCheckoutPricing.mjs'

export class StoreCheckoutError extends Error {
  constructor(code, message, status = 400, diagnostics = {}) {
    super(message)
    this.name = 'StoreCheckoutError'
    this.code = code
    this.status = status
    this.diagnostics = diagnostics
  }
}

export function resolveStoreCheckoutAuthenticatedUser(authResult) {
  if (authResult?.error) {
    const status = authResult.error.status === 401 || authResult.error.status === 403
      ? 401
      : 503
    throw new StoreCheckoutError(
      'customer_auth_unavailable',
      'We could not verify your sign-in. Please try again.',
      status
    )
  }

  const user = authResult?.data?.user
  if (!user?.id) {
    throw new StoreCheckoutError(
      'invalid_customer_auth',
      'Your sign-in session could not be verified. Please sign in again.',
      401
    )
  }

  return {
    id: user.id,
    email_confirmed_at: user.email_confirmed_at
  }
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const phonePattern = /^\+[1-9]\d{7,14}$/
const customerRequirementsProductIds = new Set([
  'career-fresher-resume',
  'career-linkedin-profile-services',
  'career-resume-review-update-services'
])

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function onlyKeys(record, keys, message) {
  if (Object.keys(record).some((key) => !keys.includes(key))) {
    throw new StoreCheckoutError('invalid_request', message)
  }
}

function normalizePhone(value, fieldName) {
  if (typeof value !== 'string') {
    throw new StoreCheckoutError('invalid_customer', `Enter a valid ${fieldName} with country code.`)
  }
  const phone = value.trim().replace(/[\s().-]/g, '')
  if (!phonePattern.test(phone)) {
    throw new StoreCheckoutError('invalid_customer', `Enter a valid ${fieldName} with country code.`)
  }
  return phone
}

export function validateStoreCustomer(body, policyVersions = {}) {
  if (!isRecord(body)) {
    throw new StoreCheckoutError('invalid_request', 'Checkout details are invalid.')
  }
  onlyKeys(
    body,
    [
      'customer',
      'deliveryMethod',
      'additionalRequirements',
      'serviceRequirements',
      'deferPayment',
      'couponCode',
      'consent',
      'items'
    ],
    'Checkout details are invalid.'
  )

  const customer = body.customer
  if (!isRecord(customer)) {
    throw new StoreCheckoutError('invalid_customer', 'Enter your customer details.')
  }
  onlyKeys(
    customer,
    ['fullName', 'email', 'phone', 'whatsapp', 'useSamePhoneForWhatsApp'],
    'Customer details are invalid.'
  )

  const fullName = typeof customer.fullName === 'string' ? customer.fullName.trim() : ''
  const email = typeof customer.email === 'string' ? customer.email.trim().toLowerCase() : ''
  if (fullName.length < 2 || fullName.length > 120) {
    throw new StoreCheckoutError('invalid_customer', 'Enter a name between 2 and 120 characters.')
  }
  if (email.length > 254 || !emailPattern.test(email)) {
    throw new StoreCheckoutError('invalid_customer', 'Enter a valid email address.')
  }

  const phone = normalizePhone(customer.phone, 'phone number')
  if (
    customer.useSamePhoneForWhatsApp !== undefined &&
    typeof customer.useSamePhoneForWhatsApp !== 'boolean'
  ) {
    throw new StoreCheckoutError('invalid_customer', 'WhatsApp preference is invalid.')
  }
  const useSamePhoneForWhatsApp = customer.useSamePhoneForWhatsApp === true
  const whatsapp = useSamePhoneForWhatsApp
    ? phone
    : customer.whatsapp === undefined || customer.whatsapp === ''
      ? null
      : normalizePhone(customer.whatsapp, 'WhatsApp number')

  const deliveryMethod = body.deliveryMethod
  if (!['whatsapp', 'email', 'both'].includes(deliveryMethod)) {
    throw new StoreCheckoutError('invalid_delivery', 'Select a valid digital delivery method.')
  }
  if (['whatsapp', 'both'].includes(deliveryMethod) && !whatsapp) {
    throw new StoreCheckoutError('invalid_delivery', 'A valid WhatsApp number is required for this delivery method.')
  }

  const additionalRequirements = body.additionalRequirements === undefined
    ? ''
    : body.additionalRequirements
  if (typeof additionalRequirements !== 'string' || additionalRequirements.length > 5000) {
    throw new StoreCheckoutError('invalid_requirements', 'Requirements must be 5000 characters or fewer.')
  }
  if (
    body.deferPayment !== undefined &&
    typeof body.deferPayment !== 'boolean'
  ) {
    throw new StoreCheckoutError('invalid_request', 'Checkout details are invalid.')
  }
  const rawCouponCode = body.couponCode === undefined ? '' : body.couponCode
  if (
    typeof rawCouponCode !== 'string' ||
    rawCouponCode.trim().length > 32 ||
    (rawCouponCode.trim() !== '' &&
      !/^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(rawCouponCode.trim()))
  ) {
    throw new StoreCheckoutError('invalid_coupon', 'Enter a valid coupon code.')
  }
  const rawServiceRequirements = body.serviceRequirements === undefined
    ? []
    : body.serviceRequirements
  if (!Array.isArray(rawServiceRequirements) || rawServiceRequirements.length > 3) {
    throw new StoreCheckoutError('invalid_requirements', 'Service requirements are invalid.')
  }
  const seenRequirementProducts = new Set()
  const serviceRequirements = rawServiceRequirements.map((entry) => {
    if (!isRecord(entry)) {
      throw new StoreCheckoutError('invalid_requirements', 'Service requirements are invalid.')
    }
    onlyKeys(entry, ['productId', 'requirements'], 'Service requirements are invalid.')
    if (
      typeof entry.productId !== 'string' ||
      !customerRequirementsProductIds.has(entry.productId) ||
      seenRequirementProducts.has(entry.productId) ||
      typeof entry.requirements !== 'string' ||
      entry.requirements.length > 5000
    ) {
      throw new StoreCheckoutError('invalid_requirements', 'Service requirements are invalid.')
    }
    seenRequirementProducts.add(entry.productId)
    return {
      productId: entry.productId,
      requirements: entry.requirements.trim()
    }
  })

  const consent = body.consent
  if (!isRecord(consent)) {
    throw new StoreCheckoutError('missing_consent', 'Review and accept the applicable policies.')
  }
  onlyKeys(
    consent,
    ['termsAccepted', 'privacyAccepted', 'cancellationRefundAccepted'],
    'Policy consent is invalid.'
  )
  if (
    consent.termsAccepted !== true ||
    consent.privacyAccepted !== true ||
    consent.cancellationRefundAccepted !== true ||
    !policyVersions.terms ||
    !policyVersions.privacy ||
    !policyVersions.cancellationRefund
  ) {
    throw new StoreCheckoutError('missing_consent', 'Required Store policies are not available for acceptance.')
  }

  return {
    customer: {
      name: fullName,
      email,
      phone,
      whatsapp
    },
    deliveryMethod,
    additionalRequirements: additionalRequirements.trim(),
    serviceRequirements,
    deferPayment: body.deferPayment === true,
    couponCode: rawCouponCode.trim() || null,
    consentSnapshot: {
      termsAccepted: true,
      privacyAccepted: true,
      cancellationRefundAccepted: true,
      termsVersion: policyVersions.terms,
      privacyVersion: policyVersions.privacy,
      cancellationRefundVersion: policyVersions.cancellationRefund,
      acceptedAt: new Date().toISOString()
    },
    items: body.items
  }
}

export function validateStoreOrderPayload(body, { products, policyVersions } = {}) {
  const normalized = validateStoreCustomer(body, policyVersions)
  let pricing
  try {
    pricing = priceStoreCheckoutItems(normalized.items, { products })
  } catch (error) {
    if (error?.code && typeof error.message === 'string') {
      throw new StoreCheckoutError(error.code, error.message, 400)
    }
    throw error
  }
  const orderedProductIds = new Set(pricing.items.map((item) => item.productId))
  if (normalized.serviceRequirements.some((entry) => !orderedProductIds.has(entry.productId))) {
    throw new StoreCheckoutError('invalid_requirements', 'Requirements must match a selected service.')
  }
  return { ...normalized, pricing }
}

export function getStorePaymentReadiness(env) {
  const enabled = env.STORE_PAYMENTS_ENABLED === 'true'
  const required = [
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    env.RAZORPAY_KEY_ID,
    env.RAZORPAY_KEY_SECRET,
    env.RAZORPAY_WEBHOOK_SECRET,
    env.STORE_TERMS_POLICY_VERSION,
    env.STORE_PRIVACY_POLICY_VERSION,
    env.STORE_CANCEL_REFUND_POLICY_VERSION,
    env.STORE_CHECKOUT_SCHEMA_READY
  ]
  const ready = required.every((value) => typeof value === 'string' && value.trim().length > 0) &&
    env.STORE_CHECKOUT_SCHEMA_READY === 'true'
  return {
    enabled: enabled && ready,
    configured: ready,
    publicKey: enabled && ready ? env.RAZORPAY_KEY_ID : null
  }
}

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(value)
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

function constantTimeEqual(first, second) {
  if (
    typeof first !== 'string' ||
    typeof second !== 'string' ||
    first.length !== second.length
  ) return false
  let difference = 0
  for (let index = 0; index < first.length; index += 1) {
    difference |= first.charCodeAt(index) ^ second.charCodeAt(index)
  }
  return difference === 0
}

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(message)
  )
  return Array.from(new Uint8Array(signature), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

export async function verifyRazorpayPaymentSignature({
  secret,
  razorpayOrderId,
  razorpayPaymentId,
  signature
}) {
  if (
    typeof secret !== 'string' ||
    !secret ||
    typeof razorpayOrderId !== 'string' ||
    typeof razorpayPaymentId !== 'string' ||
    typeof signature !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) return false

  const expected = await hmacSha256Hex(
    secret,
    `${razorpayOrderId}|${razorpayPaymentId}`
  )
  return constantTimeEqual(expected, signature.toLowerCase())
}

export async function verifyRazorpayWebhookSignature({
  secret,
  rawBody,
  signature
}) {
  if (
    typeof secret !== 'string' ||
    !secret ||
    typeof rawBody !== 'string' ||
    typeof signature !== 'string' ||
    !/^[0-9a-f]{64}$/i.test(signature)
  ) return false

  const expected = await hmacSha256Hex(secret, rawBody)
  return constantTimeEqual(expected, signature.toLowerCase())
}

function isRazorpayId(value, prefix) {
  return typeof value === 'string' &&
    value.length <= 64 &&
    new RegExp(`^${prefix}_[A-Za-z0-9]+$`).test(value)
}

export function validateRazorpayOrder(order, expected) {
  const mismatches = []
  if (!isRecord(order)) {
    mismatches.push('response')
  } else {
    if (!isRazorpayId(order.id, 'order')) mismatches.push('id')
    if (order.amount !== expected.amountPaise) mismatches.push('amount')
    if (order.currency !== 'INR') mismatches.push('currency')
    if (order.receipt !== expected.receipt) mismatches.push('receipt')
    if (!['created', 'attempted', 'paid'].includes(order.status)) mismatches.push('status')
  }
  if (mismatches.length > 0) {
    throw new StoreCheckoutError(
      'provider_order_mismatch',
      'The payment order could not be verified.',
      502,
      { stage: 'razorpay_order_validation', mismatches }
    )
  }
  return order
}

export function validateRazorpayPayment(payment, expected) {
  if (
    !isRecord(payment) ||
    !isRazorpayId(payment.id, 'pay') ||
    payment.order_id !== expected.razorpayOrderId ||
    payment.amount !== expected.amountPaise ||
    payment.currency !== 'INR' ||
    !['created', 'authorized', 'captured', 'failed', 'refunded'].includes(payment.status)
  ) {
    throw new StoreCheckoutError('provider_payment_mismatch', 'The payment could not be verified.', 502)
  }
  return {
    paymentId: payment.id,
    orderId: payment.order_id,
    amountPaise: payment.amount,
    currency: payment.currency,
    status: payment.status,
    method: typeof payment.method === 'string' ? payment.method : null
  }
}

export function validateRazorpayRefund(refund, expected) {
  if (
    !isRecord(refund) ||
    !isRazorpayId(refund.id, 'rfnd') ||
    refund.payment_id !== expected.razorpayPaymentId ||
    !Number.isSafeInteger(refund.amount) ||
    refund.amount <= 0 ||
    refund.currency !== 'INR' ||
    !['created', 'processed', 'failed'].includes(refund.status)
  ) {
    throw new StoreCheckoutError('provider_refund_mismatch', 'The refund could not be verified.', 502)
  }
  return {
    refundId: refund.id,
    paymentId: refund.payment_id,
    amountPaise: refund.amount,
    currency: refund.currency,
    status: refund.status
  }
}

function parseProviderResponse(text) {
  try {
    const body = JSON.parse(text)
    return isRecord(body) ? body : null
  } catch {
    return null
  }
}

export async function razorpayRequest(path, {
  keyId,
  keySecret,
  method = 'GET',
  body,
  fetchImpl = fetch
} = {}) {
  if (!keyId || !keySecret) {
    throw new StoreCheckoutError('provider_not_configured', 'Payments are not available.', 503)
  }
  const response = await fetchImpl(`https://api.razorpay.com/v1${path}`, {
    method,
    headers: {
      Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    signal: AbortSignal.timeout(12000),
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  const text = await response.text()
  const data = parseProviderResponse(text)
  if (!response.ok || !data) {
    const knownClientError = response.status >= 400 && response.status < 500
    const providerCode = data?.error?.code
    throw new StoreCheckoutError(
      knownClientError ? 'provider_rejected' : 'provider_ambiguous',
      knownClientError
        ? 'The payment provider rejected the order request.'
        : 'Payment order status is being reconciled.',
      knownClientError ? 502 : 503,
      {
        stage: 'razorpay_api',
        providerStatus: response.status,
        ...(typeof providerCode === 'string' && /^[A-Z0-9_]{1,64}$/.test(providerCode)
          ? { providerCode }
          : {})
      }
    )
  }
  return data
}

export async function createRazorpayOrder({
  keyId,
  keySecret,
  amountPaise,
  receipt,
  fetchImpl
}) {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    throw new StoreCheckoutError('invalid_amount', 'The order amount is invalid.')
  }
  return razorpayRequest('/orders', {
    keyId,
    keySecret,
    method: 'POST',
    fetchImpl,
    body: {
      amount: amountPaise,
      currency: 'INR',
      receipt,
      notes: { source: 'tech-in-air-store' }
    }
  })
}

export async function findRazorpayOrdersByReceipt({
  keyId,
  keySecret,
  receipt,
  fetchImpl
}) {
  const data = await razorpayRequest(
    `/orders?receipt=${encodeURIComponent(receipt)}`,
    { keyId, keySecret, fetchImpl }
  )
  if (!isRecord(data) || !Array.isArray(data.items)) {
    throw new StoreCheckoutError('provider_response_invalid', 'Payment order status is being reconciled.', 503)
  }
  const matches = data.items.filter((item) =>
    item?.receipt === receipt
  )
  if (matches.length > 1) {
    throw new StoreCheckoutError('provider_receipt_conflict', 'Payment order status requires manual reconciliation.', 503)
  }
  return matches[0] || null
}

export async function getRazorpayOrder({
  keyId,
  keySecret,
  orderId,
  fetchImpl
}) {
  if (!isRazorpayId(orderId, 'order')) {
    throw new StoreCheckoutError('invalid_order_id', 'The payment order is invalid.')
  }
  return razorpayRequest(`/orders/${encodeURIComponent(orderId)}`, {
    keyId,
    keySecret,
    fetchImpl
  })
}

export async function getRazorpayOrderPayments({
  keyId,
  keySecret,
  orderId,
  fetchImpl
}) {
  if (!isRazorpayId(orderId, 'order')) {
    throw new StoreCheckoutError('invalid_order_id', 'The payment order is invalid.')
  }
  return razorpayRequest(`/orders/${encodeURIComponent(orderId)}/payments`, {
    keyId,
    keySecret,
    fetchImpl
  })
}

export async function getRazorpayPayment({
  keyId,
  keySecret,
  paymentId,
  fetchImpl
}) {
  if (!isRazorpayId(paymentId, 'pay')) {
    throw new StoreCheckoutError('invalid_payment_id', 'The payment response is invalid.')
  }
  return razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`, {
    keyId,
    keySecret,
    fetchImpl
  })
}

export async function getRazorpayRefund({
  keyId,
  keySecret,
  refundId,
  fetchImpl
}) {
  if (!isRazorpayId(refundId, 'rfnd')) {
    throw new StoreCheckoutError('invalid_refund_id', 'The refund response is invalid.')
  }
  return razorpayRequest(`/refunds/${encodeURIComponent(refundId)}`, {
    keyId,
    keySecret,
    fetchImpl
  })
}

export function getRequestClientIdentifier(request) {
  return request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-real-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
}

export async function checkStoreRateLimit(service, request, scope, maximum, windowSeconds) {
  const keyHash = await sha256Hex(`${scope}:${getRequestClientIdentifier(request)}`)
  const { data, error } = await service.rpc('consume_store_checkout_rate_limit', {
    p_scope: scope,
    p_key_hash: keyHash,
    p_max_requests: maximum,
    p_window_seconds: windowSeconds
  })
  if (error || data !== true) {
    throw new StoreCheckoutError(
      data === false ? 'rate_limited' : 'rate_limit_unavailable',
      data === false
        ? 'Too many requests. Please try again later.'
        : 'Checkout is temporarily unavailable.',
      data === false ? 429 : 503
    )
  }
}

export function parseJsonObject(text) {
  try {
    const body = JSON.parse(text)
    return isRecord(body) ? body : null
  } catch {
    return null
  }
}
