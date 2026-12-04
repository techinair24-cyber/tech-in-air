import test from 'node:test'
import assert from 'node:assert/strict'
import { isAuthenticatedCustomer } from './customerAuth.mjs'

const customer = {
  id: 'customer-1',
  email_confirmed_at: '2026-12-04T00:00:00.000Z',
  app_metadata: {}
}

test('customer navigation requires a verified session and matching profile', () => {
  assert.equal(isAuthenticatedCustomer(customer, { id: customer.id }), true)
  assert.equal(isAuthenticatedCustomer(customer, null), false)
  assert.equal(isAuthenticatedCustomer(customer, { id: 'another-customer' }), false)
  assert.equal(isAuthenticatedCustomer({ ...customer, email_confirmed_at: null }, { id: customer.id }), false)
})

test('administrator sessions never qualify as customer sessions', () => {
  const administrator = {
    ...customer,
    app_metadata: { role: 'admin' }
  }
  assert.equal(isAuthenticatedCustomer(administrator, { id: administrator.id }), false)
})
