import test from 'node:test'
import assert from 'node:assert/strict'

import { storeProducts } from '../../../src/data/storeProducts.js'
import { RESUME_JOB_ROLES } from '../../../src/data/resumeConfiguration.js'
import { validateCouponHandler } from './storeCouponHandlers.mjs'

const resumeProduct = storeProducts.find((product) => product.id === 'career-fresher-resume')
const role = RESUME_JOB_ROLES.find((item) => item.industryId === 'software-it')
const items = [{
  productId: resumeProduct.id,
  productSlug: resumeProduct.slug,
  packageId: 'india-basic-resume',
  countryCode: 'india',
  resumeTypeId: 'fresher',
  sectorId: 'it-technology',
  industryId: 'software-it',
  jobRoleId: role.id,
  experienceLevelId: 'graduate-fresher',
  addOnIds: [],
  configuration: { deliverySpeed: 'standard' },
  quantity: 1
}]

function request() {
  return new Request('https://functions.example/store-validate-coupon', {
    method: 'POST',
    headers: { 'x-forwarded-for': '203.0.113.10' }
  })
}

function serviceWithQuote(quote) {
  const calls = []
  return {
    calls,
    async rpc(name, args) {
      calls.push({ name, args })
      if (name === 'consume_store_checkout_rate_limit') {
        return { data: true, error: null }
      }
      if (name === 'quote_store_coupon') return { data: quote, error: null }
      throw new Error(`Unexpected RPC: ${name}`)
    }
  }
}

test('coupon validation prices the cart server-side and returns only the verified quote', async () => {
  const service = serviceWithQuote({
    valid: true,
    code: 'Dt2418',
    name: 'Special Offer',
    discountType: 'percentage',
    discountValue: 10000,
    eligibleSubtotalPaise: 9900,
    subtotalPaise: 9900,
    discountPaise: 9900,
    totalPaise: 0
  })

  const result = await validateCouponHandler({
    request: request(),
    body: { couponCode: 'Dt2418', email: 'ada@example.com', items },
    env: { STORE_COUPON_IDENTITY_SECRET: 'synthetic-local-test-secret-with-at-least-32-chars' },
    service,
    authenticatedUser: null
  })

  assert.equal(result.valid, true)
  assert.equal(result.coupon.totalPaise, 0)
  const quoteCall = service.calls.find((call) => call.name === 'quote_store_coupon')
  assert.equal(quoteCall.args.p_subtotal_paise, 9900)
  assert.deepEqual(quoteCall.args.p_items, [{
    product_id: 'career-fresher-resume',
    category_id: resumeProduct.categoryId,
    total_price_paise: 9900
  }])
  assert.match(quoteCall.args.p_customer_email_hash, /^[0-9a-f]{64}$/)
  assert.equal(quoteCall.args.p_customer_user_id, null)
})

test('coupon validation returns server eligibility failures without accepting a client price', async () => {
  const service = serviceWithQuote({ valid: false, code: 'coupon_ineligible' })

  await assert.rejects(
    () => validateCouponHandler({
      request: request(),
      body: {
        couponCode: 'Dt2418',
        email: 'ada@example.com',
        items: [{ ...items[0], pricePaise: 1 }]
      },
      env: { STORE_COUPON_IDENTITY_SECRET: 'synthetic-local-test-secret-with-at-least-32-chars' },
      service,
      authenticatedUser: null
    }),
    (error) => error.code === 'invalid_item'
  )
  assert.equal(service.calls.some((call) => call.name === 'quote_store_coupon'), false)
})

test('coupon validation rejects discounts that leave less than Razorpay minimum payable', async () => {
  const service = serviceWithQuote({
    valid: false,
    code: 'coupon_payable_below_minimum'
  })

  const result = await validateCouponHandler({
    request: request(),
    body: { couponCode: 'Dt2418', email: 'ada@example.com', items },
    env: { STORE_COUPON_IDENTITY_SECRET: 'synthetic-local-test-secret-with-at-least-32-chars' },
    service,
    authenticatedUser: null
  })

  assert.equal(result.valid, false)
  assert.equal(result.code, 'coupon_payable_below_minimum')
  assert.match(result.message, /₹1/)
})
