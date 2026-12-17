import assert from 'node:assert/strict'
import test from 'node:test'
import {
  COMING_SOON_CREATOR_KIT_PRODUCTS,
  SOCIAL_MEDIA_CREATOR_SERVICES
} from './socialMediaCreatorKits.js'
import { getStoreProductForCategory, getStoreProducts } from './storeProducts.js'
import {
  GAMING_GALLERY_ARTWORK_REQUIREMENTS
} from './gamingAssets.js'

test('Creator Kit category contains a distinct approved thumbnail and ten unpurchasable services', () => {
  const creatorProducts = getStoreProducts({ category: 'creator-kits' })
  assert.equal(SOCIAL_MEDIA_CREATOR_SERVICES.length, 11)
  assert.equal(COMING_SOON_CREATOR_KIT_PRODUCTS.length, 11)
  assert.equal(creatorProducts.length, 11)

  const thumbnail = creatorProducts.find((product) => product.id === 'creator-youtube-thumbnail')
  assert.equal(thumbnail.name, 'YouTube Thumbnail')
  assert.equal(thumbnail.packages[0].price, 49)
  assert.equal(thumbnail.priceApproval, 'approved')

  for (const product of COMING_SOON_CREATOR_KIT_PRODUCTS.filter((item) => item.status === 'coming-soon')) {
    assert.equal(product.status, 'coming-soon', product.id)
    assert.equal(product.basePrice, null, product.id)
    assert.deepEqual(product.packages, [], product.id)
    assert.match(product.artworkPath, /^\/Images\/creator-covers\/.+\.webp$/, product.id)
  }
})

test('Creator Kit metadata includes required output dimensions and post formats', () => {
  const byId = new Map(SOCIAL_MEDIA_CREATOR_SERVICES.map((service) => [service.id, service]))
  assert.equal(byId.get('creator-youtube-thumbnail').outputDimension, '1280 × 720')
  assert.equal(byId.get('creator-instagram-reel-cover').outputDimension, '1080 × 1920')
  assert.equal(byId.get('creator-instagram-post-design').outputDimension, '1080 × 1080 or 1080 × 1350')
  assert.deepEqual(
    byId.get('creator-instagram-post-design').product.configurationFields.at(-1).options,
    ['Square · 1080 × 1080', 'Portrait · 1080 × 1350']
  )
  assert.equal(byId.get('creator-youtube-channel-banner').outputDimension, '2560 × 1440')
  assert.equal(byId.get('creator-social-media-profile-logo').outputDimension, '1080 × 1080')
  assert.equal(byId.get('creator-instagram-story-design').outputDimension, '1080 × 1920')
})

test('Gaming gallery artwork folder records the requested distinct original styles', () => {
  assert.deepEqual(
    GAMING_GALLERY_ARTWORK_REQUIREMENTS.map(({ styleId }) => styleId),
    [
      'battle-royale', 'open-world', 'racing', 'horror', 'survival', 'action',
      'esports', 'live-stream', 'giveaway', 'cinematic', 'neon-gaming',
      'professional-creator'
    ]
  )
  assert.ok(GAMING_GALLERY_ARTWORK_REQUIREMENTS.every(({ path }) =>
    path.startsWith('/Images/gaming-gallery-artwork/') && path.endsWith('.webp')
  ))
})
