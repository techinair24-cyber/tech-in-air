import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { digitalInvitationProducts } from './digitalInvitations.js'

function artworkWithoutCopy(source) {
  const svg = decodeURIComponent(source.slice(source.indexOf(',') + 1))
  return svg
    .replace(/aria-label="[^"]*"/g, '')
    .replace(/<text\b[^>]*>[\s\S]*?<\/text>/g, '')
    .replace(/(?:fill|stroke|opacity)="[^"]*"/g, '')
}

test('all 45 static invitation products have three distinct fictional occasion previews', () => {
  const staticProducts = digitalInvitationProducts.filter((product) => product.invitationFormat === 'static')
  assert.equal(digitalInvitationProducts.length, 46)
  assert.equal(staticProducts.length, 45)
  assert.equal(digitalInvitationProducts.filter((product) => product.priceApproval === 'approved').length, 46)
  assert.equal(digitalInvitationProducts.filter((product) => product.priceApproval === 'proposed').length, 0)

  const allSamples = staticProducts.flatMap((product) => {
    assert.equal(product.images.length, 3, product.id)
    assert.equal(new Set(product.images.map((image) => image.src)).size, 3, product.id)
    for (const image of product.images) {
      const svg = decodeURIComponent(image.src.slice(image.src.indexOf(',') + 1))
      assert.match(svg, /FICTIONAL SAMPLE PREVIEW/, `${product.id} ${image.id}`)
      assert.match(svg, new RegExp(product.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), product.id)
    }
    return product.images.map((image) => image.src)
  })
  assert.equal(new Set(allSamples).size, 135)
  assert.equal(new Set(allSamples.map(artworkWithoutCopy)).size, 135)
})

test('animated invitation has three actual playable MP4 sample assets', async () => {
  const videoProduct = digitalInvitationProducts.find((product) => product.invitationFormat === 'animated')
  assert.ok(videoProduct)
  assert.equal(videoProduct.images.length, 3)
  for (const image of videoProduct.images) {
    assert.equal(typeof image.videoSrc, 'string')
    const path = new URL(`../../public${image.videoSrc}`, import.meta.url)
    const video = await readFile(path)
    assert.ok(video.byteLength > 5000)
    assert.equal(video.subarray(4, 8).toString('ascii'), 'ftyp')
  }
})
