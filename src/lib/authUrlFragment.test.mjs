import test from 'node:test'
import assert from 'node:assert/strict'
import { getPageAnchorFromHash } from './authUrlFragment.mjs'

test('ignores Supabase authentication token and error fragments', () => {
  assert.equal(
    getPageAnchorFromHash(
      '#access_token=private-token&refresh_token=private-refresh&token_type=bearer'
    ),
    null
  )
  assert.equal(
    getPageAnchorFromHash('#error=access_denied&error_description=Login+cancelled'),
    null
  )
  assert.equal(getPageAnchorFromHash('#code=authorization-code&state=auth-state'), null)
})

test('resolves ordinary page anchors without using them as selectors', () => {
  assert.equal(getPageAnchorFromHash('#customer-orders'), 'customer-orders')
  assert.equal(getPageAnchorFromHash('#section%20two'), 'section two')
  assert.equal(getPageAnchorFromHash('#'), null)
  assert.equal(getPageAnchorFromHash('#section%ZZ'), null)
})
