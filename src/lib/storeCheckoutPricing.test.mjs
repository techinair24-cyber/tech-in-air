import test from 'node:test'
import assert from 'node:assert/strict'

import { priceStoreCheckoutItems, StoreCheckoutPricingError } from './storeCheckoutPricing.mjs'
import { PRODUCT_STATUS, storeProducts } from '../data/storeProducts.js'
import { RESUME_JOB_ROLES } from '../data/resumeConfiguration.js'

const resumeProduct = storeProducts.find((product) => product.id === 'career-fresher-resume')
const role = RESUME_JOB_ROLES.find((item) => item.industryId === 'software-it')

function basicResume(overrides = {}) {
  return {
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
    quantity: 1,
    ...overrides
  }
}

function expectPricingError(items, code) {
  assert.throws(
    () => priceStoreCheckoutItems(items),
    (error) => error instanceof StoreCheckoutPricingError && error.code === code
  )
}

test('recalculates the approved ₹99 resume price into integer paise', () => {
  const result = priceStoreCheckoutItems([basicResume()])

  assert.equal(result.totalPaise, 9900)
  assert.equal(result.taxPaise, 0)
  assert.equal(result.currency, 'INR')
  assert.equal(result.items[0].unitPricePaise, 9900)
  assert.equal(Number.isSafeInteger(result.totalPaise), true)
})

test('rejects client-supplied prices instead of trusting or persisting them', () => {
  expectPricingError([basicResume({ pricePaise: 1 })], 'invalid_item')
})

test('rejects unknown, mismatched and unpublished products', () => {
  expectPricingError([basicResume({ productId: 'unknown' })], 'unavailable_product')
  expectPricingError([basicResume({ productSlug: 'other-slug' })], 'unavailable_product')

  const draftProducts = storeProducts.map((product) =>
    product.id === resumeProduct.id
      ? { ...product, status: PRODUCT_STATUS.DRAFT }
      : product
  )
  assert.throws(
    () => priceStoreCheckoutItems([basicResume()], { products: draftProducts }),
    (error) => error.code === 'unavailable_product'
  )
})

test('rejects invalid configurations and manipulative quantities', () => {
  expectPricingError([basicResume({ quantity: 2 })], 'invalid_item')
  expectPricingError([basicResume({ experienceLevelId: 'not-a-level' })], 'invalid_configuration')
  expectPricingError([basicResume({ configuration: { deliverySpeed: 'overnight' } })], 'invalid_configuration')
})

test('deduplicates repeated add-on identifiers and rejects duplicate order lines', () => {
  const withDuplicateAddon = basicResume({ addOnIds: ['cover-letter', 'cover-letter'] })
  const priced = priceStoreCheckoutItems([withDuplicateAddon])
  assert.equal(priced.totalPaise, 19800)
  assert.equal(priced.items[0].selectedAddons.length, 1)

  expectPricingError([basicResume(), basicResume()], 'duplicate_item')
})

test('blocks unconfirmed professional ATS and Premium prices', () => {
  const professionalProduct = storeProducts.find((product) => product.id === 'career-fresher-resume')
  const professional = {
    productId: professionalProduct.id,
    productSlug: professionalProduct.slug,
    packageId: 'professional-india-ats-resume',
    countryCode: 'india',
    resumeTypeId: 'professional',
    sectorId: 'it-technology',
    industryId: 'software-it',
    jobRoleId: role.id,
    experienceLevelId: 'junior-1-3',
    addOnIds: [],
    configuration: { deliverySpeed: 'standard' }
  }
  expectPricingError([professional], 'provisional_price')
})

test('recalculates linked services and update services from approved packages', () => {
  const linkedin = storeProducts.find((product) => product.id === 'career-linkedin-profile-services')
  const update = storeProducts.find((product) => product.id === 'career-resume-review-update-services')
  const linked = priceStoreCheckoutItems([{
    productId: linkedin.id,
    productSlug: linkedin.slug,
    packageId: 'india-linkedin-optimization',
    countryCode: 'india',
    configuration: { linkedinServiceOption: 'optimization', deliverySpeed: 'standard' },
    quantity: 1
  }])
  const updated = priceStoreCheckoutItems([{
    productId: update.id,
    productSlug: update.slug,
    packageId: 'career-update-resume-review',
    configuration: { serviceId: 'resume-review', deliverySpeed: 'standard' },
    quantity: 1
  }])

  assert.equal(linked.totalPaise, 19900)
  assert.equal(updated.totalPaise, 4900)
})
