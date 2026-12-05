export function formatBillingAddress(address) {
  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    return ''
  }

  return Object.keys(address).length > 0
    ? JSON.stringify(address, null, 2)
    : ''
}

export function parseBillingAddress(value) {
  if (!value.trim()) return {}

  let address
  try {
    address = JSON.parse(value)
  } catch {
    throw new Error('Billing address must be valid JSON.')
  }

  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    throw new Error('Billing address must be a JSON object.')
  }

  return address
}

const addressAliases = {
  addressLine1: ['addressLine1', 'line1', 'street', 'address'],
  addressLine2: ['addressLine2', 'line2'],
  city: ['city', 'town'],
  state: ['state', 'region', 'province'],
  postalCode: ['postalCode', 'postal_code', 'postcode', 'zip', 'pincode'],
  country: ['country', 'countryName']
}

export function getBillingAddressFields(address) {
  const saved = address && typeof address === 'object' && !Array.isArray(address)
    ? address
    : {}
  return Object.fromEntries(
    Object.entries(addressAliases).map(([field, aliases]) => {
      const value = aliases
        .map((key) => saved[key])
        .find((item) => typeof item === 'string')
      return [field, value || '']
    })
  )
}

export function updateBillingAddress(address, fields) {
  const result = address && typeof address === 'object' && !Array.isArray(address)
    ? { ...address }
    : {}
  for (const [field, aliases] of Object.entries(addressAliases)) {
    for (const alias of aliases) delete result[alias]
    const value = typeof fields?.[field] === 'string' ? fields[field].trim() : ''
    if (value) result[field] = value
  }
  return result
}

export function getCustomerInitials(name) {
  if (typeof name !== 'string') return ''
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0].toUpperCase())
    .join('')
}
