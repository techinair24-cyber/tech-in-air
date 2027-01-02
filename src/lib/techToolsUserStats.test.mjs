import test from 'node:test'
import assert from 'node:assert/strict'
import { formatTechToolsUserCount } from './techToolsUserStatsCore.mjs'

test('formats available Tech Tools user counts with Indian separators', () => {
  assert.equal(formatTechToolsUserCount(1250), '1,250')
  assert.equal(formatTechToolsUserCount(100000), '1,00,000')
})

test('rejects unavailable and invalid Tech Tools counts', () => {
  assert.equal(formatTechToolsUserCount(null), null)
  assert.equal(formatTechToolsUserCount(-1), null)
  assert.equal(formatTechToolsUserCount(12.5), null)
})
