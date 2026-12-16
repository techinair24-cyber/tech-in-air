import assert from 'node:assert/strict'
import test from 'node:test'

import {
  addStoreCartEntry,
  createStoreCartEntry,
  getStoreEntryKey,
  normalizeStoreCustomerDocuments,
  normalizeStoreCustomerRequirements,
  replaceStoreCartEntry
} from './storeCartEntries.js'

const original = {
  productSlug: 'fresher-resume',
  packageId: 'india-basic-resume',
  countryCode: 'india',
  resumeTypeId: 'fresher',
  sectorId: 'it-technology',
  industryId: 'software-it',
  jobRoleId: 'software-developer',
  experienceLevelId: 'graduate-fresher',
  addOnIds: ['cover-letter'],
  pricingConfigId: 'india-basic-resume:india'
}

test('cart entry identity includes complete configuration and normalizes add-on order', () => {
  assert.equal(
    getStoreEntryKey({ ...original, addOnIds: ['cover-letter', 'linkedin'] }),
    getStoreEntryKey({ ...original, addOnIds: ['linkedin', 'cover-letter'] })
  )
  assert.notEqual(
    getStoreEntryKey(original),
    getStoreEntryKey({ ...original, jobRoleId: 'python-developer' })
  )
  assert.notEqual(
    getStoreEntryKey(original),
    getStoreEntryKey({ ...original, resumeTypeId: 'professional' })
  )
})

test('editing replaces the exact original configuration', () => {
  const other = { ...original, jobRoleId: 'python-developer' }
  const replacement = { ...original, experienceLevelId: 'junior-1-3' }
  const result = replaceStoreCartEntry(
    [original, other],
    original,
    replacement
  )

  assert.deepEqual(result, [other, replacement])
  assert.equal(result.length, 2)
})

test('editing prevents an identical configuration from creating a duplicate', () => {
  const other = { ...original, jobRoleId: 'python-developer' }
  const result = replaceStoreCartEntry(
    [original, other],
    original,
    other
  )

  assert.deepEqual(result, [other])
})

test('adding the same configuration twice is idempotent while distinct configurations remain separate', () => {
  const other = { ...original, jobRoleId: 'python-developer' }
  const withOriginal = addStoreCartEntry([], original)

  assert.equal(addStoreCartEntry(withOriginal, original), withOriginal)
  assert.deepEqual(addStoreCartEntry(withOriginal, other), [original, other])
})

test('generic configuration and quantity participate in independent entry identity', () => {
  const generic = {
    productSlug: 'digital-design-professional-logo-design',
    packageId: null,
    countryCode: null,
    configuration: {
      'Design style': 'Premium',
      Language: 'English'
    },
    quantity: 1
  }

  assert.notEqual(
    getStoreEntryKey(generic),
    getStoreEntryKey({ ...generic, quantity: 2 })
  )
  assert.notEqual(
    getStoreEntryKey(generic),
    getStoreEntryKey({
      ...generic,
      configuration: { 'Design style': 'Corporate', Language: 'English' }
    })
  )
})

test('single-product checkout uses the same cart identity as the saved selection', () => {
  const product = {
    slug: original.productSlug,
    packages: [{ id: original.packageId, countryCode: original.countryCode }]
  }
  const checkoutEntry = createStoreCartEntry(
    product,
    original.packageId,
    original.countryCode,
    {
      resumeTypeId: original.resumeTypeId,
      sectorId: original.sectorId,
      industryId: original.industryId,
      jobRoleId: original.jobRoleId,
      experienceLevelId: original.experienceLevelId,
      addOnIds: original.addOnIds,
      configuration: {}
    },
    original.pricingConfigId
  )

  assert.equal(
    getStoreEntryKey(checkoutEntry),
    getStoreEntryKey({ ...original, configuration: {} })
  )
})

test('customer data is safe cart metadata and never retains file contents', () => {
  const document = {
    clientUploadId: '123e4567-e89b-42d3-a456-426614174002',
    productId: 'career-linkedin-profile-services',
    fileName: 'profile.pdf',
    fileSizeBytes: 1024,
    contentType: 'application/pdf',
    contentSha256: 'a'.repeat(64),
    file: { content: 'must not persist' },
    storagePath: 'private/bucket/path'
  }
  const normalized = normalizeStoreCustomerDocuments([document])

  assert.deepEqual(normalized, [{
    clientUploadId: document.clientUploadId,
    productId: document.productId,
    fileName: document.fileName,
    fileSizeBytes: document.fileSizeBytes,
    contentType: document.contentType,
    contentSha256: document.contentSha256,
    role: null
  }])
  assert.equal(JSON.stringify(normalized).includes('must not persist'), false)
  assert.equal(JSON.stringify(normalized).includes('private/bucket/path'), false)
  assert.equal(
    normalizeStoreCustomerRequirements('x'.repeat(5001)).length,
    5000
  )
})
