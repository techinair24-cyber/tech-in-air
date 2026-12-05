import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatBillingAddress,
  parseBillingAddress
} from './customerProfileData.mjs'

test('billing address editor is blank for an empty or missing address', () => {
  assert.equal(formatBillingAddress({}), '')
  assert.equal(formatBillingAddress(null), '')
  assert.equal(formatBillingAddress(undefined), '')
})

test('billing address editor preserves valid saved address objects', () => {
  const address = { city: 'Bengaluru', postalCode: '560001' }
  assert.equal(formatBillingAddress(address), JSON.stringify(address, null, 2))
  assert.deepEqual(parseBillingAddress(formatBillingAddress(address)), address)
})

test('billing address parser rejects invalid JSON and non-object values', () => {
  assert.throws(() => parseBillingAddress('{'), /valid JSON/)
  assert.throws(() => parseBillingAddress('null'), /JSON object/)
  assert.throws(() => parseBillingAddress('[]'), /JSON object/)
})
