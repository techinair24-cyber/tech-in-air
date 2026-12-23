import { storeProducts } from '../../../src/data/storeProducts.js'
import {
  checkStoreRateLimit,
  createRazorpayOrder,
  findRazorpayOrdersByReceipt,
  getRazorpayOrder,
  getRazorpayOrderPayments,
  getRazorpayPayment,
  getRazorpayRefund,
  getStorePaymentReadiness,
  parseJsonObject,
  razorpayRequest,
  sha256Hex,
  StoreCheckoutError,
  validateRazorpayOrder,
  validateRazorpayPayment,
  validateRazorpayRefund,
  validateStoreOrderPayload,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature
} from './storeCheckoutCore.mjs'
import { CAREER_ADD_ONS } from '../../../src/data/careerServices.js'
import {
  getStoreCouponError,
  hashStoreCouponCustomerEmail
} from './storeCouponCore.mjs'

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (!isRecord(value)) return value
  return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, canonicalize(value[key])])
  )
}

function requireSecretToken(request, header) {
  const token = request.headers.get(header) || ''
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    throw new StoreCheckoutError('invalid_token', 'The checkout session is invalid.', 401)
  }
  return token
}

async function rpc(service, name, args) {
  const { data, error } = await service.rpc(name, args)
  if (error) {
    const databaseCode = typeof error.code === 'string' && /^[A-Z0-9_]{1,16}$/.test(error.code)
      ? error.code
      : undefined
    throw new StoreCheckoutError(
      'database_unavailable',
      'Checkout is temporarily unavailable.',
      503,
      {
        stage: `database_rpc:${name}`,
        ...(databaseCode ? { databaseCode } : {})
      }
    )
  }
  return data
}

function getPolicyVersions(env) {
  return {
    terms: env.STORE_TERMS_POLICY_VERSION,
    privacy: env.STORE_PRIVACY_POLICY_VERSION,
    cancellationRefund: env.STORE_CANCEL_REFUND_POLICY_VERSION
  }
}

function databaseItems(pricing) {
  return pricing.items.map((item) => ({
    product_id: item.productId,
    product_slug: item.productSlug,
    product_name: item.productName,
    category_id: item.categoryId,
    configuration: item.configuration,
    selected_addons: item.selectedAddons.map((id) => {
      const addon = CAREER_ADD_ONS.find((candidate) => candidate.id === id)
      const line = item.pricingBreakdown.lines.find((candidate) =>
        candidate.label === addon?.name
      )
      return {
        id,
        label: addon?.name || id,
        amountPaise: line?.amountPaise || 0
      }
    }),
    pricing_breakdown: item.pricingBreakdown,
    delivery_speed: item.deliverySpeed,
    quantity: item.quantity,
    unit_price_paise: item.unitPricePaise,
    total_price_paise: item.totalPricePaise
  }))
}

function createRequestHashInput(order) {
  return {
    customer: order.customer,
    deliveryMethod: order.deliveryMethod,
    additionalRequirements: order.additionalRequirements,
    ...(order.serviceRequirements.length > 0
      ? { serviceRequirements: order.serviceRequirements }
      : {}),
    ...(order.couponCode
      ? { couponCode: order.couponCode.toUpperCase() }
      : {}),
    consentSnapshot: {
      termsVersion: order.consentSnapshot.termsVersion,
      privacyVersion: order.consentSnapshot.privacyVersion,
      cancellationRefundVersion: order.consentSnapshot.cancellationRefundVersion
    },
    items: order.items
  }
}

function couponQuoteItems(pricing) {
  return pricing.items.map((item) => ({
    product_id: item.productId,
    category_id: item.categoryId,
    total_price_paise: item.totalPricePaise
  }))
}

function razorpayCredentials(env) {
  return {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET
  }
}

