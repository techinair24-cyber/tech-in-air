import { StoreCheckoutError, checkStoreRateLimit, sha256Hex } from './storeCheckoutCore.mjs'

export const STORE_INVITATION_DELIVERABLE_BUCKET = 'store-invitation-deliverables'

function fail(code, message, status = 400) {
  throw new StoreCheckoutError(code, message, status)
}

function assertBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).some((key) => !['action', 'orderNumber'].includes(key))
    || body.action !== 'list'
    || typeof body.orderNumber !== 'string'
    || !/^TIA-[A-F0-9]{32}$/.test(body.orderNumber)) {
    fail('invalid_order_request', 'The invitation delivery request is invalid.')
  }
}

async function authorizeOrder({ service, orderNumber, request, authenticatedUser }) {
  const { data: order, error: orderError } = await service
    .from('store_orders')
    .select('id, order_status, payment_status, total_paise')
    .eq('order_number', orderNumber)
    .maybeSingle()
  if (orderError) {
    throw new StoreCheckoutError(
      'order_service_unavailable',
      'The order could not be verified. Please try again.',
      503
    )
  }
  if (!order) fail('order_not_found', 'The order could not be found.', 404)

  if (authenticatedUser) {
    const { data: ownership, error: ownershipError } = await service
      .from('store_customer_ownership')
      .select('order_id')
      .eq('order_id', order.id)
      .eq('customer_id', authenticatedUser.id)
      .maybeSingle()
    if (ownershipError) {
      throw new StoreCheckoutError(
        'order_service_unavailable',
        'The order could not be verified. Please try again.',
        503
      )
    }
    if (ownership?.order_id === order.id) return order
  }

  const accessToken = request.headers.get('x-store-order-token') || ''
  if (!/^[A-Za-z0-9_-]{43}$/.test(accessToken)) {
    fail('order_not_found', 'The order could not be found.', 404)
  }
  const accessTokenHash = await sha256Hex(accessToken)
  const { data: guestOrder, error: guestOrderError } = await service
    .from('store_orders')
    .select('id')
    .eq('id', order.id)
    .eq('customer_access_token_hash', accessTokenHash)
    .maybeSingle()
  if (guestOrderError) {
    throw new StoreCheckoutError(
      'order_service_unavailable',
      'The order could not be verified. Please try again.',
      503
    )
  }
  if (guestOrder?.id !== order.id) fail('order_not_found', 'The order could not be found.', 404)
  return order
}

export async function storeInvitationDeliverablesHandler({
  request,
  body,
  service,
  authenticatedUser
}) {
  assertBody(body)
  await checkStoreRateLimit(service, request, 'order-status', 30, 600)
  const order = await authorizeOrder({
    service,
    orderNumber: body.orderNumber,
    request,
    authenticatedUser
  })
  if (!['delivered', 'completed'].includes(order.order_status)
    || !['paid', 'free'].includes(order.payment_status)
    || (order.payment_status === 'free' && Number(order.total_paise) !== 0)) {
    return { files: [] }
  }

  const { data: items, error: itemsError } = await service
    .from('store_order_items')
    .select('id, product_id, product_name, configuration, category_id')
    .eq('order_id', order.id)
  if (itemsError || !Array.isArray(items)) {
    throw new StoreCheckoutError(
      'invitation_delivery_unavailable',
      'The delivered invitation files could not be retrieved.',
      503
    )
  }
  const digitalItems = items.filter((item) =>
    ['invitations', 'gaming'].includes(item.category_id)
  )
  if (digitalItems.length === 0) return { files: [] }

  const { data: deliverables, error: deliverablesError } = await service
    .from('store_invitation_deliverables')
    .select('order_item_id, product_id, file_name, content_type, file_size_bytes, object_path')
    .eq('order_id', order.id)
    .eq('upload_status', 'verified')
    .eq('is_current', true)
  if (deliverablesError || !Array.isArray(deliverables)) {
    throw new StoreCheckoutError(
      'invitation_delivery_unavailable',
      'The delivered invitation files could not be retrieved.',
      503
    )
  }

  const itemsById = new Map(digitalItems.map((item) => [item.id, item]))
  const files = []
  for (const deliverable of deliverables) {
    const item = itemsById.get(deliverable.order_item_id)
    if (!item || item.product_id !== deliverable.product_id
      || typeof deliverable.file_name !== 'string'
      || !['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4'].includes(deliverable.content_type)
      || !Number.isSafeInteger(Number(deliverable.file_size_bytes))
      || typeof deliverable.object_path !== 'string') {
      throw new StoreCheckoutError(
        'invitation_delivery_unavailable',
        'A delivered invitation file record is invalid.',
        503
      )
    }

    const bucket = service.storage.from(STORE_INVITATION_DELIVERABLE_BUCKET)
    const [preview, download] = await Promise.all([
      bucket.createSignedUrl(deliverable.object_path, 15 * 60),
      bucket.createSignedUrl(deliverable.object_path, 15 * 60, { download: deliverable.file_name })
    ])
    if (preview.error || !preview.data?.signedUrl || download.error || !download.data?.signedUrl) {
      throw new StoreCheckoutError(
        'invitation_delivery_unavailable',
        'A secure invitation file link could not be created.',
        503
      )
    }
    files.push({
      productId: item.product_id,
      productName: item.product_name,
      eventTitle: typeof item.configuration?.eventTitle === 'string'
        ? item.configuration.eventTitle
        : '',
      fileName: deliverable.file_name,
      contentType: deliverable.content_type,
      fileSizeBytes: Number(deliverable.file_size_bytes),
      previewUrl: preview.data.signedUrl,
      downloadUrl: download.data.signedUrl,
      expiresInSeconds: 15 * 60
    })
  }
  return { files }
}
