export function getStoreEntryKey(entry) {
  return JSON.stringify([
    entry.productSlug,
    entry.packageId,
    entry.countryCode,
    entry.resumeTypeId || null,
    entry.sectorId || null,
    entry.industryId || null,
    entry.jobRoleId || null,
    entry.otherJobRole || null,
    entry.experienceLevelId || null,
    [...(entry.addOnIds || [])].sort(),
    entry.pricingConfigId || null,
    entry.configuration ? Object.keys(entry.configuration).sort().reduce(
      (normalized, key) => {
        const value = entry.configuration[key]
        normalized[key] = Array.isArray(value)
          ? [...value].sort()
          : value
        return normalized
      },
      {}
    ) : null,
    entry.quantity && Number.isSafeInteger(entry.quantity) && entry.quantity > 0
      ? entry.quantity
      : 1
  ])
}

export function createStoreCartEntry(
  product,
  packageId,
  countryCode,
  configuration = {},
  pricingConfigId = null
) {
  const packageOption = product?.packages?.find((item) => item.id === packageId)
  const normalizedCountry = countryCode || packageOption?.countryCode || null

  return {
    productSlug: product?.slug || '',
    packageId: packageId || null,
    countryCode: normalizedCountry,
    resumeTypeId: configuration.resumeTypeId || null,
    sectorId: configuration.sectorId || null,
    industryId: configuration.industryId || null,
    jobRoleId: configuration.jobRoleId || null,
    otherJobRole: configuration.otherJobRole || null,
    experienceLevelId: configuration.experienceLevelId || null,
    addOnIds: Array.isArray(configuration.addOnIds) ? configuration.addOnIds : [],
    pricingConfigId: pricingConfigId ||
      configuration.pricingConfigId ||
      (packageId ? `${packageId}:${normalizedCountry || 'none'}` : null),
    configuration: configuration.configuration &&
      typeof configuration.configuration === 'object' &&
      !Array.isArray(configuration.configuration)
      ? configuration.configuration
      : {},
    quantity: Number.isSafeInteger(configuration.quantity) &&
      configuration.quantity > 0
      ? configuration.quantity
      : 1
  }
}

export function addStoreCartEntry(entries, entry) {
  const entryKey = getStoreEntryKey(entry)
  return entries.some((item) => getStoreEntryKey(item) === entryKey)
    ? entries
    : [...entries, entry]
}

export function replaceStoreCartEntry(entries, originalEntry, replacement) {
  const originalKey = getStoreEntryKey(originalEntry)
  const replacementKey = getStoreEntryKey(replacement)
  const remaining = entries.filter(
    (entry) => getStoreEntryKey(entry) !== originalKey
  )

  return remaining.some(
    (entry) => getStoreEntryKey(entry) === replacementKey
  )
    ? remaining
    : [...remaining, replacement]
}
