import test from 'node:test'
import assert from 'node:assert/strict'

import { priceStoreCheckoutItems, StoreCheckoutPricingError } from './storeCheckoutPricing.mjs'
import { PRODUCT_STATUS, storeProducts } from '../data/storeProducts.js'
import { RESUME_JOB_ROLES } from '../data/resumeConfiguration.js'

const resumeProduct = storeProducts.find((product) => product.id === 'career-fresher-resume')
const role = RESUME_JOB_ROLES.find((item) => item.industryId === 'software-it')
const weddingInvitation = storeProducts.find((product) => product.id === 'invitation-wedding-invitation')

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

function basicInvitation(overrides = {}) {
  return {
    productId: weddingInvitation.id,
    productSlug: weddingInvitation.slug,
    packageId: 'invitation-base',
    configuration: {
      designId: weddingInvitation.styleIds[0],
      languages: ['english', 'kannada'],
      photoUploadIds: ['123e4567-e89b-42d3-a456-426614174000'],
      eventTitle: 'A new beginning',
      hostName: 'Ada and Charles',
      eventDate: '2027-01-15',
      venueName: 'The Grand Hall',
      brideName: 'Ada',
      groomName: 'Charles'
    },
    ...overrides
  }
}

function basicGaming(overrides = {}) {
  return {
      productId: 'gaming-thumbnail',
      productSlug: 'gaming-thumbnail',
      packageId: 'gaming-thumbnail-standard',
      configuration: {
        channelName: 'NightByte',
        gameName: 'Fictional Arena',
        contentCategory: 'Gaming',
        videoTitle: 'Final Match',
        thumbnailText: 'WIN!',
        videoType: 'thumbnail',
        designStyle: 'battle-royale',
        preferredColors: 'Blue and orange',
        selectedDesign: 'battle-royale-01',
        characterOrScene: 'Original masked hero',
        customerPhotoIncluded: 'no',
        outputDimension: 'youtube-16-9',
        additionalInstructions: 'Keep it energetic.'
      },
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

test('prices approved invitation products with language and photo additions only on the server', () => {
  const invitations = storeProducts.filter((product) =>
    product.categoryId === 'invitations' && product.status === 'active'
  )
  assert.equal(invitations.length, 46)
  assert.equal(invitations.filter((product) => product.priceApproval === 'approved').length, 46)

  const result = priceStoreCheckoutItems([basicInvitation()])
  assert.equal(result.subtotalPaise, 13700)
  assert.equal(result.items[0].pricingBreakdown.basePricePaise, 9900)
  assert.equal(result.items[0].pricingBreakdown.languagePricePaise, 1900)
  assert.equal(result.items[0].pricingBreakdown.photoPricePaise, 1900)
  assert.equal(result.items[0].categoryId, 'invitations')
})

test('blocks unapproved invitation pricing and malformed customer-photo references', () => {
  const unapprovedProducts = storeProducts.map((product) =>
    product.id === weddingInvitation.id
      ? { ...product, priceApproval: 'proposed' }
      : product
  )
  assert.throws(
    () => priceStoreCheckoutItems([basicInvitation()], { products: unapprovedProducts }),
    (error) => error instanceof StoreCheckoutPricingError && error.code === 'proposed_price'
  )
  expectPricingError([basicInvitation({
    configuration: {
      ...basicInvitation().configuration,
      photoUploadIds: ['not-a-upload-id']
    }
  })], 'invalid_configuration')
})

test('prices Gaming Asset thumbnails at ₹49 or ₹49 plus a ₹10 photo upgrade', () => {
  const standard = priceStoreCheckoutItems([basicGaming()])
  assert.equal(standard.totalPaise, 4900)
  assert.equal(standard.items[0].pricingBreakdown.photoPricePaise, 0)

  const personalized = priceStoreCheckoutItems([basicGaming({
    configuration: {
      ...basicGaming().configuration,
      customerPhotoIncluded: 'yes',
      customerPhotoUploadId: '123e4567-e89b-42d3-a456-426614174007'
    }
  })])
  assert.equal(personalized.totalPaise, 5900)
  assert.equal(personalized.items[0].pricingBreakdown.basePricePaise, 4900)
  assert.equal(personalized.items[0].pricingBreakdown.photoPricePaise, 1000)
  assert.equal(personalized.items[0].categoryId, 'gaming')
})

test('shared thumbnail validates supported non-gaming content categories at the approved price', () => {
  const result = priceStoreCheckoutItems([basicGaming({
    configuration: {
      ...basicGaming().configuration,
      contentCategory: 'Business',
      gameName: '',
      customerRequirements: 'Keep the brand colors unchanged.',
      customerPhotoIncluded: 'no'
    }
  })])
  assert.equal(result.totalPaise, 4900)
  assert.equal(result.items[0].configuration.contentCategory, 'Business')
  assert.equal(result.items[0].configuration.customerRequirements, 'Keep the brand colors unchanged.')
  expectPricingError([basicGaming({
    configuration: {
      ...basicGaming().configuration,
      contentCategory: 'Unlisted category'
    }
  })], 'invalid_configuration')
  expectPricingError([basicGaming({
    configuration: {
      ...basicGaming().configuration,
      platform: 'Unsupported platform'
    }
  })], 'invalid_configuration')
  expectPricingError([basicGaming({
    configuration: {
      ...basicGaming().configuration,
      customerRequirements: 'x'.repeat(5001)
    }
  })], 'invalid_configuration')
})

test('rejects invalid Gaming Asset dimensions and product identifiers', () => {
  expectPricingError([basicGaming({
    productId: 'gaming-thumbnail',
    productSlug: 'gaming-thumbnail',
    configuration: {
      ...basicGaming().configuration,
      outputDimension: '1080x1080'
    }
  })], 'invalid_configuration')
  expectPricingError([basicGaming({
    productId: 'gaming-channel-logo',
    productSlug: 'gaming-channel-logo'
  })], 'unapproved_price')
  expectPricingError([basicGaming({
    configuration: {
      ...basicGaming().configuration,
      customerPhotoIncluded: 'yes'
    }
  })], 'invalid_configuration')
})
