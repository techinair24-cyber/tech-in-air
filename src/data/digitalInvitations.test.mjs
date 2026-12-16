import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { digitalInvitationProducts } from './digitalInvitations.js'
import { INVITATION_PRODUCT_COVER_IMAGES } from './storeProductImages.js'

test('all 45 static invitation products have ten distinct fictional occasion previews', async () => {
  const staticProducts = digitalInvitationProducts.filter((product) => product.invitationFormat === 'static')
  assert.equal(digitalInvitationProducts.length, 46)
  assert.equal(staticProducts.length, 45)
  assert.equal(digitalInvitationProducts.filter((product) => product.priceApproval === 'approved').length, 46)
  assert.equal(digitalInvitationProducts.filter((product) => product.priceApproval === 'proposed').length, 0)

  const allSamples = []
  for (const product of staticProducts) {
    assert.equal(product.images.length, 10, product.id)
    assert.equal(new Set(product.images.map((image) => image.src)).size, 10, product.id)
    for (const image of product.images) {
      assert.match(image.src, /^\/invitation-designs\/digital-[a-z0-9-]+\/[a-z0-9-]+\.webp$/, `${product.id} ${image.id}`)
      const path = new URL(`../../Public${image.src}`, import.meta.url)
      const artwork = await readFile(path)
      assert.ok(artwork.byteLength > 5000, `${product.id} ${image.id}`)
      allSamples.push(image.src)
    }
  }
  assert.equal(allSamples.length, 450)
  assert.equal(new Set(allSamples).size, 450)
})

test('animated invitation has ten actual playable MP4 sample assets', async () => {
  const videoProduct = digitalInvitationProducts.find((product) => product.invitationFormat === 'animated')
  assert.ok(videoProduct)
  assert.equal(videoProduct.images.length, 10)
  for (const image of videoProduct.images) {
    assert.equal(typeof image.videoSrc, 'string')
    const path = new URL(`../../Public${image.videoSrc}`, import.meta.url)
    const video = await readFile(path)
    assert.ok(video.byteLength > 5000)
    assert.equal(video.subarray(4, 8).toString('ascii'), 'ftyp')
  }
})

test('all 46 invitation products have production cover artwork', async () => {
  for (const product of digitalInvitationProducts) {
    assert.equal(typeof product.thumbnail, 'string')
    assert.match(product.thumbnail, /^\/(?:Images\/invitation-covers\/.+|invitation-covers\/.+)\.webp$/, product.id)
    const path = new URL(`../../Public${product.thumbnail}`, import.meta.url)
    const cover = await readFile(path)
    assert.ok(cover.byteLength > 5000, product.id)
  }
  assert.equal(Object.keys(INVITATION_PRODUCT_COVER_IMAGES).length, 46)
})

test('wedding styles cover the requested traditions and non-religious aesthetics', () => {
  const wedding = digitalInvitationProducts.find((product) => product.id === 'invitation-wedding-invitation')
  const styleIds = new Set(wedding.styleIds)
  for (const styleId of [
    'christian-traditional',
    'hindu-traditional',
    'muslim-traditional',
    'kerala-traditional',
    'royal-luxury',
    'minimalist',
    'floral',
    'pastel',
    'black-and-gold',
    'watercolor',
    'nature-inspired',
    'cinematic'
  ]) assert.ok(styleIds.has(styleId), styleId)

  const baptism = digitalInvitationProducts.find((product) => product.id === 'invitation-baptism-christening-invitation')
  assert.ok(baptism.styleIds.includes('christian-traditional'))
  assert.ok(!baptism.styleIds.includes('hindu-traditional'))
  assert.ok(!baptism.styleIds.includes('muslim-traditional'))
})
