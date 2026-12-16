import { StoreCheckoutError, checkStoreRateLimit, sha256Hex } from './storeCheckoutCore.mjs'

export const STORE_CUSTOMER_DOCUMENT_BUCKET = 'store-customer-documents'
export const STORE_CUSTOMER_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024
export const STORE_CUSTOMER_DOCUMENT_MAX_FILES = 5
export const STORE_CUSTOMER_DOCUMENTS_MAX_AGE_DAYS = 30

const documentTypes = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp'
}

const serviceProductIds = new Set([
  'career-fresher-resume',
  'career-linkedin-profile-services',
  'career-resume-review-update-services'
])

function isSupportedDocumentProduct(productId) {
  return serviceProductIds.has(productId) ||
    (typeof productId === 'string' &&
      (/^invitation-[a-z0-9-]+$/.test(productId) ||
       /^gaming-[a-z0-9-]+$/.test(productId)))
}

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function fail(code, message, status = 400) {
  throw new StoreCheckoutError(code, message, status)
}

function assertKeys(value, allowed, message) {
  if (!isRecord(value) || Object.keys(value).some((key) => !allowed.includes(key))) {
    fail('invalid_document_request', message)
  }
}

function validateOrderNumber(value) {
  if (typeof value !== 'string' || !/^TIA-[A-F0-9]{32}$/.test(value)) {
    fail('invalid_document_request', 'The order reference is invalid.')
  }
  return value
}

function validateDocumentId(value) {
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ) {
    fail('invalid_document_request', 'The document reference is invalid.')
  }
  return value
}

