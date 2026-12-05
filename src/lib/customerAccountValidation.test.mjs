import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isGoogleAuthEnabled,
  validateCustomerProfileSetup,
  validateCustomerRegistration
} from './customerAccountValidation.mjs'

test('accepts verified-style customer registration details', () => {
  assert.equal(validateCustomerRegistration({
    fullName: 'Test Customer',
    email: 'test@example.com',
    phone: '+919876543210',
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!'
  }, { terms: true, privacy: true }), null)
})

test('rejects invalid registration details and mismatched consent', () => {
  assert.equal(validateCustomerRegistration({
    fullName: '',
    email: 'invalid',
    phone: '9876543210',
    password: 'short',
    confirmPassword: 'different'
  }, { terms: false, privacy: false }), 'Enter your full name.')

  assert.equal(validateCustomerRegistration({
    fullName: 'N'.repeat(121),
    email: 'test@example.com',
    phone: '+919876543210',
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!'
  }, { terms: true, privacy: true }), 'Enter your full name.')

  assert.equal(validateCustomerRegistration({
    fullName: 'Test Customer',
    email: 'test@example.com',
    phone: '9876543210',
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!'
  }, { terms: true, privacy: true }), 'Enter a mobile number with country code.')
})

test('Google profile setup requires valid contact details and both policies', () => {
  const values = { fullName: 'Test Customer', phone: '+919876543210' }
  assert.equal(validateCustomerProfileSetup(values, { terms: true, privacy: true }), null)
  assert.equal(
    validateCustomerProfileSetup(values, { terms: true, privacy: false }),
    'Accept the Terms and Privacy Policy to continue.'
  )
  assert.equal(
    validateCustomerProfileSetup({ ...values, phone: '9876543210' }, { terms: true, privacy: true }),
    'Enter a mobile number with country code.'
  )
})

test('Google authentication is enabled only by the exact production string value', () => {
  assert.equal(isGoogleAuthEnabled('true'), true)
  assert.equal(isGoogleAuthEnabled('false'), false)
  assert.equal(isGoogleAuthEnabled('True'), false)
  assert.equal(isGoogleAuthEnabled(undefined), false)
})