export async function verifyInvitationPhotoUploads(service, orderNumber, accessTokenHash, pricing) {
  const expectedPhotos = pricing.items.flatMap((item) =>
    item.categoryId === 'invitations'
      ? (item.configuration?.photoUploadIds || []).map((clientUploadId) => ({
          clientUploadId,
          productId: item.productId
        }))
      : []
  )
  if (expectedPhotos.length === 0) return

  const { data: order, error: orderError } = await service
    .from('store_orders')
    .select('id')
    .eq('order_number', orderNumber)
    .eq('customer_access_token_hash', accessTokenHash)
    .maybeSingle()
  if (orderError || !order?.id) {
    throw new StoreCheckoutError(
      'photo_upload_unavailable',
      'Selected invitation photos could not be verified. Please retry.',
      503
    )
  }

  const { data: documents, error: documentsError } = await service
    .from('store_customer_documents')
    .select('client_upload_id, product_id, upload_status')
    .eq('order_id', order.id)
    .in('client_upload_id', expectedPhotos.map((photo) => photo.clientUploadId))
  if (documentsError || !Array.isArray(documents)) {
    throw new StoreCheckoutError(
      'photo_upload_unavailable',
      'Selected invitation photos could not be verified. Please retry.',
      503
    )
  }

  const uploaded = new Set(
    documents
      .filter((document) => document.upload_status === 'uploaded')
      .map((document) => `${document.product_id}:${document.client_upload_id}`)
  )
  if (expectedPhotos.some((photo) =>
    !uploaded.has(`${photo.productId}:${photo.clientUploadId}`)
  )) {
    throw new StoreCheckoutError(
      'invitation_photos_not_uploaded',
      'Upload all selected invitation photos before confirming your order.',
      409
    )
  }
}

export async function verifyGamingThumbnailUploads(service, orderNumber, accessTokenHash, pricing) {
  const expectedUploads = pricing.items.flatMap((item) => {
    if (item.categoryId !== 'gaming') return []
    const configuration = item.configuration || {}
    const uploads = []
    if (configuration.customerPhotoIncluded === 'yes') {
      uploads.push({
        clientUploadId: configuration.customerPhotoUploadId,
        productId: item.productId
      })
    }
    if (configuration.referenceUploadId) {
      uploads.push({
        clientUploadId: configuration.referenceUploadId,
        productId: item.productId
      })
    }
    return uploads
  })
  if (expectedUploads.length === 0) return

  const { data: order, error: orderError } = await service
    .from('store_orders')
    .select('id')
    .eq('order_number', orderNumber)
    .eq('customer_access_token_hash', accessTokenHash)
    .maybeSingle()
  if (orderError || !order?.id) {
    throw new StoreCheckoutError(
      'gaming_upload_unavailable',
      'Selected Gaming Asset images could not be verified. Please retry.',
      503
    )
  }

  const { data: orderItems, error: orderItemsError } = await service
    .from('store_order_items')
    .select('id, product_id, configuration')
    .eq('order_id', order.id)
  if (orderItemsError || !Array.isArray(orderItems)) {
    throw new StoreCheckoutError(
      'gaming_upload_unavailable',
      'Selected Gaming Asset images could not be verified. Please retry.',
      503
    )
  }
  const expectedItems = expectedUploads.map((upload) => {
    const item = orderItems.find((candidate) =>
      candidate.product_id === upload.productId &&
      [
        candidate.configuration?.customerPhotoUploadId,
        candidate.configuration?.referenceUploadId
      ].includes(upload.clientUploadId)
    )
    return item ? { ...upload, orderItemId: item.id } : null
  })
  if (expectedItems.some((item) => !item)) {
    throw new StoreCheckoutError(
      'gaming_uploads_not_uploaded',
      'Selected Gaming Asset images are not associated with this order item.',
      409
    )
  }

  const uploadIds = expectedUploads.map((upload) => upload.clientUploadId)
  const { data: documents, error: documentsError } = await service
    .from('store_customer_documents')
    .select('client_upload_id, order_item_id, product_id, upload_status')
    .eq('order_id', order.id)
    .in('client_upload_id', uploadIds)
  if (documentsError || !Array.isArray(documents)) {
    throw new StoreCheckoutError(
      'gaming_upload_unavailable',
      'Selected Gaming Asset images could not be verified. Please retry.',
      503
    )
  }

  if (expectedItems.some((upload) =>
    !upload.clientUploadId ||
    !documents.some((document) =>
      document.upload_status === 'uploaded' &&
      document.product_id === upload.productId &&
      document.client_upload_id === upload.clientUploadId &&
      document.order_item_id === upload.orderItemId
    )
  )) {
    throw new StoreCheckoutError(
      'gaming_uploads_not_uploaded',
      'Upload the selected Gaming Asset photos before confirming your order.',
      409
    )
  }
}

function requirePaymentReadiness(env) {
  if (!getStorePaymentReadiness(env).enabled) {
    throw new StoreCheckoutError('payments_disabled', 'Online payments are not enabled for this Store yet.', 503)
  }
}

