import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatIndianDownloadCount,
  getDownloadLabel,
  sumAirBusinessApkDownloads,
} from './airBusinessDownloadStatsCore.mjs'

test('formats exact download counts with Indian separators', () => {
  assert.equal(formatIndianDownloadCount(3), '3')
  assert.equal(formatIndianDownloadCount(125), '125')
  assert.equal(formatIndianDownloadCount(1250), '1,250')
  assert.equal(formatIndianDownloadCount(10000), '10,000')
  assert.equal(formatIndianDownloadCount(100000), '1,00,000')
})

test('uses singular and plural download labels', () => {
  assert.equal(getDownloadLabel(1), 'Total Download')
  assert.equal(getDownloadLabel(0), 'Total Downloads')
  assert.equal(getDownloadLabel(125), 'Total Downloads')
})

test('sums only Air-Business.apk assets across releases', () => {
  const releases = [
    { assets: [{ name: 'other.apk', download_count: 999 }, { name: 'Air-Business.apk', download_count: 3 }] },
    { assets: [{ name: 'Air-Business.apk', download_count: 122 }] },
  ]
  assert.equal(sumAirBusinessApkDownloads(releases), 125)
})
