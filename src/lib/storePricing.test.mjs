import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  STORE_TAX_ENABLED,
  STORE_TAX_RATE,
  formatStorePrice,
  getCartPriceBreakdown,
  getConfigurationPriceBreakdown,
  getPriceBreakdown,
  toStorePaise
} from './storePricing.js'
import {
  getProductStartingPrice,
  getPublishedPackages,
  getCategoryAvailability,
  getStoreProducts,
  isPackagePurchasable,
  PRODUCT_STATUS,
  RESUME_MARKETS,
  RESUME_SERVICE_TYPES,
  STORE_CATEGORIES,
  storeProducts
} from '../data/storeProducts.js'
import {
  MARKETPLACE_CATEGORIES,
  createDraftMarketplaceProducts
} from '../data/marketplaceConfiguration.js'

test('converts INR amounts to paise without accepting unsafe precision', () => {
  assert.equal(toStorePaise('99.00'), 9900)
  assert.equal(toStorePaise(0.5), 50)
  assert.equal(toStorePaise('-1'), null)
  assert.equal(toStorePaise('1.001'), null)
  assert.equal(formatStorePrice(99), '₹99')
})

test('applies valid discounts before calculating configurable tax', () => {
  const breakdown = getPriceBreakdown(
    { price: 120, salePrice: 99 },
    { taxEnabled: true, taxRate: 0.18 }
  )

  assert.deepEqual(breakdown, {
    basePaise: 12000,
    discountPaise: 2100,
    subtotalPaise: 9900,
    taxPaise: 1782,
    totalPaise: 11682,
    hasDiscount: true
  })

  assert.equal(STORE_TAX_RATE, 0.18)
  assert.equal(STORE_TAX_ENABLED, false)
})

test('ignores invalid sale prices and computes the required ₹99 tax example', () => {
  const invalidSale = getPriceBreakdown({
    price: 99,
    salePrice: 199
  })
  const taxedPrice = getPriceBreakdown(
    { price: 99 },
    { taxEnabled: true }
  )

  assert.equal(invalidSale.hasDiscount, false)
  assert.equal(invalidSale.subtotalPaise, 9900)
  assert.equal(taxedPrice.taxPaise, 1782)
  assert.equal(taxedPrice.totalPaise, 11682)
})

test('aggregates cart totals in paise after per-package discounts', () => {
  const totals = getCartPriceBreakdown([
    { selectedPackage: { price: 99 } },
    { selectedPackage: { price: 100, salePrice: 75 } }
  ], { taxEnabled: true })

  assert.deepEqual(totals, {
    basePaise: 19900,
    discountPaise: 2500,
    subtotalPaise: 17400,
    taxPaise: 3132,
    totalPaise: 20532
  })
})

test('keeps nine categories, the approved ₹99 resume ID and four career services', () => {
  assert.equal(STORE_CATEGORIES.length, 9)
  assert.deepEqual(
    STORE_CATEGORIES.map((category) => category.name),
    [
      'Career & Resume Services',
      'Source Codes',
      'Ready-made Learning Projects',
      'Documentation & Templates',
      'Digital Design Services',
      'Technical Support',
      'Digital Invitation Cards',
      'Social Media Creator Kits',
      'Gaming Assets'
    ]
  )
  const projectRoot = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '..',
    '..'
  )
  assert.ok(STORE_CATEGORIES.every((category) =>
    category.image.endsWith('.webp') &&
    existsSync(resolve(projectRoot, 'Public', category.image.slice(1)))
  ))
  assert.deepEqual(
    RESUME_MARKETS.map((market) => market.id),
    ['india', 'germany', 'usa']
  )
  assert.deepEqual(
    RESUME_SERVICE_TYPES.map((service) => service.name),
    [
      'Professional & Fresher Resume Services',
      'Complete Career Package',
      'LinkedIn Profile Services',
      'Resume Review & Update Services'
    ]
  )
  assert.equal(
    storeProducts.some((product) =>
      /test|sample|temporary/i.test(
        `${product.id} ${product.slug} ${product.name} ${product.description}`
      )
    ),
    false
  )

  const publishedProduct = storeProducts.find(
    (product) => product.slug === 'fresher-resume'
  )
  assert.equal(publishedProduct.id, 'career-fresher-resume')
  assert.equal(publishedProduct.name, 'Professional & Fresher Resume Services')
  assert.deepEqual(publishedProduct.tags, [
    'Fresher & Professional',
    'IT & Non-IT',
    'International Resumes'
  ])
  assert.match(publishedProduct.description, /freshers and experienced professionals/i)
  assert.match(
    publishedProduct.shortDescription,
    /IT, Non-IT, Engineering, BPO, Healthcare and other industries/i
  )
  assert.equal(
    getStoreProducts({ category: 'career', search: 'Fresher Resume' }).length,
    1
  )
  assert.equal(
    getStoreProducts({ category: 'career', search: 'Professional & Fresher Resume Services' }).length,
    1
  )
  const packages = getPublishedPackages(publishedProduct)
  const approvedBasicResume = packages.find(
    (packageOption) => packageOption.id === 'india-basic-resume'
  )

  assert.equal(packages.length, 18)
  assert.equal(approvedBasicResume.countryCode, 'india')
  assert.equal(approvedBasicResume.price, 99)
  assert.equal(isPackagePurchasable(approvedBasicResume), true)
  assert.equal(isPackagePurchasable({
    status: PRODUCT_STATUS.ACTIVE,
    availability: 'contact',
    price: 99
  }), false)
  assert.equal(isPackagePurchasable({
    status: PRODUCT_STATUS.ACTIVE,
    availability: 'available',
    price: null
  }), false)
  assert.equal(
    getProductStartingPrice(publishedProduct, 'india'),
    9900
  )
  assert.equal(
    getProductStartingPrice(publishedProduct, 'usa'),
    19900
  )
  assert.ok(storeProducts
    .filter((product) => !['career', 'invitations', 'gaming', 'creator-kits'].includes(product.categoryId))
    .every((product) => product.status === PRODUCT_STATUS.DRAFT))
  assert.ok(storeProducts
    .filter((product) => product.categoryId === 'gaming')
    .every((product) => [
      PRODUCT_STATUS.ACTIVE,
      PRODUCT_STATUS.COMING_SOON,
      PRODUCT_STATUS.DRAFT
    ].includes(product.status)))
  assert.deepEqual(
    storeProducts.filter((product) => product.categoryId === 'career')
      .map((product) => product.slug),
    [
      'fresher-resume',
      'complete-career-package',
      'linkedin-profile-services',
      'resume-review-update-services'
    ]
  )
})