function requireTokenHash(value, field) {
  if (typeof value !== 'string' || !/^[0-9a-f]{64}$/.test(value)) {
    throw new StoreCheckoutError('invalid_provider_response', `${field} could not be verified.`, 502)
  }
  return value
}

async function attachProviderOrder(service, attempt, order) {
  validateRazorpayOrder(order, {
    amountPaise: attempt.amountPaise,
    receipt: attempt.receipt
  })
  const data = await rpc(service, 'attach_store_razorpay_order', {
    p_attempt_id: attempt.attemptId,
    p_razorpay_order_id: order.id
  })
  if (!isRecord(data) || data.razorpayOrderId !== order.id) {
    throw new StoreCheckoutError('database_unavailable', 'Payment order status is being reconciled.', 503)
  }
  return order
}

async function reconcileProviderOrder(service, attempt, env, fetchImpl) {
  const found = await findRazorpayOrdersByReceipt({
    ...razorpayCredentials(env),
    receipt: attempt.receipt,
    fetchImpl
  })
  if (!found) return null
  return attachProviderOrder(service, attempt, found)
}

export async function paymentStatusHandler({ env }) {
  const readiness = getStorePaymentReadiness(env)
  return {
    enabled: readiness.enabled,
    publicKey: readiness.enabled ? readiness.publicKey : null,
    currency: 'INR',
    reason: readiness.enabled
      ? null
      : 'Payments remain disabled until backend, policy, and database readiness are confirmed.'
  }
}

