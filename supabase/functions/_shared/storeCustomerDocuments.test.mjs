import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

import {
  STORE_CUSTOMER_DOCUMENT_MAX_BYTES,
  storeCustomerDocumentsHandler,
  validateStoreCustomerDocumentMetadata,
  validateStoreCustomerDocumentSignature
} from './storeCustomerDocuments.mjs'

const validDocument = {
  productId: 'career-fresher-resume',
  clientUploadId: '123e4567-e89b-42d3-a456-426614174000',
  fileName: 'resume.pdf',
  contentType: 'application/pdf',
  fileSizeBytes: 1024,
  contentSha256: 'a'.repeat(64)
}

async function getMigrationFunction(name) {
  const migration = await readFile(
    new URL('../../migrations/20261212120000_store_customer_requirements_documents.sql', import.meta.url),
    'utf8'
  )
  const start = migration.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`)
  assert.notEqual(start, -1, `Missing migration function ${name}`)
  const end = migration.indexOf('$$;', start)
  assert.notEqual(end, -1, `Migration function ${name} has no closing delimiter`)
  return migration.slice(start, end)
}

async function getInvitationMigration() {
  return readFile(
    new URL('../../migrations/20261215220000_store_digital_invitation_customer_photos.sql', import.meta.url),
    'utf8'
  )
}

test('backend accepts supported document metadata within the configured size cap', () => {
  assert.deepEqual(validateStoreCustomerDocumentMetadata(validDocument), validDocument)
  assert.doesNotThrow(() => validateStoreCustomerDocumentMetadata({
    ...validDocument,
    fileName: 'resume.jpeg',
    contentType: 'image/jpeg',
    fileSizeBytes: STORE_CUSTOMER_DOCUMENT_MAX_BYTES
  }))
})

test('invitation customer uploads accept photos only and support WebP', () => {
  const photo = {
    ...validDocument,
    productId: 'invitation-wedding-invitation',
    fileName: 'family-photo.webp',
    contentType: 'image/webp'
  }
  assert.deepEqual(validateStoreCustomerDocumentMetadata(photo), photo)
  assert.throws(
    () => validateStoreCustomerDocumentMetadata({
      ...photo,
      fileName: 'event-details.pdf',
      contentType: 'application/pdf'
    }),
    /Use a PDF/
  )
  assert.equal(
    validateStoreCustomerDocumentSignature(
      'image/webp',
      new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])
    ),
    true
  )
})

test('database migration permits invitation photos while retaining order-bound upload checks', async () => {
  const migration = await getInvitationMigration()
  const reserveFunction = migration.slice(
    migration.indexOf('CREATE OR REPLACE FUNCTION public.reserve_store_customer_document_upload(')
  )
  assert.match(migration, /product_id ~ '\^invitation-\[a-z0-9-\]\+\$'/)
  assert.match(migration, /'image\/webp'/)
  assert.match(reserveFunction, /customer_access_token_hash = p_access_token_hash/)
  assert.match(reserveFunction, /store_order_items[\s\S]*product_id = p_product_id/)
  assert.match(migration, /ADD COLUMN order_item_id uuid REFERENCES public\.store_order_items\(id\)/)
  assert.match(reserveFunction, /item\.configuration->'photoUploadIds' @> jsonb_build_array\(p_client_upload_id::text\)/)
  assert.match(migration, /store_customer_documents_active_invitation_hash_idx/)
  assert.match(reserveFunction, /p_product_id ~ '\^invitation-\[a-z0-9-\]\+\$'/)
  assert.match(reserveFunction, /image\/jpeg', 'image\/png', 'image\/webp/)
})

test('backend rejects unsupported extensions, mismatched MIME types, invalid paths and oversized files', () => {
  for (const invalid of [
    { fileName: 'resume.txt' },
    { fileName: 'resume.pdf', contentType: 'image/png' },
    { fileName: '../resume.pdf' },
    { fileSizeBytes: STORE_CUSTOMER_DOCUMENT_MAX_BYTES + 1 },
    { productId: 'career-complete-career-package' }
  ]) {
    assert.throws(
      () => validateStoreCustomerDocumentMetadata({ ...validDocument, ...invalid }),
      /Use a PDF/
    )
  }
})

test('backend validates file content signatures in addition to declared MIME types', () => {
  assert.equal(
    validateStoreCustomerDocumentSignature(
      'application/pdf',
      new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])
    ),
    true
  )
  assert.equal(
    validateStoreCustomerDocumentSignature(
      'image/png',
      new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    ),
    true
  )
  assert.equal(
    validateStoreCustomerDocumentSignature('application/pdf', new Uint8Array([1, 2, 3])),
    false
  )
})

test('customer removal checks database eligibility before deleting storage objects', async () => {
  const calls = []
  const documentId = '123e4567-e89b-42d3-a456-426614174001'
  const service = {
    async rpc(name) {
      calls.push(name)
      if (name === 'consume_store_checkout_rate_limit') return { data: true, error: null }
      if (name === 'remove_store_customer_document') return { data: true, error: null }
      if (name === 'mark_store_customer_documents_removed') return { data: 1, error: null }
      throw new Error(`Unexpected RPC: ${name}`)
    },
    from(table) {
      let result
      if (table === 'store_orders') {
        result = { id: '123e4567-e89b-42d3-a456-426614174002' }
      } else {
        result = {
          id: documentId,
          object_path: 'order-id/document.pdf',
          upload_status: 'uploaded'
        }
      }
      const query = {
        select() { return this },
        eq() { return this },
        async maybeSingle() { return { data: result, error: null } }
      }
      return query
    },
    storage: {
      from() {
        return {
          async remove() {
            calls.push('storage.remove')
            return { error: null }
          }
        }
      }
    }
  }
  const request = new Request('https://functions.example/store-customer-documents', {
    headers: { 'x-store-order-token': 'A'.repeat(43) }
  })

  await storeCustomerDocumentsHandler({
    request,
    body: {
      action: 'remove',
      orderNumber: 'TIA-0123456789ABCDEF0123456789ABCDEF',
      documentId
    },
    service
  })

  assert.ok(calls.indexOf('remove_store_customer_document') < calls.indexOf('storage.remove'))
  assert.ok(calls.indexOf('storage.remove') < calls.indexOf('mark_store_customer_documents_removed'))
})

test('cleanup retries storage deletion when database finalization failed', async () => {
  const calls = []
  let finalizationAttempts = 0
  const document = {
    document_id: '123e4567-e89b-42d3-a456-426614174003',
    object_path: 'order-id/abandoned.pdf'
  }
  const service = {
    async rpc(name) {
      calls.push(name)
      if (name === 'list_stale_store_customer_documents') {
        return { data: [document], error: null }
      }
      if (name === 'mark_store_customer_documents_removed') {
        finalizationAttempts += 1
        return finalizationAttempts === 1
          ? { data: null, error: { message: 'temporary database error' } }
          : { data: 1, error: null }
      }
      throw new Error(`Unexpected RPC: ${name}`)
    },
    storage: {
      from() {
        return {
          async remove(paths) {
            calls.push(`storage.remove:${paths[0]}`)
            return { error: null }
          }
        }
      }
    }
  }
  const makeRequest = () => new Request('https://functions.example/store-customer-documents', {
    headers: { 'x-store-document-cleanup-secret': 'cleanup-secret' }
  })
  const invokeCleanup = () => storeCustomerDocumentsHandler({
    request: makeRequest(),
    body: { action: 'cleanup' },
    service,
    cleanupSecret: 'cleanup-secret'
  })

  await assert.rejects(invokeCleanup, /Abandoned document cleanup could not be completed/)
  assert.deepEqual(await invokeCleanup(), { removed: 1 })
  assert.equal(calls.filter((call) => call.startsWith('storage.remove:')).length, 2)
})

test('cleanup reclaims removed rows and retries them after their retention interval', async () => {
  const cleanup = await getMigrationFunction('list_stale_store_customer_documents')

  assert.match(cleanup, /document\.upload_status = 'removed'/)
  assert.match(cleanup, /document\.storage_deleted_at IS NULL/)
  assert.match(cleanup, /document\.storage_deleted_at < p_before/)
  assert.match(cleanup, /FOR UPDATE OF orders, document SKIP LOCKED/)
  assert.match(cleanup, /document\.upload_status = candidate\.upload_status/)
  assert.match(cleanup, /RETURN NEXT/)
})

test('removal and payment initiation serialize against active or queued document deletion', async () => {
  const removal = await getMigrationFunction('remove_store_customer_document')
  const paymentGuard = await getMigrationFunction(
    'prevent_store_payment_attempt_during_document_deletion'
  )
  const migration = await readFile(
    new URL('../../migrations/20261212120000_store_customer_requirements_documents.sql', import.meta.url),
    'utf8'
  )

  assert.match(removal, /FROM public\.store_payment_attempts AS attempt/)
  assert.match(removal, /attempt\.state IN \([\s\S]*'creating'[\s\S]*'provider_order_created'[\s\S]*'reconciliation_required'/)
  assert.match(paymentGuard, /FROM public\.store_orders[\s\S]*FOR UPDATE/)
  assert.match(paymentGuard, /document\.upload_status = 'delete_pending'/)
  assert.match(migration, /BEFORE INSERT ON public\.store_payment_attempts[\s\S]*EXECUTE FUNCTION public\.prevent_store_payment_attempt_during_document_deletion\(\)/)
})

test('private bucket keeps storage mutations service-role only and issues signed upload URLs', async () => {
  const migration = await readFile(
    new URL('../../migrations/20261212120000_store_customer_requirements_documents.sql', import.meta.url),
    'utf8'
  )
  const edgeFunction = await readFile(new URL('./storeCustomerDocuments.mjs', import.meta.url), 'utf8')
  const policyStart = migration.indexOf('CREATE POLICY store_customer_documents_bucket_guard')
  const policyEnd = migration.indexOf(';', policyStart)
  const policy = migration.slice(policyStart, policyEnd)

  assert.notEqual(policyStart, -1)
  assert.match(migration, /'store-customer-documents',\s*'store-customer-documents',\s*false/)
  assert.match(
    policy,
    /AS RESTRICTIVE[\s\S]*FOR ALL[\s\S]*TO public[\s\S]*USING \([\s\S]*\(SELECT auth\.role\(\)\) = 'service_role'[\s\S]*WITH CHECK \([\s\S]*\(SELECT auth\.role\(\)\) = 'service_role'/
  )
  assert.doesNotMatch(migration, /can_upload_store_customer_document|store_customer_documents_reserved_upload/)
  assert.match(edgeFunction, /createSignedUploadUrl\(reserved\.objectPath, \{ upsert: false \}\)/)
  assert.match(edgeFunction, /createSignedUrl\(document\.object_path, 15 \* 60/)
})