export function validateStoreCustomerDocumentMetadata({
  productId,
  clientUploadId,
  fileName,
  contentType,
  fileSizeBytes,
  contentSha256
}) {
  const extension = typeof fileName === 'string'
    ? fileName.match(/\.[^.]+$/)?.[0]?.toLowerCase()
    : null
  const expectedType = extension ? documentTypes[extension] : null
  const isInvitationProduct = typeof productId === 'string' &&
    /^invitation-[a-z0-9-]+$/.test(productId)
  if (
    !isSupportedDocumentProduct(productId) ||
    typeof clientUploadId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(clientUploadId) ||
    typeof fileName !== 'string' ||
    fileName.trim().length < 1 ||
    fileName.trim().length > 255 ||
    /[\/\\\u0000-\u001f]/.test(fileName) ||
    !expectedType ||
    expectedType !== contentType ||
    (isInvitationProduct && !['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) ||
    !Number.isSafeInteger(fileSizeBytes) ||
    fileSizeBytes < 1 ||
    fileSizeBytes > STORE_CUSTOMER_DOCUMENT_MAX_BYTES ||
    typeof contentSha256 !== 'string' ||
    !/^[0-9a-f]{64}$/.test(contentSha256)
  ) {
    fail(
      'invalid_document',
      'Use a PDF, DOC, DOCX, JPG, JPEG, PNG, or WebP file no larger than 10 MB.'
    )
  }
  return {
    productId,
    clientUploadId,
    fileName: fileName.trim(),
    contentType,
    fileSizeBytes,
    contentSha256
  }
}

export function validateStoreCustomerDocumentSignature(contentType, bytes) {
  const startsWith = (...expected) =>
    expected.every((byte, index) => bytes[index] === byte)
  if (contentType === 'application/pdf') {
    return new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
  }
  if (contentType === 'application/msword') {
    return startsWith(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)
  }
  if (contentType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return startsWith(0x50, 0x4b, 0x03, 0x04)
  }
  if (contentType === 'image/jpeg') {
    return startsWith(0xff, 0xd8, 0xff)
  }
  if (contentType === 'image/png') {
    return startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  }
  if (contentType === 'image/webp') {
    return startsWith(0x52, 0x49, 0x46, 0x46) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
  }
  return false
}

async function rpc(service, name, args) {
  const { data, error } = await service.rpc(name, args)
  if (error) {
    throw new StoreCheckoutError(
      'document_service_unavailable',
      'Supporting documents are temporarily unavailable. Please try again.',
      503,
      { stage: `database_rpc:${name}` }
    )
  }
  return data
}

function getOrderToken(request) {
  const token = request.headers.get('x-store-order-token') || ''
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    fail('invalid_token', 'The checkout session is invalid.', 401)
  }
  return token
}

async function authorizeOrder(service, orderNumber, accessTokenHash) {
  const { data, error } = await service
    .from('store_orders')
    .select('id, payment_status, order_status, created_at')
    .eq('order_number', orderNumber)
    .eq('customer_access_token_hash', accessTokenHash)
    .maybeSingle()
  if (error) {
    throw new StoreCheckoutError(
      'document_service_unavailable',
      'Supporting documents are temporarily unavailable. Please try again.',
      503
    )
  }
  if (!data) fail('order_not_found', 'The order could not be found.', 404)
  return data
}

function parseDocumentRpcResult(value) {
  if (
    !isRecord(value) ||
    typeof value.documentId !== 'string' ||
    typeof value.objectPath !== 'string' ||
    !['reserved', 'uploaded'].includes(value.uploadStatus)
  ) {
    throw new StoreCheckoutError(
      'document_service_unavailable',
      'Supporting documents are temporarily unavailable. Please try again.',
      503
    )
  }
  return value
}

async function findStoredFile(service, document) {
  const [folder, filename] = document.object_path.split('/')
  const { data: files, error: listError } = await service
    .storage
    .from(STORE_CUSTOMER_DOCUMENT_BUCKET)
    .list(folder, { limit: 100, search: filename })
  if (listError) {
    throw new StoreCheckoutError(
      'document_storage_unavailable',
      'The document could not be verified. Please retry the upload.',
      503
    )
  }
  const stored = files?.find((file) => file.name === filename)
  if (!stored) return false

  const { data: blob, error: downloadError } = await service
    .storage
    .from(STORE_CUSTOMER_DOCUMENT_BUCKET)
    .download(document.object_path)
  if (downloadError || !blob) {
    throw new StoreCheckoutError(
      'document_storage_unavailable',
      'The document could not be verified. Please retry the upload.',
      503
    )
  }
  if (blob.size !== document.file_size_bytes || blob.size > STORE_CUSTOMER_DOCUMENT_MAX_BYTES) {
    await removeUnverifiedFile(service, document.object_path)
    fail('invalid_document_content', 'The uploaded document did not match its declared size.')
  }

  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  if (!validateStoreCustomerDocumentSignature(document.content_type, bytes)) {
    await removeUnverifiedFile(service, document.object_path)
    fail('invalid_document_content', 'The uploaded file content does not match its file type.')
  }

  const contentHash = await hashBlob(blob)
  if (contentHash !== document.content_sha256) {
    await removeUnverifiedFile(service, document.object_path)
    fail('invalid_document_content', 'The uploaded document could not be verified.')
  }
  return true
}

async function removeUnverifiedFile(service, objectPath) {
  const { error } = await service
    .storage
    .from(STORE_CUSTOMER_DOCUMENT_BUCKET)
    .remove([objectPath])
  if (error) {
    throw new StoreCheckoutError(
      'document_storage_unavailable',
      'The uploaded document could not be verified. Please retry.',
      503
    )
  }
}

async function hashBlob(blob) {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

async function finalizeDocument(service, orderNumber, accessTokenHash, document) {
  const { data, error } = await service
    .from('store_customer_documents')
    .select('id, order_id, product_id, file_name, content_type, file_size_bytes, content_sha256, object_path, upload_status')
    .eq('id', document.documentId || document.id)
    .eq('order_id', document.orderId)
    .maybeSingle()
  if (error || !data) {
    throw new StoreCheckoutError(
      'document_service_unavailable',
      'Supporting documents are temporarily unavailable. Please try again.',
      503
    )
  }
  if (!(await findStoredFile(service, data))) return null
  const completed = await rpc(service, 'complete_store_customer_document_upload', {
    p_order_number: orderNumber,
    p_access_token_hash: accessTokenHash,
    p_document_id: data.id,
    p_content_sha256: data.content_sha256
  })
  if (completed !== true) {
    throw new StoreCheckoutError(
      'document_service_unavailable',
      'The uploaded document could not be attached to the order. Please retry.',
      503
    )
  }
  return data
}

export async function storeCustomerDocumentsHandler({
  request,
  body,
  service,
  cleanupSecret
}) {
  if (!isRecord(body) || typeof body.action !== 'string') {
    fail('invalid_document_request', 'The document request is invalid.')
  }

  if (body.action === 'cleanup') {
    assertKeys(body, ['action'], 'The document cleanup request is invalid.')
    const received = request.headers.get('x-store-document-cleanup-secret') || ''
    if (!cleanupSecret || !constantTimeEqual(received, cleanupSecret)) {
      fail('invalid_token', 'The document cleanup request is unauthorized.', 401)
    }
    return cleanupAbandonedDocuments(service)
  }

  await checkStoreRateLimit(service, request, 'order-status', 30, 600)
  const orderNumber = validateOrderNumber(body.orderNumber)
  const accessToken = getOrderToken(request)
  const accessTokenHash = await sha256Hex(accessToken)
  const order = await authorizeOrder(service, orderNumber, accessTokenHash)

  if (body.action === 'prepare-upload') {
    assertKeys(
      body,
      ['action', 'orderNumber', 'productId', 'clientUploadId', 'fileName', 'contentType', 'fileSizeBytes', 'contentSha256'],
      'The document details are invalid.'
    )
    const file = validateStoreCustomerDocumentMetadata(body)
    const reserved = parseDocumentRpcResult(await rpc(
      service,
      'reserve_store_customer_document_upload',
      {
        p_order_number: orderNumber,
        p_access_token_hash: accessTokenHash,
        p_product_id: file.productId,
        p_client_upload_id: file.clientUploadId,
        p_file_name: file.fileName,
        p_content_type: file.contentType,
        p_file_size_bytes: file.fileSizeBytes,
        p_content_sha256: file.contentSha256
      }
    ))
    const document = {
      documentId: reserved.documentId,
      orderId: order.id
    }
    const existing = reserved.uploadStatus === 'uploaded'
      ? await finalizeDocument(service, orderNumber, accessTokenHash, document)
      : await finalizeDocument(service, orderNumber, accessTokenHash, document)
    if (existing) {
      return {
        documentId: existing.id,
        uploadStatus: 'uploaded',
        duplicate: reserved.duplicate === true
      }
    }

    const { data: signedUpload, error: signedUploadError } = await service
      .storage
      .from(STORE_CUSTOMER_DOCUMENT_BUCKET)
      .createSignedUploadUrl(reserved.objectPath, { upsert: false })
    if (signedUploadError || !signedUpload?.signedUrl) {
      throw new StoreCheckoutError(
        'document_storage_unavailable',
        'A secure upload could not be prepared. Please retry.',
        503
      )
    }
    return {
      documentId: reserved.documentId,
      uploadStatus: 'reserved',
      signedUrl: signedUpload.signedUrl,
      duplicate: reserved.duplicate === true
    }
  }

  if (body.action === 'complete-upload') {
    assertKeys(
      body,
      ['action', 'orderNumber', 'documentId'],
      'The document completion request is invalid.'
    )
    const documentId = validateDocumentId(body.documentId)
    const { data: document, error } = await service
      .from('store_customer_documents')
      .select('id, order_id, content_sha256, upload_status')
      .eq('id', documentId)
      .eq('order_id', order.id)
      .maybeSingle()
    if (error) {
      throw new StoreCheckoutError(
        'document_service_unavailable',
        'The uploaded document could not be attached to the order.',
        503
      )
    }
    if (!document || document.upload_status === 'removed') {
      fail('document_not_found', 'The document upload could not be found.', 404)
    }
    const verified = await finalizeDocument(service, orderNumber, accessTokenHash, {
      documentId,
      orderId: order.id
    })
    if (!verified) fail('document_upload_missing', 'The document upload is incomplete.')
    return { documentId, uploadStatus: 'uploaded' }
  }

  if (body.action === 'remove') {
    assertKeys(
      body,
      ['action', 'orderNumber', 'documentId'],
      'The document removal request is invalid.'
    )
    const documentId = validateDocumentId(body.documentId)
    const { data: document, error } = await service
      .from('store_customer_documents')
      .select('id, object_path, upload_status')
      .eq('id', documentId)
      .eq('order_id', order.id)
      .maybeSingle()
    if (error) {
      throw new StoreCheckoutError(
        'document_service_unavailable',
        'The document could not be removed. Please try again.',
        503
      )
    }
    if (!document) fail('document_not_found', 'The document could not be found.', 404)
    if (document.upload_status === 'removed') return { ok: true }
    const markedForRemoval = await rpc(service, 'remove_store_customer_document', {
      p_order_number: orderNumber,
      p_access_token_hash: accessTokenHash,
      p_document_id: documentId
    })
    if (markedForRemoval !== true) {
      throw new StoreCheckoutError(
        'document_service_unavailable',
        'The document could not be removed. Please try again.',
        503
      )
    }
    const { error: storageError } = await service
      .storage
      .from(STORE_CUSTOMER_DOCUMENT_BUCKET)
      .remove([document.object_path])
    if (storageError) {
      throw new StoreCheckoutError(
        'document_storage_unavailable',
        'The document could not be removed. Please try again.',
        503
      )
    }
    const removed = await rpc(service, 'mark_store_customer_documents_removed', {
      p_document_ids: [documentId]
    })
    if (removed !== 0 && removed !== 1) {
      throw new StoreCheckoutError(
        'document_service_unavailable',
        'The document could not be removed. Please try again.',
        503
      )
    }
    return { ok: true }
  }

  if (body.action === 'list') {
    assertKeys(body, ['action', 'orderNumber'], 'The document list request is invalid.')
    const { data: documents, error } = await service
      .from('store_customer_documents')
      .select('id, product_id, file_name, content_type, file_size_bytes, object_path, uploaded_at')
      .eq('order_id', order.id)
      .eq('upload_status', 'uploaded')
      .order('created_at', { ascending: true })
    if (error) {
      throw new StoreCheckoutError(
        'document_service_unavailable',
        'The order documents could not be retrieved.',
        503
      )
    }
    const result = await Promise.all((documents || []).map(async (document) => {
      const { data, error: signedUrlError } = await service
        .storage
        .from(STORE_CUSTOMER_DOCUMENT_BUCKET)
        .createSignedUrl(document.object_path, 15 * 60, {
          download: document.file_name
        })
      if (signedUrlError || !data?.signedUrl) {
        throw new StoreCheckoutError(
          'document_storage_unavailable',
          'A secure document link could not be created.',
          503
        )
      }
      return {
        id: document.id,
        productId: document.product_id,
        fileName: document.file_name,
        contentType: document.content_type,
        fileSizeBytes: document.file_size_bytes,
        downloadUrl: data.signedUrl,
        expiresInSeconds: 15 * 60
      }
    }))
    return { documents: result }
  }

  fail('invalid_document_request', 'The document action is not supported.')
}

async function cleanupAbandonedDocuments(service) {
  const cutoff = new Date(
    Date.now() - STORE_CUSTOMER_DOCUMENTS_MAX_AGE_DAYS * 24 * 60 * 60 * 1000
  ).toISOString()
  const { data: stale, error: staleError } = await service.rpc(
    'list_stale_store_customer_documents',
    {
      p_before: cutoff,
      p_limit: 500
    }
  )
  if (staleError || !Array.isArray(stale)) {
    throw new StoreCheckoutError(
      'document_cleanup_unavailable',
      'Abandoned document cleanup could not be completed.',
      503
    )
  }
  if (!stale.length) return { removed: 0 }

  let removed = 0
  for (let index = 0; index < stale.length; index += 100) {
    const batch = stale.slice(index, index + 100)
    const { error: storageError } = await service
      .storage
      .from(STORE_CUSTOMER_DOCUMENT_BUCKET)
      .remove(batch.map((document) => document.object_path))
    if (storageError) {
      throw new StoreCheckoutError(
        'document_cleanup_unavailable',
        'Abandoned document cleanup could not be completed.',
        503
      )
    }
    const { data: markedRemoved, error: updateError } = await service.rpc(
      'mark_store_customer_documents_removed',
      { p_document_ids: batch.map((document) => document.document_id) }
    )
    if (updateError || !Number.isInteger(markedRemoved)) {
      throw new StoreCheckoutError(
        'document_cleanup_unavailable',
        'Abandoned document cleanup could not be completed.',
        503
      )
    }
    removed += markedRemoved
  }
  return { removed }
}

function constantTimeEqual(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string' || first.length !== second.length) {
    return false
  }
  let difference = 0
  for (let index = 0; index < first.length; index += 1) {
    difference |= first.charCodeAt(index) ^ second.charCodeAt(index)
  }
  return difference === 0
}