export async function createOrderHandler({
  request,
  body,
  env,
  service,
  authenticatedUser,
  fetchImpl = fetch
}) {
  const order = validateStoreOrderPayload(body, {
    products: storeProducts,
    policyVersions: getPolicyVersions(env)
  })
  if (!order.couponCode) requirePaymentReadiness(env)
  await checkStoreRateLimit(service, request, 'create-order', 5, 600)
  const idempotencyToken = requireSecretToken(request, 'idempotency-key')
  const accessToken = requireSecretToken(request, 'x-store-order-token')
  if (idempotencyToken === accessToken) {
    throw new StoreCheckoutError('invalid_token', 'The checkout session is invalid.', 400)
  }

  const idempotencyHash = await sha256Hex(idempotencyToken)
  const accessTokenHash = await sha256Hex(accessToken)
  const requestHash = await sha256Hex(
    JSON.stringify(canonicalize(createRequestHashInput(order)))
  )
  const pricing = order.pricing
  const customerEmailHash = order.couponCode
    ? await hashStoreCouponCustomerEmail(
        order.customer.email,
        env.STORE_COUPON_IDENTITY_SECRET
      )
    : null
  if (order.couponCode && !getStorePaymentReadiness(env).enabled) {
    const quote = await rpc(service, 'quote_store_coupon', {
      p_code: order.couponCode,
      p_items: couponQuoteItems(pricing),
      p_subtotal_paise: pricing.subtotalPaise,
      p_customer_user_id: authenticatedUser?.email_confirmed_at
        ? authenticatedUser.id
        : null,
      p_customer_email_hash: customerEmailHash
    })
    if (!isRecord(quote) || quote.valid !== true) {
      throw getStoreCouponError(quote?.code)
    }
    if (quote.totalPaise !== 0) requirePaymentReadiness(env)
  }

  const createOrderArguments = {
    p_idempotency_hash: idempotencyHash,
    p_access_token_hash: accessTokenHash,
    p_request_hash: requestHash,
    p_customer_name: order.customer.name,
    p_customer_email: order.customer.email,
    p_customer_phone: order.customer.phone,
    p_customer_whatsapp: order.customer.whatsapp,
    p_delivery_method: order.deliveryMethod,
    p_customer_requirements: order.additionalRequirements,
    p_consent_snapshot: order.consentSnapshot,
    p_items: databaseItems(pricing),
    p_pricing_version: pricing.pricingVersion,
    p_subtotal_paise: pricing.subtotalPaise,
    ...(order.couponCode
      ? {
          p_coupon_code: order.couponCode,
          p_customer_user_id: authenticatedUser?.email_confirmed_at
            ? authenticatedUser.id
            : null,
          p_customer_email_hash: customerEmailHash
        }
      : {
          p_discount_paise: pricing.discountPaise,
          p_tax_paise: 0,
          p_total_paise: pricing.totalPaise
        })
  }
  const orderData = await rpc(
    service,
    order.couponCode
      ? 'create_store_coupon_order_atomic'
      : 'create_store_order_atomic',
    createOrderArguments
  )
  if (typeof orderData?.couponError === 'string') {
    throw getStoreCouponError(orderData.couponError)
  }
  if (!isRecord(orderData) || typeof orderData.orderNumber !== 'string') {
    throw new StoreCheckoutError('database_unavailable', 'Checkout is temporarily unavailable.', 503)
  }

  const serviceProductIds = pricing.items
    .map((item) => item.productId)
    .filter((productId) => [
      'career-fresher-resume',
      'career-linkedin-profile-services',
      'career-resume-review-update-services'
    ].includes(productId))
  const requirementsToSave = order.serviceRequirements.length > 0
    ? order.serviceRequirements
    : order.additionalRequirements && serviceProductIds.length > 0
      ? [{
          productIds: [...new Set(serviceProductIds)],
          requirements: order.additionalRequirements
        }]
      : []
  for (const requirement of requirementsToSave) {
    const savedRequirements = await rpc(service, 'save_store_customer_service_requirements', {
      p_order_number: orderData.orderNumber,
      p_access_token_hash: accessTokenHash,
      p_requirements: requirement.requirements,
      p_product_ids: requirement.productIds || [requirement.productId]
    })
    if (savedRequirements !== true) {
      throw new StoreCheckoutError(
        'requirements_unavailable',
        'Your service requirements could not be attached to the order. Please retry.',
        503
      )
    }
  }

  async function linkRegisteredCustomerOrder() {
    if (
      !authenticatedUser?.id ||
      typeof authenticatedUser.email_confirmed_at !== 'string'
    ) return
    const { data: linked, error: linkError } = await service.rpc(
      'link_store_order_to_verified_customer_service',
      {
        p_order_number: orderData.orderNumber,
        p_customer_id: authenticatedUser.id
      }
    )
    if (linkError || (linked !== true && linked !== false)) {
      throw new StoreCheckoutError(
        'database_unavailable',
        'Checkout is temporarily unavailable.',
        503,
        { stage: 'database_rpc:link_store_order_to_verified_customer_service' }
      )
    }
  }

  if (!order.couponCode) await linkRegisteredCustomerOrder()

  if (!orderData.created) {
    const status = await rpc(service, 'get_store_order_status', {
      p_order_number: orderData.orderNumber,
      p_access_token_hash: accessTokenHash
    })
    if (status?.paymentStatus === 'paid' || status?.paymentStatus === 'free') {
      if (order.couponCode) await linkRegisteredCustomerOrder()
      return {
        orderNumber: orderData.orderNumber,
        paymentStatus: status.paymentStatus,
        alreadyPaid: status.paymentStatus === 'paid',
        alreadyConfirmed: status.paymentStatus === 'free',
        totalPaise: status.totalPaise
      }
    }
  }

  if (order.deferPayment) {
    return {
      orderNumber: orderData.orderNumber,
      paymentStatus: 'pending',
      paymentDeferred: true
    }
  }

  await verifyInvitationPhotoUploads(
    service,
    orderData.orderNumber,
    accessTokenHash,
    pricing
  )
  await verifyGamingThumbnailUploads(
    service,
    orderData.orderNumber,
    accessTokenHash,
    pricing
  )

  if (order.couponCode) {
    const finalization = await rpc(service, 'finalize_store_coupon_order', {
      p_order_number: orderData.orderNumber,
      p_access_token_hash: accessTokenHash,
      p_request_hash: requestHash,
      p_customer_user_id: authenticatedUser?.email_confirmed_at
        ? authenticatedUser.id
        : null
    })
    if (!isRecord(finalization) || finalization.valid !== true) {
      throw getStoreCouponError(finalization?.couponError)
    }
    await linkRegisteredCustomerOrder()
    if (
      finalization.paymentStatus === 'free' ||
      finalization.orderConfirmed === true ||
      finalization.totalPaise === 0
    ) {
      return {
        orderNumber: orderData.orderNumber,
        paymentStatus: 'free',
        orderStatus: 'confirmed',
        orderConfirmed: true,
        totalPaise: 0
      }
    }
    if (
      !Number.isSafeInteger(finalization.totalPaise) ||
      finalization.totalPaise !== orderData.totalPaise
    ) {
      throw new StoreCheckoutError(
        'coupon_order_mismatch',
        'The verified coupon total changed. Apply the coupon again.',
        409
      )
    }
  }

  requirePaymentReadiness(env)
  const attempt = await rpc(service, 'prepare_store_payment_attempt', {
    p_order_number: orderData.orderNumber,
    p_access_token_hash: accessTokenHash,
    p_request_hash: requestHash
  })
  if (!isRecord(attempt) || typeof attempt.attemptId !== 'string') {
    throw new StoreCheckoutError('database_unavailable', 'Checkout is temporarily unavailable.', 503)
  }

  let razorpayOrder = null
  if (attempt.state === 'provider_order_created' && attempt.razorpayOrderId) {
    razorpayOrder = await getRazorpayOrder({
      ...razorpayCredentials(env),
      orderId: attempt.razorpayOrderId,
      fetchImpl
    })
    validateRazorpayOrder(razorpayOrder, {
      amountPaise: attempt.amountPaise,
      receipt: attempt.receipt
    })
  } else if (attempt.state === 'reconciliation_required') {
    razorpayOrder = await reconcileProviderOrder(service, attempt, env, fetchImpl)
    if (!razorpayOrder) {
      return {
        orderNumber: orderData.orderNumber,
        paymentStatus: 'verification_pending',
        message: 'Payment order status is being reconciled. Do not retry payment yet.'
      }
    }
  } else if (attempt.state === 'creating') {
    try {
      razorpayOrder = await createRazorpayOrder({
        ...razorpayCredentials(env),
        amountPaise: attempt.amountPaise,
        receipt: attempt.receipt,
        fetchImpl
      })
      validateRazorpayOrder(razorpayOrder, {
        amountPaise: attempt.amountPaise,
        receipt: attempt.receipt
      })
    } catch (error) {
      if (error?.code === 'provider_rejected') {
        await rpc(service, 'set_store_payment_attempt_state', {
          p_attempt_id: attempt.attemptId,
          p_state: 'failed',
          p_failure_code: error.code
        })
        throw error
      }
      await rpc(service, 'set_store_payment_attempt_state', {
        p_attempt_id: attempt.attemptId,
        p_state: 'reconciliation_required',
        p_failure_code: error?.code || 'provider_outcome_unknown'
      })
      const reconciliationAttempt = { ...attempt, state: 'reconciliation_required' }
      try {
        razorpayOrder = await reconcileProviderOrder(
          service,
          reconciliationAttempt,
          env,
          fetchImpl
        )
      } catch {
        return {
          orderNumber: orderData.orderNumber,
          paymentStatus: 'verification_pending',
          message: 'Payment order status is being reconciled. Do not retry payment yet.'
        }
      }
      if (!razorpayOrder) {
        return {
          orderNumber: orderData.orderNumber,
          paymentStatus: 'verification_pending',
          message: 'Payment order status is being reconciled. Do not retry payment yet.'
        }
      }
    }
  } else {
    throw new StoreCheckoutError('payment_attempt_unavailable', 'Payment order status is being reconciled.', 503)
  }

  if (razorpayOrder?.status === 'paid') {
    if (attempt.state !== 'provider_order_created') {
      await attachProviderOrder(service, attempt, razorpayOrder)
    }
    const reconciledStatus = await reconcilePaidOrder({
      service,
      env,
      providerOrderId: razorpayOrder.id,
      fetchImpl
    })
    if (reconciledStatus !== 'captured') {
      throw new StoreCheckoutError('capture_pending', 'Payment capture confirmation is pending.', 503)
    }
    return {
      orderNumber: orderData.orderNumber,
      paymentStatus: 'paid',
      alreadyPaid: true
    }
  }

  if (attempt.state === 'provider_order_created') {
    return {
      orderNumber: orderData.orderNumber,
      razorpayOrderId: razorpayOrder.id,
      amountPaise: attempt.amountPaise,
      currency: 'INR',
      keyId: env.RAZORPAY_KEY_ID
    }
  }

  if (!razorpayOrder) {
    throw new StoreCheckoutError('provider_order_unavailable', 'The payment order could not be prepared.', 503)
  }
  await attachProviderOrder(service, attempt, razorpayOrder)
  return {
    orderNumber: orderData.orderNumber,
    razorpayOrderId: razorpayOrder.id,
    amountPaise: attempt.amountPaise,
    currency: 'INR',
    keyId: env.RAZORPAY_KEY_ID
  }
}

