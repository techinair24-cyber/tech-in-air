const test = require('node:test')
const assert = require('node:assert/strict')
const { sumAirBusinessApkDownloads } = require('./airBusinessDownloadsCore.cjs')

test('sums Air-Business.apk downloads across paginated release sets', () => {
  const releases = [
    { assets: [{ name: 'Air-Business.apk', download_count: 3 }] },
    { assets: [{ name: 'README.txt', download_count: 500 }, { name: 'Air-Business.apk', download_count: 122 }] },
  ]
  assert.equal(sumAirBusinessApkDownloads(releases), 125)
})

test('ignores malformed release assets and unrelated APK files', () => {
  const releases = [
    { assets: [{ name: 'Other.apk', download_count: 999 }, { name: 'Air-Business.apk', download_count: -1 }] },
    { assets: null },
  ]
  assert.equal(sumAirBusinessApkDownloads(releases), 0)
})
