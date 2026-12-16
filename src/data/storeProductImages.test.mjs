import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import {
  ACTIVE_GAMING_PRODUCTS,
  DRAFT_GAMING_PRODUCTS
} from './gamingAssets.js'
import { digitalInvitationProducts } from './digitalInvitations.js'
import {
  CAREER_PRODUCT_COVER_IMAGES,
  GAMING_PRODUCT_COVER_IMAGES,
  getStoreProductCover,
  getStoreProductCoverAlternates,
  INVITATION_PRODUCT_COVER_IMAGES,
  STORE_PRODUCT_COVER_IMAGES
} from './storeProductImages.js'
import { storeProducts } from './storeProducts.js'

test('manual cover mapping covers all available product images without reusing a file', async () => {
  assert.equal(Object.keys(CAREER_PRODUCT_COVER_IMAGES).length, 4)
  assert.equal(Object.keys(INVITATION_PRODUCT_COVER_IMAGES).length, 44)
  assert.equal(Object.keys(GAMING_PRODUCT_COVER_IMAGES).length, 13)
  assert.equal(Object.keys(STORE_PRODUCT_COVER_IMAGES).length, 61)

  const mappedProducts = [
    ...storeProducts.filter((product) => STORE_PRODUCT_COVER_IMAGES[product.id]),
    ...digitalInvitationProducts.filter((product) => STORE_PRODUCT_COVER_IMAGES[product.id]),
    ...ACTIVE_GAMING_PRODUCTS.filter((product) => STORE_PRODUCT_COVER_IMAGES[product.id]),
    ...DRAFT_GAMING_PRODUCTS.filter((product) => STORE_PRODUCT_COVER_IMAGES[product.id])
  ]
  const paths = [
    ...Object.values(STORE_PRODUCT_COVER_IMAGES),
    ...Object.values({
      'gaming-youtube-banner': getStoreProductCoverAlternates({ id: 'gaming-youtube-banner' })[0],
      'gaming-stream-overlay': getStoreProductCoverAlternates({ id: 'gaming-stream-overlay' })[0],
      'gaming-starting-soon-screen': getStoreProductCoverAlternates({ id: 'gaming-starting-soon-screen' })[0]
    })
  ]

  assert.equal(new Set(paths).size, paths.length)
  for (const imagePath of paths) {
    const image = await readFile(new URL(`../../Public${imagePath}`, import.meta.url))
    assert.ok(image.byteLength > 5000, imagePath)
    assert.equal(image.subarray(0, 4).toString('ascii'), 'RIFF', imagePath)
    assert.equal(image.subarray(8, 12).toString('ascii'), 'WEBP', imagePath)
  }
  for (const product of mappedProducts) {
    assert.equal(getStoreProductCover(product), STORE_PRODUCT_COVER_IMAGES[product.id], product.id)
  }
})

test('products without a manually created cover keep their existing cover', () => {
  const missingInvitationIds = ['invitation-dinner-party', 'invitation-achievement-celebration']
  const missingGamingIds = [
    'gaming-giveaway-poster',
    'gaming-tournament-poster',
    'gaming-social-media-poster',
    'gaming-complete-branding-pack'
  ]
  const missingInvitations = digitalInvitationProducts.filter(
    (product) => !STORE_PRODUCT_COVER_IMAGES[product.id]
  )
  const missingGamingProducts = [...ACTIVE_GAMING_PRODUCTS, ...DRAFT_GAMING_PRODUCTS].filter(
    (product) => !STORE_PRODUCT_COVER_IMAGES[product.id]
  )

  assert.deepEqual(missingInvitations.map((product) => product.id), missingInvitationIds)
  assert.deepEqual(missingGamingProducts.map((product) => product.id), missingGamingIds)
  for (const product of [...missingInvitations, ...missingGamingProducts]) {
    assert.ok(product.thumbnail)
    assert.equal(getStoreProductCover(product), product.thumbnail, product.id)
  }
  assert.equal(getStoreProductCover({ id: 'unmapped-product' }), null)
})