function callbackBody(body) {
  if (!isRecord(body)) {
    throw new StoreCheckoutError('invalid_request', 'The payment response is invalid.')
  }
  const allowed = ['orderNumber', 'razorpay_order_id', 'razorpay_payment_id', 'razorpay_signature']
  if (Object.keys(body).some((key) => !allowed.includes(key))) {
    throw new StoreCheckoutError('invalid_request', 'The payment response is invalid.')
  }
  if (
    typeof body.orderNumber !== 'string' ||
    body.orderNumber.length > 50 ||
    typeof body.razorpay_order_id !== 'string' ||
    typeof body.razorpay_payment_id !== 'string' ||
    typeof body.razorpay_signature !== 'string'
  ) {
    throw new StoreCheckoutError('invalid_request', 'The payment response is invalid.')
  }
  return body
}

async function saveProviderPayment(service, context, providerPayment) {
  const verified = validateRazorpayPayment(providerPayment, {
    razorpayOrderId: context.razorpayOrderId,
    amountPaise: context.totalPaise
  })

  if (verified.status === 'captured') {
    const result = await rpc(service, 'confirm_store_payment_atomic', {
      p_razorpay_order_id: verified.orderId,
      p_razorpay_payment_id: verified.paymentId,
      p_amount_paise: verified.amountPaise,
      p_currency: verified.currency,
      p_payment_method: verified.method
    })
    if (!isRecord(result) || typeof result.paymentStatus !== 'string') {
      throw new StoreCheckoutError('payment_state_unavailable', 'Payment status is being reconciled.', 503)
    }
    return { status: result.paymentStatus, result }
  }
  if (verified.status === 'authorized') {
    const result = await rpc(service, 'record_store_payment_authorized', {
      p_razorpay_order_id: verified.orderId,
      p_razorpay_payment_id: verified.paymentId,
      p_amount_paise: verified.amountPaise,
      p_currency: verified.currency,
      p_payment_method: verified.method
    })
    if (!isRecord(result) || typeof result.paymentStatus !== 'string') {
      throw new StoreCheckoutError('payment_state_unavailable', 'Payment status is being reconciled.', 503)
    }
    return { status: result.paymentStatus, result }
  }
  if (verified.status === 'failed') {
    const recorded = await rpc(service, 'record_store_payment_failed', {
      p_razorpay_order_id: verified.orderId,
      p_razorpay_payment_id: verified.paymentId,
      p_amount_paise: verified.amountPaise,
      p_currency: verified.currency
    })
    if (recorded !== true) {
      throw new StoreCheckoutError('payment_state_unavailable', 'Payment status is being reconciled.', 503)
    }
    return { status: 'failed', result: null }
  }
  return { status: verified.status, result: null }
}

