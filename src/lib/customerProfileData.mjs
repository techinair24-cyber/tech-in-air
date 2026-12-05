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
