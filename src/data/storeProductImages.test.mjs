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
  assert.equal(Object.keys(INVITATION_PRODUCT_COVER_IMAGES).length, 46)
  assert.equal(Object.keys(GAMING_PRODUCT_COVER_IMAGES).length, 21)
  assert.equal(Object.keys(STORE_PRODUCT_COVER_IMAGES).length, 82)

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

  for (const imagePath of paths.filter((path) => !path.startsWith('/Images/creator-covers/'))) {
    const image = await readFile(new URL(`../../Public${imagePath}`, import.meta.url))
    assert.ok(image.byteLength > 5000, imagePath)
    assert.equal(image.subarray(0, 4).toString('ascii'), 'RIFF', imagePath)
    assert.equal(image.subarray(8, 12).toString('ascii'), 'WEBP', imagePath)
  }
  for (const product of mappedProducts) {
    assert.equal(getStoreProductCover(product), STORE_PRODUCT_COVER_IMAGES[product.id], product.id)
  }
})

test('all invitation and Gaming products have manually created covers', () => {
  const missingInvitations = digitalInvitationProducts.filter(
    (product) => !STORE_PRODUCT_COVER_IMAGES[product.id]
  )
  const missingGamingProducts = [...ACTIVE_GAMING_PRODUCTS, ...DRAFT_GAMING_PRODUCTS].filter(
    (product) => !STORE_PRODUCT_COVER_IMAGES[product.id]
  )

  assert.deepEqual(missingInvitations, [])
  assert.deepEqual(missingGamingProducts, [])
  assert.equal(getStoreProductCover({ id: 'unmapped-product' }), null)
})
