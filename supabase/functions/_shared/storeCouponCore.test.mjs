import test from 'node:test'
import assert from 'node:assert/strict'

import {
  getStoreCouponError,
  hashStoreCouponCustomerEmail,
  normalizeStoreCouponCode
} from './storeCouponCore.mjs'

test('normalizes only manually entered coupon codes within the supported format', () => {
  assert.equal(normalizeStoreCouponCode('  Dt2418  '), 'Dt2418')
  assert.equal(normalizeStoreCouponCode('ab'), null)
  assert.equal(normalizeStoreCouponCode('invalid code'), null)
  assert.equal(normalizeStoreCouponCode('a'.repeat(33)), null)
})

test('uses a secret-keyed, normalized customer email identity for redemption limits', async () => {
  const secret = 'synthetic-local-test-secret-with-at-least-32-chars'
  const first = await hashStoreCouponCustomerEmail(' Ada@Example.com ', secret)
  const second = await hashStoreCouponCustomerEmail('ada@example.com', secret)

  assert.match(first, /^[0-9a-f]{64}$/)
  assert.equal(first, second)
  await assert.rejects(
    () => hashStoreCouponCustomerEmail('invalid-email', secret),
    (error) => error.code === 'coupon_service_unavailable'
  )
  await assert.rejects(
    () => hashStoreCouponCustomerEmail('ada@example.com', 'short'),
    (error) => error.code === 'coupon_service_unavailable'
  )
})

test('maps distinct coupon validation errors for checkout feedback', () => {
  assert.equal(getStoreCouponError('coupon_expired').code, 'coupon_expired')
  assert.equal(getStoreCouponError('coupon_inactive').code, 'coupon_inactive')
  assert.equal(getStoreCouponError('coupon_redemption_limit').code, 'coupon_redemption_limit')
  assert.equal(getStoreCouponError('coupon_payable_below_minimum').code, 'coupon_payable_below_minimum')
  assert.equal(getStoreCouponError('unknown').code, 'coupon_unavailable')
})