test('searches country and service names, filters available markets, and sorts unpriced offers last', () => {
  const product = storeProducts.find(
    (item) => item.slug === 'fresher-resume'
  )

  assert.equal(
    getStoreProducts({
      category: 'career',
      search: 'Germany'
    }).length,
    4
  )
  assert.equal(
    getStoreProducts({
      category: 'career',
      countryCode: 'usa'
    }).length,
    3
  )

  const products = [
    {
      ...product,
      slug: 'priced',
      packages: [{
        id: 'priced-package',
        status: PRODUCT_STATUS.ACTIVE,
        availability: 'available',
        price: 250
      }]
    },
    {
      ...product,
      slug: 'contact',
      packages: [{
        id: 'contact-package',
        status: PRODUCT_STATUS.ACTIVE,
        availability: 'contact',
        price: null
      }]
    }
  ]

  assert.deepEqual(
    getStoreProducts({ products, category: 'career', sort: 'price-low' })
      .map((item) => item.slug),
    ['priced', 'contact']
  )
})

test('keeps proposed marketplace families draft and exposes category configuration definitions', () => {
  assert.equal(MARKETPLACE_CATEGORIES.length, 8)
  const drafts = createDraftMarketplaceProducts()

  assert.equal(drafts.length, 66)
  assert.ok(drafts.every((product) =>
    product.status === PRODUCT_STATUS.DRAFT &&
    product.packages.length === 0 &&
    product.configurationOptions.length > 0
  ))
  assert.equal(
    getStoreProducts({
      category: 'source-code',
      search: 'Python'
    }).length,
    0
  )
})

test('exposes one distinct thumbnail plus ten non-purchasable Creator Kit services', () => {
  const creatorThumbnail = storeProducts.find((product) => product.id === 'creator-youtube-thumbnail')
  const creatorProducts = storeProducts.filter((product) =>
    product.categoryId === 'creator-kits' &&
    product.status === PRODUCT_STATUS.COMING_SOON
  )
  const existingDrafts = storeProducts.filter((product) =>
    product.categoryId === 'creator-kits' &&
    product.status === PRODUCT_STATUS.DRAFT
  )
  const creatorListings = getStoreProducts({ category: 'creator-kits' })
  const thumbnailListing = creatorListings.find((product) => product.id === creatorThumbnail.id)

  assert.equal(creatorProducts.length, 10)
  assert.equal(getCategoryAvailability('creator-kits'), 'contact')
  assert.equal(creatorThumbnail.priceApproval, 'approved')
  assert.equal(thumbnailListing.name, 'YouTube Thumbnail')
  assert.equal(thumbnailListing.id, creatorThumbnail.id)
  assert.equal(thumbnailListing.packages[0].price, 49)
  assert.equal(creatorListings.length, 11)
  assert.equal(existingDrafts.length, 8)
  assert.ok(creatorProducts.every((product) =>
    product.status === PRODUCT_STATUS.COMING_SOON &&
    product.packages.length === 0 &&
    product.configurationFields.length > 0 &&
    product.artworkPath?.startsWith('/Images/creator-covers/')
  ))
})

test('configuration pricing uses paise, quantity, add-ons and approved discounts only', () => {
  const breakdown = getConfigurationPriceBreakdown({
    basePrice: 100,
    packagePrice: 99,
    addOns: [{ price: 10 }, { price: 5 }],
    quantity: 2,
    discounts: [
      { approved: true, price: 4 },
      { approved: false, price: 50 }
    ]
  })

  assert.equal(breakdown.basePaise, 22800)
  assert.equal(breakdown.discountPaise, 800)
  assert.equal(breakdown.subtotalPaise, 22000)
  assert.equal(breakdown.taxPaise, 0)
  assert.equal(breakdown.totalPaise, 22000)
  assert.equal(getConfigurationPriceBreakdown({}).subtotalPaise, null)
})
