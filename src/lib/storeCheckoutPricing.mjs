import {
  getPublishedPackage,
  PRODUCT_STATUS,
  PRODUCT_TYPES,
  storeProducts
} from '../data/storeProducts.js'
import { getCareerConfigurationPricing } from '../data/careerServices.js'
import { toStorePaise } from './storePricing.js'

export const STORE_PRICING_VERSION = 'career-services-2026-12-01'

const allowedItemKeys = new Set([
  'productId',
  'productSlug',
  'packageId',
  'countryCode',
  'resumeTypeId',
  'sectorId',
  'industryId',
  'jobRoleId',
  'otherJobRole',
  'experienceLevelId',
  'addOnIds',
  'configuration',
  'quantity'
])

const allowedConfigurationKeys = new Set([
  'careerServiceType',
  'experienceBandId',
  'linkedinServiceOption',
  'serviceId',
  'sourceCountryCode',
  'targetCountryCode',
  'targetRole',
  'deliverySpeed',
  'additionalJobRole',
  'additionalCountryCode'
])

export class StoreCheckoutPricingError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'StoreCheckoutPricingError'
    this.code = code
  }
}

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function assertKnownKeys(value, allowedKeys, code) {
  if (Object.keys(value).some((key) => !allowedKeys.has(key))) {
    throw new StoreCheckoutPricingError(code, 'The product configuration is invalid.')
  }
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (!isRecord(value)) return value

  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonicalize(value[key])])
  )
}

function itemIdentity(item) {
  return JSON.stringify(canonicalize({
    productId: item.productId,
    productSlug: item.productSlug,
    packageId: item.packageId,
    countryCode: item.countryCode,
    resumeTypeId: item.resumeTypeId,
    sectorId: item.sectorId,
    industryId: item.industryId,
    jobRoleId: item.jobRoleId,
    otherJobRole: item.otherJobRole,
    experienceLevelId: item.experienceLevelId,
    addOnIds: [...item.addOnIds].sort(),
    configuration: item.configuration
  }))
}

