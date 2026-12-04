import test from 'node:test'
import assert from 'node:assert/strict'
import { getAuthRedirectUrl, PRODUCTION_SITE_URL } from './authRedirects.mjs'

test('authentication redirects use the production callback URLs outside local development', () => {
  assert.equal(
    getAuthRedirectUrl('/verify-email', 'https://preview-tech-in-air.vercel.app'),
    `${PRODUCTION_SITE_URL}/verify-email`
  )
  assert.equal(
    getAuthRedirectUrl('/reset-password', 'https://tech-in-air.vercel.app'),
    `${PRODUCTION_SITE_URL}/reset-password`
  )
})

test('authentication redirects preserve the local development origin', () => {
  assert.equal(
    getAuthRedirectUrl('/verify-email', 'http://localhost:5173'),
    'http://localhost:5173/verify-email'
  )
})

test('authentication redirects reject non-internal paths', () => {
  assert.throws(() => getAuthRedirectUrl('//example.com', 'https://tech-in-air.vercel.app'))
})
