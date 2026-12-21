import test from 'node:test'
import assert from 'node:assert/strict'
import {
  RequestError,
  computeLineItem,
  databaseRequestError,
  isVerifiedAdmin,
  parsePage,
  pickFields,
  validateMediaFields,
  validateFilterValue,
  validatePageContent,
  validatePaymentRequestId,
  validateSearch,
  validateUnallocatedPaymentLink,
} from './core.mjs'

test('administrator authorization depends only on app_metadata.role', () => {
  assert.equal(isVerifiedAdmin({ app_metadata: { role: 'admin' } }), true)
  assert.equal(isVerifiedAdmin({ user_metadata: { role: 'admin' } }), false)
  assert.equal(isVerifiedAdmin({ app_metadata: { role: 'user' } }), false)
  assert.equal(isVerifiedAdmin(null), false)
})

test('pagination, search, filters, and field allowlists reject invalid input', () => {
  assert.equal(parsePage(undefined, 1, 100, 'Page'), 1)
  assert.equal(parsePage(25, 1, 100, 'Page'), 25)
  assert.throws(() => parsePage(0, 1, 100, 'Page'), RequestError)
  assert.throws(() => parsePage(1.5, 1, 100, 'Page'), RequestError)
  assert.equal(validateSearch('  hello@example.com  '), 'hello@example.com')
  assert.throws(() => validateSearch('name, status.eq.admin'), RequestError)
  assert.throws(() => validateFilterValue('status', 'invalid', { status: ['draft', 'published'] }), RequestError)
  assert.throws(() => pickFields({ status: 'admin' }, ['title']), RequestError)
})

test('page content allows supported sections but rejects executable markup and excessive depth', () => {
  assert.deepEqual(validatePageContent({ sections: [{ type: 'hero', heading: 'Welcome' }] }), {
    sections: [{ type: 'hero', heading: 'Welcome' }],
  })
  assert.throws(() => validatePageContent({ sections: [{ type: 'unknown' }] }), RequestError)
  assert.throws(() => validatePageContent({ hero: { onerror: 'alert(1)' } }), RequestError)
  assert.throws(() => validatePageContent({ hero: { link: 'javascript:alert(1)' } }), RequestError)

  let deeplyNested = 'value'
  for (let index = 0; index < 14; index += 1) deeplyNested = { nested: deeplyNested }
  assert.throws(() => validatePageContent(deeplyNested), RequestError)
})

test('media metadata enforces bucket privacy, supported formats, paths, and file limits', () => {
  const publicMedia = {
    bucket: 'site-media',
    object_path: '2026-01-01/example.png',
    original_filename: 'example.png',
    mime_type: 'image/png',
    size_bytes: 1024,
    is_public: true,
    alt_text: '',
    folder: 'general',
  }
  assert.equal(validateMediaFields(publicMedia), publicMedia)
  assert.throws(() => validateMediaFields({ ...publicMedia, is_public: false }), RequestError)
  assert.throws(() => validateMediaFields({ ...publicMedia, mime_type: 'image/svg+xml' }), RequestError)
  assert.throws(() => validateMediaFields({ ...publicMedia, object_path: '../private.png' }), RequestError)
  assert.throws(() => validateMediaFields({ ...publicMedia, size_bytes: 10 * 1024 * 1024 + 1 }), RequestError)
  assert.throws(() => validateMediaFields({
    ...publicMedia,
    bucket: 'business-files',
    mime_type: 'application/pdf',
    is_public: true,
  }), RequestError)
})

test('quotation and invoice line totals use bounded integer minor-unit arithmetic', () => {
  assert.deepEqual(computeLineItem({
    description: 'Development',
    quantity: '1.25',
    unit_price_minor: 1000,
    discount_minor: 100,
    tax_basis_points: 1000,
  }), {
    description: 'Development',
    quantity: 1.25,
    unit_price_minor: 1000,
    discount_minor: 100,
    tax_basis_points: 1000,
    subtotal_minor: 1250,
    tax_minor: 115,
    total_minor: 1265,
  })
  assert.throws(() => computeLineItem({ quantity: '0', unit_price_minor: 100 }), RequestError)
  assert.throws(() => computeLineItem({ quantity: '1', unit_price_minor: Number.MAX_SAFE_INTEGER, tax_basis_points: 10000 }), RequestError)
  assert.throws(() => computeLineItem({ quantity: '1', unit_price_minor: 100, discount_minor: 101 }), RequestError)
})

test('database schema and permission failures receive actionable safe error codes', () => {
  const migrationError = databaseRequestError({ code: '42P01' }, 'Unable to load records.')
  assert.equal(migrationError.status, 503)
  assert.equal(migrationError.code, 'MIGRATION_REQUIRED')

  const permissionError = databaseRequestError({ code: '42501' }, 'Unable to load records.')
  assert.equal(permissionError.status, 403)
  assert.equal(permissionError.code, 'PERMISSION_DENIED')

  const ordinaryError = databaseRequestError({ code: '08006' }, 'Unable to load records.')
  assert.equal(ordinaryError.status, 500)
  assert.equal(ordinaryError.code, 'DATABASE_ERROR')
})

test('unallocated payment linking requires a payment and exactly one valid association', () => {
  const paymentId = 'a4dbe8a1-0f5a-4f07-9c9b-0f2c21d8404a'
  const invoiceId = 'b6f15850-5d9c-429a-8fd1-9d8cbb174460'
  const projectId = 'c0d0f9f1-8f5d-4c12-8d15-c082d0c5291e'

  assert.deepEqual(validateUnallocatedPaymentLink({ paymentId, invoiceId }), {
    paymentId,
    invoiceId,
    projectId: null,
  })
  assert.deepEqual(validateUnallocatedPaymentLink({ paymentId, projectId }), {
    paymentId,
    invoiceId: null,
    projectId,
  })
  assert.throws(() => validateUnallocatedPaymentLink({ paymentId }), RequestError)
  assert.throws(() => validateUnallocatedPaymentLink({ paymentId, invoiceId, projectId }), RequestError)
  assert.throws(() => validateUnallocatedPaymentLink({ paymentId: 'not-a-uuid', projectId }), RequestError)
  assert.throws(() => validateUnallocatedPaymentLink({ paymentId, invoiceId: 'not-a-uuid' }), RequestError)
})

test('payment recording requires a valid idempotency request ID', () => {
  const requestId = 'c0d0f9f1-8f5d-4c12-8d15-c082d0c5291e'
  assert.equal(validatePaymentRequestId({ requestId }), requestId)
  assert.throws(() => validatePaymentRequestId({}), RequestError)
  assert.throws(() => validatePaymentRequestId({ requestId: 'not-a-uuid' }), RequestError)
})