export async function verifyPaymentHandler({
  request,
  body,
  env,
  service,
  fetchImpl = fetch
}) {
  requirePaymentReadiness(env)
  await checkStoreRateLimit(service, request, 'verify-payment', 10, 600)
  const accessToken = requireSecretToken(request, 'x-store-order-token')
  const accessTokenHash = await sha256Hex(accessToken)
  const callback = callbackBody(body)
  const context = await rpc(service, 'get_store_payment_context', {
    p_order_number: callback.orderNumber,
    p_access_token_hash: accessTokenHash
  })
  if (!isRecord(context) || !context.razorpayOrderId) {
    throw new StoreCheckoutError('order_not_found', 'The order could not be verified.', 404)
  }
  if (callback.razorpay_order_id !== context.razorpayOrderId) {
    throw new StoreCheckoutError('provider_order_mismatch', 'The payment response could not be verified.', 400)
  }

  const signatureValid = await verifyRazorpayPaymentSignature({
    secret: env.RAZORPAY_KEY_SECRET,
    razorpayOrderId: context.razorpayOrderId,
    razorpayPaymentId: callback.razorpay_payment_id,
    signature: callback.razorpay_signature
  })
  if (!signatureValid) {
    throw new StoreCheckoutError('invalid_signature', 'The payment response could not be verified.', 400)
  }

  const providerPayment = await getRazorpayPayment({
    ...razorpayCredentials(env),
    paymentId: callback.razorpay_payment_id,
    fetchImpl
  })
  const saved = await saveProviderPayment(service, context, providerPayment)
  return {
    orderNumber: callback.orderNumber,
    paymentStatus: saved.status === 'captured' ? 'paid' : saved.status,
    orderStatus: saved.result?.orderStatus || null,
    duplicateCapture: saved.result?.duplicateCapture === true
  }
}

