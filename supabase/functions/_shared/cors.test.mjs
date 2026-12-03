import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getCorsHeaders,
  getStoreCheckoutAllowedOrigins,
  isCorsOriginAllowed,
  parseCorsAllowedOrigins,
} from './cors.mjs'

const adminOrigin = 'https://tech-in-air-admin-mdw5.vercel.app'
const customerOrigin = 'https://tech-in-air.vercel.app'

test('admin CORS reflects only explicitly configured secure origins', () => {
  const allowed = parseCorsAllowedOrigins(`${adminOrigin},http://localhost:5173`)
  const headers = getCorsHeaders(adminOrigin, allowed)

  assert.equal(isCorsOriginAllowed(adminOrigin, allowed), true)
  assert.equal(headers['Access-Control-Allow-Origin'], adminOrigin)
  assert.equal(headers['Access-Control-Allow-Methods'], 'POST, OPTIONS')
  assert.equal(headers.Vary, 'Origin')
  assert.equal(isCorsOriginAllowed('https://unlisted.example', allowed), false)
  assert.equal('Access-Control-Allow-Origin' in getCorsHeaders('https://unlisted.example', allowed), false)
  assert.equal(isCorsOriginAllowed(null, allowed), true)
  assert.equal('Access-Control-Allow-Origin' in getCorsHeaders(null, allowed), false)
  assert.throws(() => parseCorsAllowedOrigins('*'))
  assert.throws(() => parseCorsAllowedOrigins('http://untrusted.example'))
  assert.throws(() => parseCorsAllowedOrigins(`${adminOrigin}/path`))
})

test('review CORS preserves public customer and authenticated admin origins', () => {
  const allowed = parseCorsAllowedOrigins(`${customerOrigin},${adminOrigin}`)

  assert.equal(isCorsOriginAllowed(customerOrigin, allowed), true)
  assert.equal(getCorsHeaders(customerOrigin, allowed)['Access-Control-Allow-Origin'], customerOrigin)
  assert.equal(isCorsOriginAllowed(adminOrigin, allowed), true)
  assert.equal(getCorsHeaders(adminOrigin, allowed)['Access-Control-Allow-Origin'], adminOrigin)
  assert.equal(isCorsOriginAllowed('https://unlisted.example', allowed), false)
  assert.equal('Access-Control-Allow-Credentials' in getCorsHeaders(customerOrigin, allowed), false)
})

test('Store checkout CORS defaults to production only and requires explicit local origins', () => {
  const production = getStoreCheckoutAllowedOrigins()
  assert.equal(isCorsOriginAllowed(customerOrigin, production), true)
  assert.equal(isCorsOriginAllowed('http://localhost:5173', production), false)
  assert.equal(isCorsOriginAllowed('http://127.0.0.1:5174', production), false)

  const testOrigins = getStoreCheckoutAllowedOrigins(
    `${customerOrigin},http://localhost:5173,http://localhost:5174`,
  )
  assert.equal(isCorsOriginAllowed('http://localhost:5173', testOrigins), true)
  assert.equal(isCorsOriginAllowed('http://localhost:5174', testOrigins), true)
  assert.equal(isCorsOriginAllowed('https://unlisted.example', testOrigins), false)
})