function normalizeItem(rawItem, products) {
  if (!isRecord(rawItem)) {
    throw new StoreCheckoutPricingError('invalid_item', 'A checkout item is invalid.')
  }
  assertKnownKeys(rawItem, allowedItemKeys, 'invalid_item')

  const productId = typeof rawItem.productId === 'string' ? rawItem.productId : ''
  const productSlug = typeof rawItem.productSlug === 'string' ? rawItem.productSlug : ''
  const packageId = typeof rawItem.packageId === 'string' ? rawItem.packageId : ''
  const quantity = rawItem.quantity === undefined ? 1 : rawItem.quantity
  if (
    !productId ||
    productId.length > 200 ||
    !productSlug ||
    productSlug.length > 200 ||
    !packageId ||
    packageId.length > 200 ||
    quantity !== 1 ||
    (rawItem.countryCode !== undefined &&
      rawItem.countryCode !== null &&
      typeof rawItem.countryCode !== 'string')
  ) {
    throw new StoreCheckoutPricingError('invalid_item', 'A checkout item is invalid.')
  }

  const product = products.find((candidate) =>
    candidate.id === productId &&
    candidate.slug === productSlug
  )
  if (
    !product ||
    product.status !== PRODUCT_STATUS.ACTIVE ||
    product.categoryId !== 'career' ||
    product.type !== PRODUCT_TYPES.CUSTOM ||
    !['resume', 'complete', 'linkedin', 'updates'].includes(product.careerServiceType)
  ) {
    throw new StoreCheckoutPricingError('unavailable_product', 'This product is not available for checkout.')
  }

  const packageOption = getPublishedPackage(
    product,
    packageId,
    typeof rawItem.countryCode === 'string' ? rawItem.countryCode : null
  )
  if (!packageOption || packageOption.availability !== 'available') {
    throw new StoreCheckoutPricingError('unavailable_package', 'This package is not available for checkout.')
  }

  const configuration = rawItem.configuration === undefined
    ? {}
    : rawItem.configuration
  if (!isRecord(configuration)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The product configuration is invalid.')
  }
  assertKnownKeys(configuration, allowedConfigurationKeys, 'invalid_configuration')
  if (Object.values(configuration).some((value) =>
    value !== null && typeof value !== 'string'
  )) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The product configuration is invalid.')
  }

  const addOnIds = rawItem.addOnIds === undefined ? [] : rawItem.addOnIds
  if (
    !Array.isArray(addOnIds) ||
    addOnIds.length > 20 ||
    addOnIds.some((id) => typeof id !== 'string')
  ) {
    throw new StoreCheckoutPricingError('invalid_addons', 'The selected add-ons are invalid.')
  }

  const optionalString = (value) => {
    if (value !== undefined && value !== null && typeof value !== 'string') {
      throw new StoreCheckoutPricingError('invalid_configuration', 'The product configuration is invalid.')
    }
    return value || null
  }

  const normalized = {
    productId,
    productSlug,
    packageId,
    countryCode: typeof rawItem.countryCode === 'string'
      ? rawItem.countryCode
      : packageOption.countryCode || null,
    resumeTypeId: optionalString(rawItem.resumeTypeId),
    sectorId: optionalString(rawItem.sectorId),
    industryId: optionalString(rawItem.industryId),
    jobRoleId: optionalString(rawItem.jobRoleId),
    otherJobRole: optionalString(rawItem.otherJobRole),
    experienceLevelId: optionalString(rawItem.experienceLevelId),
    addOnIds: [...new Set(addOnIds)],
    configuration: { ...configuration },
    quantity: 1
  }

  const pricing = getCareerConfigurationPricing(product, normalized)
  if (!pricing || !Number.isSafeInteger(pricing.totalPaise) || pricing.totalPaise <= 0) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The product configuration is invalid.')
  }
  if (pricing.isProvisional) {
    throw new StoreCheckoutPricingError(
      'provisional_price',
      'This price is awaiting confirmation and is not available for online purchase.'
    )
  }

  const packagePricePaise = toStorePaise(packageOption.price)
  if (!Number.isSafeInteger(packagePricePaise) || packagePricePaise <= 0) {
    throw new StoreCheckoutPricingError('unapproved_price', 'This price is not approved for online checkout.')
  }

  return {
    productId: product.id,
    productSlug: product.slug,
    productName: product.name,
    categoryId: product.categoryId,
    packageId: packageOption.id,
    packageName: packageOption.name,
    countryCode: normalized.countryCode,
    configuration: {
      packageId: packageOption.id,
      packageName: packageOption.name,
      countryCode: normalized.countryCode,
      pricingConfigId: pricing.id,
      resumeTypeId: normalized.resumeTypeId,
      sectorId: normalized.sectorId,
      industryId: normalized.industryId,
      jobRoleId: normalized.jobRoleId,
      otherJobRole: normalized.otherJobRole,
      experienceLevelId: normalized.experienceLevelId,
      ...normalized.configuration
    },
    selectedAddons: normalized.addOnIds,
    deliverySpeed: normalized.configuration.deliverySpeed || 'standard',
    quantity: 1,
    unitPricePaise: pricing.totalPaise,
    totalPricePaise: pricing.totalPaise,
    pricingBreakdown: {
      version: STORE_PRICING_VERSION,
      packagePricePaise,
      deliveryEstimate: packageOption.deliveryDuration || 'To be confirmed after order review.',
      lines: pricing.lines.map((line) => ({
        label: line.label,
        amountPaise: line.amountPaise,
        included: Boolean(line.included)
      })),
      subtotalPaise: pricing.totalPaise,
      discountPaise: 0,
      taxPaise: 0,
      totalPaise: pricing.totalPaise
    },
    checkoutConfiguration: normalized
  }
}

export function priceStoreCheckoutItems(rawItems, { products = storeProducts } = {}) {
  if (!Array.isArray(rawItems) || rawItems.length < 1 || rawItems.length > 10) {
    throw new StoreCheckoutPricingError('invalid_items', 'Select between one and ten available items.')
  }

  const items = rawItems.map((item) => normalizeItem(item, products))
  const identities = new Set(items.map((item) => itemIdentity(item.checkoutConfiguration)))
  if (identities.size !== items.length) {
    throw new StoreCheckoutPricingError('duplicate_item', 'The order contains a duplicate item.')
  }

  const subtotalPaise = items.reduce((sum, item) => sum + item.totalPricePaise, 0)
  if (!Number.isSafeInteger(subtotalPaise) || subtotalPaise <= 0) {
    throw new StoreCheckoutPricingError('invalid_total', 'The order total is invalid.')
  }

  return {
    items: items.map(({ checkoutConfiguration, ...item }) => item),
    subtotalPaise,
    discountPaise: 0,
    taxPaise: 0,
    totalPaise: subtotalPaise,
    currency: 'INR',
    pricingVersion: STORE_PRICING_VERSION
  }
}
