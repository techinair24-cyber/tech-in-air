function sumAirBusinessApkDownloads(releases) {
  if (!Array.isArray(releases)) return 0

  return releases.reduce((total, release) => {
    if (!Array.isArray(release?.assets)) return total
    const asset = release.assets.find((item) => item?.name === 'Air-Business.apk')
    return total + (Number.isInteger(asset?.download_count) && asset.download_count >= 0
      ? asset.download_count
      : 0)
  }, 0)
}

module.exports = { sumAirBusinessApkDownloads }
