import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatBillingAddress,
  getBillingAddressFields,
  getCustomerInitials,
  parseBillingAddress,
  updateBillingAddress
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

test('structured billing fields retain saved data and normalize legacy address keys', () => {
  const saved = {
    street: '42 Main Road',
    city: 'Bengaluru',
    postcode: '560001',
    deliveryNote: 'Leave at reception'
  }
  const fields = getBillingAddressFields(saved)
  assert.equal(fields.addressLine1, '42 Main Road')
  assert.equal(fields.city, 'Bengaluru')
  assert.equal(fields.postalCode, '560001')

  assert.deepEqual(updateBillingAddress(saved, {
    ...fields,
    city: 'Mysuru',
    state: 'Karnataka'
  }), {
    deliveryNote: 'Leave at reception',
    addressLine1: '42 Main Road',
    city: 'Mysuru',
    state: 'Karnataka',
    postalCode: '560001'
  })
})

test('customer avatar initials handle whitespace and long names', () => {
  assert.equal(getCustomerInitials('  Deepthi   MG '), 'DM')
  assert.equal(getCustomerInitials('customer'), 'C')
  assert.equal(getCustomerInitials(''), '')
})