export async function orderStatusHandler({ request, body, env, service }) {
  await checkStoreRateLimit(service, request, 'order-status', 30, 600)
  const accessToken = requireSecretToken(request, 'x-store-order-token')
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => key !== 'orderNumber') ||
    typeof body.orderNumber !== 'string' ||
    body.orderNumber.length > 50
  ) {
    throw new StoreCheckoutError('invalid_request', 'The order status request is invalid.')
  }
  const data = await rpc(service, 'get_store_order_status', {
    p_order_number: body.orderNumber,
    p_access_token_hash: await sha256Hex(accessToken)
  })
  if (!isRecord(data)) {
    throw new StoreCheckoutError('order_not_found', 'The order could not be found.', 404)
  }
  return data
}

async function providerPaymentContext(service, providerOrderId) {
  const context = await rpc(service, 'get_store_payment_context_by_provider_order', {
    p_razorpay_order_id: providerOrderId
  })
  if (!isRecord(context)) {
    throw new StoreCheckoutError('payment_mapping_not_found', 'Payment mapping was not found.', 404)
  }
  return context
}

async function reconcileWebhookPayment({
  service,
  env,
  paymentId,
  providerOrderId,
  fetchImpl
}) {
  const context = await providerPaymentContext(service, providerOrderId)
  const providerPayment = await getRazorpayPayment({
    ...razorpayCredentials(env),
    paymentId,
    fetchImpl
  })
  const verified = validateRazorpayPayment(providerPayment, {
    razorpayOrderId: context.razorpayOrderId,
    amountPaise: context.totalPaise
  })
  await saveProviderPayment(service, context, providerPayment)
  return verified.status
}

async function reconcilePaidOrder({
  service,
  env,
  providerOrderId,
  fetchImpl
}) {
  const context = await providerPaymentContext(service, providerOrderId)
  const response = await getRazorpayOrderPayments({
    ...razorpayCredentials(env),
    orderId: providerOrderId,
    fetchImpl
  })
  if (!Array.isArray(response.items)) {
    throw new StoreCheckoutError('provider_response_invalid', 'Order payment status is unavailable.', 503)
  }
  const captured = response.items.find((payment) => payment.status === 'captured')
  if (!captured) return 'pending'
  return reconcileWebhookPayment({
    service,
    env,
    paymentId: captured.id,
    providerOrderId,
    fetchImpl
  })
}

async function reconcileRefund({
  service,
  env,
  refundId,
  fetchImpl
}) {
  const providerRefund = await getRazorpayRefund({
    ...razorpayCredentials(env),
    refundId,
    fetchImpl
  })
  if (!isRecord(providerRefund) || typeof providerRefund.payment_id !== 'string') {
    throw new StoreCheckoutError('provider_response_invalid', 'Refund status is unavailable.', 503)
  }
  const context = await rpc(service, 'get_store_payment_context_by_payment_id', {
    p_razorpay_payment_id: providerRefund.payment_id
  })
  if (!isRecord(context)) {
    throw new StoreCheckoutError('payment_mapping_not_found', 'Refund payment mapping was not found.', 404)
  }
  const refund = validateRazorpayRefund(providerRefund, {
    razorpayPaymentId: providerRefund.payment_id
  })
  if (refund.status === 'created') {
    throw new StoreCheckoutError('refund_pending', 'Refund status is being reconciled.', 503)
  }

  const result = await rpc(
    service,
    refund.status === 'processed'
      ? 'apply_store_refund_atomic'
      : 'record_store_refund_failed',
    {
      p_razorpay_refund_id: refund.refundId,
      p_razorpay_payment_id: refund.paymentId,
      p_amount_paise: refund.amountPaise
    }
  )
  if (!isRecord(result) || typeof result.paymentStatus !== 'string') {
    throw new StoreCheckoutError('refund_state_unavailable', 'Refund status is being reconciled.', 503)
  }
  return refund.status
}

