import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('StoreProvider initializes empty, legacy and configured storage and exposes cart editing', async (t) => {
  const storage = new Map()
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value)
    }
  })

  const server = await createServer({
    root: process.cwd(),
    server: { middlewareMode: true },
    appType: 'custom'
  })

  try {
    const { StoreProvider, useStore } = await server.ssrLoadModule(
      '/src/context/StoreContext.jsx'
    )

    function readProviderValue() {
      let value
      function Probe() {
        value = useStore()
        return null
      }

      renderToStaticMarkup(
        React.createElement(
          StoreProvider,
          null,
          React.createElement(Probe)
        )
      )
      return value
    }

    await t.test('starts with empty storage and provides callable methods', () => {
      const store = readProviderValue()

      assert.deepEqual(store.cart, [])
      assert.deepEqual(store.wishlist, [])
      assert.equal(typeof store.updateCartEntry, 'function')
      assert.equal(typeof store.addToCart, 'function')
    })

    await t.test('normalizes legacy and configured entries while discarding malformed values', async () => {
      storage.set('tech-in-air-store-cart-v1', JSON.stringify([
        {
          productSlug: 'fresher-resume',
          packageId: 'india-basic-resume',
          countryCode: 'india'
        },
        {
          productSlug: 'fresher-resume',
          packageId: 'india-basic-resume',
          countryCode: 'india',
          sectorId: 'it-technology',
          industryId: 'software-it',
          jobRoleId: 'software-it-software-developer',
          experienceLevelId: 'graduate-fresher',
          addOnIds: ['cover-letter'],
          pricingConfigId: 'india-basic-resume:india'
        },
        {
          productSlug: 'fresher-resume',
          experienceLevelId: 'career-restart'
        },
        {
          productSlug: 'fresher-resume',
          resumeTypeId: 'professional'
        },
        {
          productSlug: 'linkedin-profile-services',
          packageId: 'india-linkedin-optimization',
          countryCode: 'india',
          customerRequirements: 'Emphasize product strategy experience.',
          customerDocuments: [{
            clientUploadId: '123e4567-e89b-42d3-a456-426614174002',
            productId: 'career-linkedin-profile-services',
            fileName: 'profile.pdf',
            fileSizeBytes: 1024,
            contentType: 'application/pdf',
            contentSha256: 'a'.repeat(64),
            file: { content: 'must not persist' },
            storagePath: 'private/bucket/path'
          }],
          configuration: {
            careerServiceType: 'linkedin',
            linkedinServiceOption: 'optimization',
            deliverySpeed: 'priority'
          }
        },
        null,
        { invalid: true }
      ]))
      storage.set('tech-in-air-store-wishlist-v1', JSON.stringify([
        'fresher-resume',
        {
          productSlug: 'fresher-resume',
          packageId: 'retired-package',
          experienceLevelId: 'diploma-fresher'
        },
        {
          productSlug: 'fresher-resume',
          packageId: 'india-basic-resume',
          resumeTypeId: 'professional'
        },
        { invalid: true },
        'test-temporary'
      ]))

      const store = readProviderValue()

      assert.equal(store.cart.length, 5)
      assert.equal(store.cart[0].sectorId, null)
      assert.equal(store.cart[0].resumeTypeId, null)
      assert.equal(store.cart[1].jobRoleId, 'software-it-software-developer')
      assert.equal(store.cart[1].resumeTypeId, 'fresher')
      assert.deepEqual(store.cart[1].addOnIds, ['cover-letter'])
      assert.equal(store.cart[2].resumeTypeId, 'professional')
      assert.equal(store.cart[3].resumeTypeId, 'professional')
      assert.deepEqual(store.cart[4].configuration, {
        careerServiceType: 'linkedin',
        linkedinServiceOption: 'optimization',
        deliverySpeed: 'priority'
      })
      assert.equal(store.wishlist.length, 3)
      assert.equal(store.wishlist[0].productSlug, 'fresher-resume')
      assert.equal(store.wishlist[0].resumeTypeId, null)
      assert.equal(store.wishlist[1].packageId, 'retired-package')
      assert.equal(store.wishlist[1].resumeTypeId, 'fresher')
      assert.equal(store.wishlist[2].resumeTypeId, 'professional')

      const { storeProducts } = await server.ssrLoadModule(
        '/src/data/storeProducts.js'
      )
      const pricedEntries = store.getCartProducts(storeProducts)
      assert.equal(pricedEntries.length, 2)
      assert.equal(
        pricedEntries.find((item) => item.slug === 'linkedin-profile-services')
          .careerPricing.totalPaise,
        29800
      )
      const linkedinItem = pricedEntries.find(
        (item) => item.slug === 'linkedin-profile-services'
      )
      assert.equal(linkedinItem.customerRequirements, 'Emphasize product strategy experience.')
      assert.deepEqual(linkedinItem.customerDocuments.map((document) => document.fileName), ['profile.pdf'])
      assert.equal(
        store.getCartDocumentFileRecord('123e4567-e89b-42d3-a456-426614174002'),
        null
      )
      assert.equal(JSON.stringify(linkedinItem.cartEntry).includes('must not persist'), false)
      assert.equal(JSON.stringify(linkedinItem.cartEntry).includes('private/bucket/path'), false)
    })
  } finally {
    await server.close()
    if (originalStorage) {
      Object.defineProperty(globalThis, 'localStorage', originalStorage)
    } else {
      delete globalThis.localStorage
    }
  }
})
