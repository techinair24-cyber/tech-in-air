import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isAuthenticatedCustomer,
  getCustomerRouteStatus,
  isGoogleOAuthUser,
  requiresGoogleCustomerSetup
} from './customerAuth.mjs'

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

test('Google customers must complete required profile fields and policy consent', () => {
  const googleUser = {
    ...customer,
    app_metadata: { provider: 'google' },
    user_metadata: {
      customer_terms_accepted: true,
      customer_privacy_accepted: true
    }
  }
  const completeProfile = {
    id: customer.id,
    fullName: 'Test Customer',
    mobilePhone: '+919876543210'
  }

  assert.equal(isGoogleOAuthUser(googleUser), true)
  assert.equal(requiresGoogleCustomerSetup(googleUser, completeProfile), false)
  assert.equal(requiresGoogleCustomerSetup(googleUser, {
    ...completeProfile,
    mobilePhone: null
  }), true)
  assert.equal(requiresGoogleCustomerSetup({
    ...googleUser,
    user_metadata: {}
  }, completeProfile), true)
  assert.equal(requiresGoogleCustomerSetup({
    ...googleUser,
    app_metadata: { provider: 'email' }
  }, completeProfile), false)
})

test('protected account routing waits for session restoration before choosing a destination', () => {
  assert.equal(getCustomerRouteStatus({
    loading: true,
    user: null,
    isVerified: false,
    isCustomer: false,
    profileLoadError: false,
    requiresCustomerSetup: false
  }), 'loading')
  assert.equal(getCustomerRouteStatus({
    loading: false,
    user: null,
    isVerified: false,
    isCustomer: false,
    profileLoadError: false,
    requiresCustomerSetup: false
  }), 'login')
  assert.equal(getCustomerRouteStatus({
    loading: false,
    user: customer,
    isVerified: true,
    isCustomer: true,
    profileLoadError: false,
    requiresCustomerSetup: false
  }), 'allowed')
  assert.equal(getCustomerRouteStatus({
    loading: false,
    user: customer,
    isVerified: false,
    isCustomer: false,
    profileLoadError: false,
    requiresCustomerSetup: false
  }), 'verify')
  assert.equal(getCustomerRouteStatus({
    loading: false,
    user: customer,
    isVerified: true,
    isCustomer: true,
    profileLoadError: false,
    requiresCustomerSetup: true
  }), 'setup')
})
