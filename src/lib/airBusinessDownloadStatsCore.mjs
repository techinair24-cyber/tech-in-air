export function formatIndianDownloadCount(count) {
  const safeCount = Number.isFinite(Number(count)) ? Math.max(0, Math.trunc(Number(count))) : 0
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(safeCount)
}

export function getDownloadLabel(count) {
  return Number(count) === 1 ? 'Total Download' : 'Total Downloads'
}

export function sumAirBusinessApkDownloads(releases) {
  if (!Array.isArray(releases)) return 0

  return releases.reduce((total, release) => {
    if (!Array.isArray(release?.assets)) return total
    const asset = release.assets.find((item) => item?.name === 'Air-Business.apk')
    return total + (Number.isInteger(asset?.download_count) && asset.download_count >= 0
      ? asset.download_count
      : 0)
  }, 0)
}
