import test from 'node:test'
import assert from 'node:assert/strict'
import { validateCustomerRegistration } from './customerAccountValidation.mjs'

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
    fullName: 'Test Customer',
    email: 'test@example.com',
    phone: '9876543210',
    password: 'StrongPass123!',
    confirmPassword: 'StrongPass123!'
  }, { terms: true, privacy: true }), 'Enter a mobile number with country code.')
})
