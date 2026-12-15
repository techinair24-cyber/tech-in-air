import test from 'node:test'
import assert from 'node:assert/strict'

import {
  formatStoreCustomerDocumentSize,
  getStoreCustomerDocumentError,
  getStoreCustomerDocumentMimeType,
  MAX_STORE_CUSTOMER_DOCUMENT_BYTES
} from './storeCustomerDocuments.mjs'

test('accepts supported document extensions even when browser MIME metadata is absent', () => {
  for (const [fileName, expected] of [
    ['resume.pdf', 'application/pdf'],
    ['resume.DOC', 'application/msword'],
    ['resume.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['portrait.jpg', 'image/jpeg'],
    ['portrait.jpeg', 'image/jpeg'],
    ['portfolio.png', 'image/png']
  ]) {
    assert.equal(getStoreCustomerDocumentMimeType(fileName), expected)
    assert.equal(
      getStoreCustomerDocumentError({ name: fileName, size: 1024 }, 0),
      ''
    )
  }
})

test('rejects unsupported, empty, oversized and over-limit document selections', () => {
  assert.notEqual(getStoreCustomerDocumentError({ name: 'resume.txt', size: 1024 }, 0), '')
  assert.notEqual(getStoreCustomerDocumentError({ name: 'resume.pdf', size: 0 }, 0), '')
  assert.notEqual(
    getStoreCustomerDocumentError(
      { name: 'resume.pdf', size: MAX_STORE_CUSTOMER_DOCUMENT_BYTES + 1 },
      0
    ),
    ''
  )
  assert.notEqual(getStoreCustomerDocumentError({ name: 'resume.pdf', size: 1024 }, 5), '')
})

test('formats selected file sizes for the checkout list', () => {
  assert.equal(formatStoreCustomerDocumentSize(512), '1 KB')
  assert.equal(formatStoreCustomerDocumentSize(1024 * 1024), '1.00 MB')
})
