const customerServiceIds = new Set([
  'career-fresher-resume',
  'career-linkedin-profile-services',
  'career-resume-review-update-services'
])

function isSupportedCustomerDocumentProduct(productId) {
  return customerServiceIds.has(productId) ||
    (typeof productId === 'string' &&
      (/^invitation-[a-z0-9-]+$/.test(productId) ||
       /^gaming-[a-z0-9-]+$/.test(productId)))
}

const documentMimeTypes = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp'
])

const documentIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function normalizeStoreCustomerRequirements(value) {
  return typeof value === 'string' ? value.slice(0, 5000) : ''
}

export function normalizeStoreCustomerDocuments(value) {
  if (!Array.isArray(value)) return []

  return value
    .filter((document) =>
      document &&
      typeof document === 'object' &&
      !Array.isArray(document) &&
      documentIdPattern.test(document.clientUploadId || '') &&
      isSupportedCustomerDocumentProduct(document.productId) &&
      typeof document.fileName === 'string' &&
      document.fileName.length > 0 &&
      document.fileName.length <= 255 &&
      !/[\/\\\u0000-\u001f]/.test(document.fileName) &&
      Number.isSafeInteger(document.fileSizeBytes) &&
      document.fileSizeBytes > 0 &&
      document.fileSizeBytes <= 10 * 1024 * 1024 &&
      documentMimeTypes.has(document.contentType) &&
      (typeof document.contentSha256 === 'undefined' ||
        typeof document.contentSha256 === 'string' &&
        (document.contentSha256 === '' ||
          /^[0-9a-f]{64}$/.test(document.contentSha256)))
    )
    .slice(0, 5)
    .map((document) => ({
      clientUploadId: document.clientUploadId,
      productId: document.productId,
      fileName: document.fileName,
      fileSizeBytes: document.fileSizeBytes,
      contentType: document.contentType,
      contentSha256: document.contentSha256 || '',
      role: typeof document.role === 'string' &&
        ['customer-photo', 'reference-image'].includes(document.role)
        ? document.role
        : null
    }))
}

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
