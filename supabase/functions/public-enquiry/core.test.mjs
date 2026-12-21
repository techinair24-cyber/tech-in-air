import test from 'node:test'
import assert from 'node:assert/strict'
import { RequestError, validateEnquiry } from './core.mjs'

const valid = {
  customerName: '  A Customer  ',
  email: ' CUSTOMER@example.com ',
  phone: ' +91 98765 43210 ',
  organization: '  Example Org ',
  serviceRequested: ' Business website ',
  requirements: '  Need a responsive site. ',
  source: 'quotation',
}

test('normalizes valid enquiry fields and preserves the selected source', () => {
  assert.deepEqual(validateEnquiry(valid), {
    customerName: 'A Customer',
    email: 'customer@example.com',
    phone: '+91 98765 43210',
    organization: 'Example Org',
    serviceRequested: 'Business website',
    requirements: 'Need a responsive site.',
    estimatedBudgetMinor: null,
    source: 'quotation',
  })
})

test('allows an enquiry without email and defaults only an omitted source', () => {
  const result = validateEnquiry({ ...valid, email: '', source: undefined })
  assert.equal(result.email, '')
  assert.equal(result.source, 'website')
})

test('rejects invalid email, unsupported source, and non-integer budgets', () => {
  assert.throws(() => validateEnquiry({ ...valid, email: 'not-an-email' }), RequestError)
  assert.throws(() => validateEnquiry({ ...valid, source: 'admin' }), RequestError)
  assert.throws(() => validateEnquiry({ ...valid, estimatedBudgetMinor: '10000' }), RequestError)
})

test('rejects missing required fields and oversized requirements', () => {
  assert.throws(() => validateEnquiry({ ...valid, phone: '' }), RequestError)
  assert.throws(() => validateEnquiry({ ...valid, requirements: 'x'.repeat(5001) }), RequestError)
})