export async function paymentWebhookHandler({
  request,
  rawBody,
  env,
  service,
  deferProcessing = false,
  fetchImpl = fetch
}) {
  if (!env.RAZORPAY_WEBHOOK_SECRET) {
    throw new StoreCheckoutError('webhook_not_configured', 'Webhook verification is not configured.', 503)
  }
  const signature = request.headers.get('x-razorpay-signature') || ''
  const eventId = request.headers.get('x-razorpay-event-id') || ''
  if (!eventId || eventId.length > 120 || eventId.trim() !== eventId) {
    throw new StoreCheckoutError('invalid_webhook_event_id', 'The webhook event identifier is invalid.', 400)
  }
  const verified = await verifyRazorpayWebhookSignature({
    secret: env.RAZORPAY_WEBHOOK_SECRET,
    rawBody,
    signature
  })
  if (!verified) {
    throw new StoreCheckoutError('invalid_webhook_signature', 'The webhook could not be verified.', 400)
  }
  const event = parseJsonObject(rawBody)
  if (
    !event ||
    typeof event.event !== 'string' ||
    ![
      'payment.authorized',
      'payment.captured',
      'payment.failed',
      'order.paid',
      'refund.processed',
      'refund.failed'
    ].includes(event.event)
  ) {
    throw new StoreCheckoutError('invalid_webhook_payload', 'The webhook payload is invalid.', 400)
  }

  const claim = await rpc(service, 'claim_store_webhook_event', {
    p_provider_event_id: eventId,
    p_event_type: event.event
  })
  if (!isRecord(claim) || typeof claim.status !== 'string') {
    throw new StoreCheckoutError('webhook_claim_unavailable', 'Webhook processing is being retried.', 503)
  }
  if (claim.status === 'processed') {
    return { received: true, duplicate: true }
  }
  if (claim.status === 'processing') {
    return { received: true, duplicate: true, status: 'processing' }
  }
  if (claim.status !== 'claimed' || typeof claim.processingToken !== 'string') {
    throw new StoreCheckoutError('webhook_claim_unavailable', 'Webhook processing is being retried.', 503)
  }
  const processingToken = claim.processingToken

  if (deferProcessing) {
    return {
      received: true,
      deferred: true,
      status: 'accepted',
      event,
      eventId,
      processingToken
    }
  }

  return processPaymentWebhookEvent({
    event,
    eventId,
    processingToken,
    env,
    service,
    fetchImpl
  })
}

export async function processPaymentWebhookEvent({
  event,
  eventId,
  processingToken,
  env,
  service,
  fetchImpl = fetch
}) {
  try {
    let result = 'ignored'
    if (event.event === 'refund.processed' || event.event === 'refund.failed') {
      const refund = event.payload?.refund?.entity
      if (!refund?.id) {
        throw new StoreCheckoutError('invalid_webhook_refund', 'The refund event is invalid.', 400)
      }
      result = await reconcileRefund({
        service,
        env,
        refundId: refund?.id,
        fetchImpl
      })
    } else if (event.event === 'order.paid') {
      const order = event.payload?.order?.entity
      if (!order?.id) {
        throw new StoreCheckoutError('invalid_webhook_order', 'The order event is invalid.', 400)
      }
      const providerOrder = await getRazorpayOrder({
        ...razorpayCredentials(env),
        orderId: order.id,
        fetchImpl
      })
      const context = await providerPaymentContext(service, order.id)
      validateRazorpayOrder(providerOrder, {
        amountPaise: context.totalPaise,
        receipt: providerOrder.receipt
      })
      result = await reconcilePaidOrder({
        service,
        env,
        providerOrderId: order.id,
        fetchImpl
      })
      if (result !== 'captured') {
        throw new StoreCheckoutError('capture_pending', 'Order payment confirmation is pending.', 503)
      }
    } else {
      const payment = event.payload?.payment?.entity
      if (!payment?.id || !payment?.order_id) {
        throw new StoreCheckoutError('invalid_webhook_payment', 'The payment event is invalid.', 400)
      }
      result = await reconcileWebhookPayment({
        service,
        env,
        paymentId: payment.id,
        providerOrderId: payment.order_id,
        fetchImpl
      })
      if (event.event === 'payment.captured' && !['captured', 'refunded'].includes(result)) {
        throw new StoreCheckoutError('capture_pending', 'Payment capture confirmation is pending.', 503)
      }
      if (result === 'created') {
        throw new StoreCheckoutError('payment_pending', 'Payment status is being reconciled.', 503)
      }
    }
    const finished = await rpc(service, 'finish_store_webhook_event', {
      p_provider_event_id: eventId,
      p_processing_token: processingToken,
      p_processing_status: 'processed'
    })
    if (finished !== true) {
      throw new StoreCheckoutError('webhook_finish_unavailable', 'Webhook processing is being retried.', 503)
    }
    return { received: true, status: result }
  } catch (error) {
    const finished = await rpc(service, 'finish_store_webhook_event', {
      p_provider_event_id: eventId,
      p_processing_token: processingToken,
      p_processing_status: 'failed'
    })
    if (finished !== true) {
      throw new StoreCheckoutError('webhook_finish_unavailable', 'Webhook processing is being retried.', 503)
    }
    throw error
  }
}
