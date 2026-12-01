export const STORE_TAX_RATE = 0.18
export const STORE_TAX_ENABLED = false

export function toStorePaise(amount) {
  if (
    amount === null ||
    amount === undefined ||
    amount === ''
  ) {
    return null
  }

  const value = String(amount).trim()
  const match = value.match(/^(\d+)(?:\.(\d{1,2}))?$/)

  if (!match) return null

  const rupees = Number(match[1])
  const paise = Number((match[2] || '').padEnd(2, '0'))

  if (!Number.isSafeInteger(rupees)) return null

  const total = rupees * 100 + paise

  return Number.isSafeInteger(total) ? total : null
}

export function formatStorePrice(amount) {
  const paise = toStorePaise(amount)

  if (paise === null) return 'Contact for pricing'

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0
  }).format(paise / 100)
}

export function getPriceBreakdown(
  priceSource,
  {
    taxEnabled = STORE_TAX_ENABLED,
    taxRate = STORE_TAX_RATE
  } = {}
) {
  const basePaise = toStorePaise(priceSource?.price)
  const salePaise = toStorePaise(priceSource?.salePrice)
  const hasValidSale =
    basePaise !== null &&
    salePaise !== null &&
    salePaise < basePaise

  const subtotalPaise =
    basePaise === null
      ? null
      : hasValidSale
        ? salePaise
        : basePaise

  const discountPaise =
    subtotalPaise === null
      ? null
      : basePaise - subtotalPaise

  const taxRateBasisPoints =
    Number.isFinite(taxRate) && taxRate >= 0
      ? Math.round(taxRate * 10000)
      : null

  const taxPaise =
    subtotalPaise === null || taxRateBasisPoints === null
      ? null
      : taxEnabled
        ? Math.round(
            (subtotalPaise * taxRateBasisPoints) / 10000
          )
        : 0

  return {
    basePaise,
    discountPaise,
    subtotalPaise,
    taxPaise,
    totalPaise:
      subtotalPaise === null || taxPaise === null
        ? null
        : subtotalPaise + taxPaise,
    hasDiscount: hasValidSale
  }
}

export function getCartPriceBreakdown(
  lines,
  options = {}
) {
  const totals = {
    basePaise: 0,
    discountPaise: 0,
    subtotalPaise: 0,
    taxPaise: 0,
    totalPaise: 0
  }

  for (const line of lines) {
    const breakdown = getPriceBreakdown(
      line.selectedPackage,
      options
    )

    if (breakdown.totalPaise === null) continue

    totals.basePaise += breakdown.basePaise
    totals.discountPaise += breakdown.discountPaise
    totals.subtotalPaise += breakdown.subtotalPaise
    totals.taxPaise += breakdown.taxPaise
    totals.totalPaise += breakdown.totalPaise
  }

  return totals
}

export function getConfigurationPriceBreakdown({
  basePrice,
  packagePrice,
  addOns = [],
  quantity = 1,
  discounts = []
} = {}) {
  const normalizedQuantity =
    Number.isSafeInteger(quantity) && quantity > 0 ? quantity : 1
  const basePaise = toStorePaise(basePrice)
  const packagePaise = toStorePaise(packagePrice)
  const addOnPaise = addOns.reduce((total, addOn) => {
    const pricePaise = toStorePaise(addOn?.price)
    return pricePaise === null ? total : total + pricePaise
  }, 0)
  const startingPaise =
    packagePaise !== null
      ? packagePaise
      : basePaise

  if (startingPaise === null) {
    return {
      basePaise: null,
      discountPaise: null,
      subtotalPaise: null,
      taxPaise: null,
      totalPaise: null,
      quantity: normalizedQuantity,
      hasDiscount: false
    }
  }

  const approvedDiscountPaise = discounts.reduce((total, discount) => {
    if (discount?.approved !== true) return total
    const discountPaise = toStorePaise(discount?.price)
    return discountPaise === null ? total : total + discountPaise
  }, 0)
  const subtotalPaise =
    Math.max(0, (startingPaise + addOnPaise - approvedDiscountPaise) *
      normalizedQuantity)

  return {
    basePaise: (startingPaise + addOnPaise) * normalizedQuantity,
    discountPaise: approvedDiscountPaise * normalizedQuantity,
    subtotalPaise,
    taxPaise: STORE_TAX_ENABLED ? 0 : 0,
    totalPaise: subtotalPaise,
    quantity: normalizedQuantity,
    hasDiscount: approvedDiscountPaise > 0
  }
}

export function formatStorePaise(paise) {
  if (!Number.isSafeInteger(paise) || paise < 0) {
    return 'Contact for pricing'
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
    minimumFractionDigits: 0
  }).format(paise / 100)
}
