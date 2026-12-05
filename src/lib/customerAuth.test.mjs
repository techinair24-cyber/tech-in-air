import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isAuthenticatedCustomer,
  getCustomerRouteStatus,
  isGoogleOAuthUser,
  requiresCustomerProfileSetup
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

test('customers must complete required profile fields and policy consent', () => {
  const googleUser = {
    ...customer,
    app_metadata: { provider: 'google' },
    user_metadata: {}
  }
  const completeProfile = {
    id: customer.id,
    fullName: 'Test Customer',
    mobilePhone: '+919876543210',
    termsAcceptedAt: '2026-12-04T00:00:00.000Z',
    privacyAcceptedAt: '2026-12-04T00:00:00.000Z'
  }

  assert.equal(isGoogleOAuthUser(googleUser), true)
  assert.equal(requiresCustomerProfileSetup(googleUser, completeProfile), false)
  assert.equal(requiresCustomerProfileSetup(googleUser, {
    ...completeProfile,
    mobilePhone: null
  }), true)
  assert.equal(requiresCustomerProfileSetup({
    ...googleUser,
    user_metadata: {}
  }, completeProfile), false)
  assert.equal(requiresCustomerProfileSetup(googleUser, {
    ...completeProfile,
    termsAcceptedAt: null
  }), true)
  assert.equal(requiresCustomerProfileSetup({
    ...googleUser,
    app_metadata: { provider: 'email' }
  }, {
    ...completeProfile,
    privacyAcceptedAt: null
  }), true)
  assert.equal(requiresCustomerProfileSetup(googleUser, {
    ...completeProfile,
    fullName: 'customer'
  }), true)
})

test('authenticated identities without a registered profile are routed to login', () => {
  assert.equal(getCustomerRouteStatus({
    loading: false,
    user: customer,
    isVerified: true,
    isCustomer: false,
    profileLoadError: false,
    requiresCustomerSetup: false
  }), 'login')
  assert.equal(isAuthenticatedCustomer(customer, {
    id: customer.id,
    accountStatus: 'deleted'
  }), false)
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
