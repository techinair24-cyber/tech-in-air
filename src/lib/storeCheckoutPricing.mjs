import {
  getPublishedPackage,
  PRODUCT_STATUS,
  PRODUCT_TYPES,
  storeProducts
} from '../data/storeProducts.js'
import { getCareerConfigurationPricing } from '../data/careerServices.js'
import {
  INVITATION_LANGUAGES,
  INVITATION_STYLES
} from '../data/digitalInvitations.js'
import { toStorePaise } from './storePricing.js'

export const STORE_PRICING_VERSION = 'career-services-2026-12-01'
export const INVITATION_PRICING_VERSION = 'digital-invitations-2026-12-16-v1'
export const GAMING_PRICING_VERSION = 'gaming-assets-2026-12-16-v1'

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
const invitationConfigurationKeys = new Set([
  'designId',
  'colorTheme',
  'customTheme',
  'languages',
  'otherLanguage',
  'exactWording',
  'photoUploadIds',
  'eventTitle',
  'hostName',
  'eventDate',
  'eventTime',
  'venueName',
  'venueAddress',
  'mapsLink',
  'rsvpName',
  'rsvpContact',
  'invitationMessage',
  'brideName',
  'groomName',
  'brideFamily',
  'groomFamily',
  'ceremonyDetails',
  'receptionDetails',
  'birthdayPerson',
  'birthdayAge',
  'birthdayTheme',
  'businessName',
  'eventName',
  'organizerName',
  'chiefGuest',
  'eventSchedule',
  'ceremonyName',
  'personOrFamilyName',
  'religiousVenue',
  'customRequirements'
])
const gamingConfigurationKeys = new Set([
  'channelName',
  'gameName',
  'platform',
  'contentCategory',
  'videoTitle',
  'thumbnailText',
  'videoType',
  'designStyle',
  'preferredColors',
  'selectedDesign',
  'characterOrScene',
  'customerPhotoIncluded',
  'customerPhotoUploadId',
  'referenceUploadId',
  'outputDimension',
  'additionalInstructions',
  'customerRequirements'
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
  if (product?.categoryId === 'invitations') {
    return normalizeInvitationItem({
      rawItem,
      product,
      productId,
      productSlug,
      packageId,
      quantity
    })
  }
  if (product?.categoryId === 'gaming') {
    return normalizeGamingItem({
      rawItem,
      product,
      productId,
      productSlug,
      packageId,
      quantity
    })
  }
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

function normalizeGamingItem({
  rawItem,
  product,
  productId,
  productSlug,
  packageId,
  quantity
}) {
  const approvedGamingIds = new Set([
    'gaming-thumbnail',
    'gaming-thumbnail-with-photo',
    'gaming-youtube-thumbnail',
    'gaming-live-stream-thumbnail',
    'gaming-shorts-reels-thumbnail'
  ])
  if (
    product.status !== PRODUCT_STATUS.ACTIVE ||
    product.type !== PRODUCT_TYPES.CUSTOM ||
    product.priceApproval !== 'approved' ||
    !approvedGamingIds.has(productId) ||
    quantity !== 1
  ) {
    throw new StoreCheckoutPricingError(
      'unapproved_price',
      'This Gaming Asset price is awaiting approval and is not available for checkout.'
    )
  }
  const packageOption = getPublishedPackage(product, packageId)
  if (!packageOption || packageOption.availability !== 'available') {
    throw new StoreCheckoutPricingError('unavailable_package', 'This Gaming Asset is not available for checkout.')
  }
  const configuration = rawItem.configuration === undefined ? {} : rawItem.configuration
  if (!isRecord(configuration)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The Gaming Asset details are invalid.')
  }
  assertKnownKeys(configuration, gamingConfigurationKeys, 'invalid_configuration')
  if (Object.values(configuration).some((value) => value !== null && typeof value !== 'string')) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The Gaming Asset details are invalid.')
  }
  const getText = (key, maxLength, required = false) => {
    const value = typeof configuration[key] === 'string' ? configuration[key].trim() : ''
    if (value.length > maxLength || (required && value.length < 2)) {
      throw new StoreCheckoutPricingError('invalid_configuration', 'Complete the required Gaming Asset details.')
    }
    return value
  }
  const channelName = getText('channelName', 80, true)
  const platform = getText('platform', 40) || 'YouTube'
  const contentCategory = getText('contentCategory', 40) || 'Gaming'
  const allowedPlatforms = ['YouTube', 'Twitch', 'Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'Other']
  const allowedContentCategories = [
    'Gaming', 'Live Stream', 'Technology', 'Vlog', 'Education',
    'Entertainment', 'Food', 'Travel', 'Business'
  ]
  if (
    !allowedContentCategories.includes(contentCategory) ||
    !allowedPlatforms.includes(platform) ||
    (productId !== 'gaming-thumbnail' && contentCategory !== 'Gaming')
  ) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Choose a supported thumbnail content category.')
  }
  const gameName = getText('gameName', 80, contentCategory === 'Gaming')
  const selectedDesign = getText('selectedDesign', 80, true)
  const customerPhotoIncluded = getText('customerPhotoIncluded', 3, true)
  if (!['yes', 'no'].includes(customerPhotoIncluded)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Choose a valid customer-photo option.')
  }
  const customerPhotoUploadId = getText('customerPhotoUploadId', 36)
  const referenceUploadId = getText('referenceUploadId', 36)
  const uploadIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  if (
    (customerPhotoIncluded === 'yes' && !uploadIdPattern.test(customerPhotoUploadId)) ||
    (customerPhotoIncluded === 'no' && customerPhotoUploadId !== '') ||
    (referenceUploadId && !uploadIdPattern.test(referenceUploadId)) ||
    (referenceUploadId && referenceUploadId === customerPhotoUploadId)
  ) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The selected Gaming Asset uploads are invalid.')
  }
  const videoType = getText('videoType', 80, true)
  const outputDimension = getText('outputDimension', 80, true)
  if (
    videoType !== product.gamingType ||
    (product.gamingType === 'shorts-reels-thumbnail' && outputDimension !== 'shorts-9-16') ||
    (product.gamingType !== 'shorts-reels-thumbnail' && outputDimension !== 'youtube-16-9')
  ) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The selected Gaming Asset dimensions are invalid.')
  }
  const normalizedConfiguration = {
    channelName,
    gameName,
    platform,
    contentCategory,
    videoTitle: getText('videoTitle', 120),
    thumbnailText: getText('thumbnailText', 60),
    videoType,
    designStyle: getText('designStyle', 80, true),
    preferredColors: getText('preferredColors', 120),
    selectedDesign,
    characterOrScene: getText('characterOrScene', 1500),
    customerPhotoIncluded,
    customerPhotoUploadId,
    referenceUploadId,
    outputDimension,
    additionalInstructions: getText('additionalInstructions', 3000),
    customerRequirements: getText('customerRequirements', 5000)
  }
  const basePricePaise = 4900
  const photoPricePaise = customerPhotoIncluded === 'yes' ? 1000 : 0
  const totalPricePaise = basePricePaise + photoPricePaise
  if (totalPricePaise !== 4900 && totalPricePaise !== 5900) {
    throw new StoreCheckoutPricingError('unapproved_price', 'This thumbnail price is not approved.')
  }
  const lines = [
    { label: 'Standard thumbnail', amountPaise: basePricePaise, included: false }
  ]
  if (photoPricePaise > 0) {
    lines.push({ label: 'Customer photo upgrade', amountPaise: photoPricePaise, included: false })
  }
  return {
    productId,
    productSlug,
    productName: product.name,
    categoryId: product.categoryId,
    packageId: packageOption.id,
    packageName: packageOption.name,
    countryCode: null,
    configuration: {
      packageId: packageOption.id,
      packageName: packageOption.name,
      ...normalizedConfiguration
    },
    selectedAddons: [],
    deliverySpeed: 'standard',
    quantity: 1,
    unitPricePaise: totalPricePaise,
    totalPricePaise,
    pricingBreakdown: {
      version: GAMING_PRICING_VERSION,
      basePricePaise,
      photoPricePaise,
      languagePricePaise: 0,
      lines,
      subtotalPaise: totalPricePaise,
      discountPaise: 0,
      taxPaise: 0,
      totalPaise: totalPricePaise
    },
    checkoutConfiguration: {
      productId,
      productSlug,
      packageId: packageOption.id,
      countryCode: null,
      addOnIds: [],
      configuration: normalizedConfiguration,
      quantity: 1
    }
  }
}

function normalizeInvitationItem({
  rawItem,
  product,
  productId,
  productSlug,
  packageId,
  quantity
}) {
  if (
    product.status !== PRODUCT_STATUS.ACTIVE ||
    product.type !== PRODUCT_TYPES.CUSTOM ||
    product.priceApproval !== 'approved'
  ) {
    throw new StoreCheckoutPricingError(
      'proposed_price',
      'This invitation price is awaiting approval and is not available for checkout.'
    )
  }
  if (quantity !== 1 || packageId !== 'invitation-base') {
    throw new StoreCheckoutPricingError('invalid_item', 'The invitation configuration is invalid.')
  }
  const packageOption = getPublishedPackage(product, packageId)
  if (!packageOption || packageOption.availability !== 'available') {
    throw new StoreCheckoutPricingError('unavailable_package', 'This invitation is not available for checkout.')
  }
  const configuration = rawItem.configuration === undefined
    ? {}
    : rawItem.configuration
  if (!isRecord(configuration)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The invitation details are invalid.')
  }
  assertKnownKeys(configuration, invitationConfigurationKeys, 'invalid_configuration')
  if (Object.values(configuration).some((value) =>
    value !== null && typeof value !== 'string' && !Array.isArray(value)
  )) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The invitation details are invalid.')
  }

  const languages = configuration.languages
  const photoUploadIds = configuration.photoUploadIds
  if (
    !Array.isArray(languages) ||
    languages.length < 1 ||
    languages.length > INVITATION_LANGUAGES.length ||
    languages.some((id) => typeof id !== 'string') ||
    new Set(languages).size !== languages.length ||
    languages.some((id) => !INVITATION_LANGUAGES.some((language) => language.id === id)) ||
    !Array.isArray(photoUploadIds) ||
    photoUploadIds.length > 5 ||
    photoUploadIds.some((id) => typeof id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) ||
    new Set(photoUploadIds).size !== photoUploadIds.length
  ) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'The selected invitation languages or photos are invalid.')
  }

  const getText = (key, maxLength, required = false) => {
    const value = configuration[key] === undefined || configuration[key] === null
      ? ''
      : configuration[key]
    if (
      typeof value !== 'string' ||
      value.length > maxLength ||
      (required && value.trim().length < 2)
    ) {
      throw new StoreCheckoutPricingError('invalid_configuration', 'Complete the required invitation details.')
    }
    return value.trim()
  }

  const designId = getText('designId', 80, true)
  if (!product.styleIds.includes(designId) ||
      !INVITATION_STYLES.some((style) => style.id === designId)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Choose an available invitation design.')
  }
  const otherLanguage = getText('otherLanguage', 60, languages.includes('other'))
  if (languages.includes('other') && otherLanguage.toLowerCase() === 'other') {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Enter the name of the custom language.')
  }

  const normalizedConfiguration = {
    ...Object.fromEntries(
      [...invitationConfigurationKeys]
        .filter((key) => !['languages', 'photoUploadIds'].includes(key))
        .map((key) => [key, getText(key, key === 'exactWording' || key === 'invitationMessage' || key === 'customRequirements' ? 3000 : 500)])
        .filter(([, value]) => value !== '')
    ),
    designId,
    languages: [...languages].sort(),
    photoUploadIds: [...photoUploadIds].sort(),
    photoCount: photoUploadIds.length,
    otherLanguage
  }
  for (const key of ['eventTitle', 'hostName', 'eventDate', 'venueName']) {
    if (!normalizedConfiguration[key] || normalizedConfiguration[key].length < 2) {
      throw new StoreCheckoutPricingError('invalid_configuration', 'Complete the required invitation details.')
    }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(normalizedConfiguration.eventDate)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Enter a valid event date.')
  }
  if (product.formType === 'wedding' &&
      (!normalizedConfiguration.brideName || !normalizedConfiguration.groomName)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Enter the bride and groom names.')
  }
  if (product.formType === 'birthday' && !normalizedConfiguration.birthdayPerson) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Enter the birthday person’s name.')
  }
  if (product.formType === 'business' &&
      (!normalizedConfiguration.businessName || !normalizedConfiguration.eventName)) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Enter the business and event names.')
  }
  if (product.formType === 'religious' && !normalizedConfiguration.ceremonyName) {
    throw new StoreCheckoutPricingError('invalid_configuration', 'Enter the ceremony name.')
  }

  const basePricePaise = toStorePaise(packageOption.price)
  if (
    !Number.isSafeInteger(basePricePaise) ||
    basePricePaise !== product.basePrice * 100
  ) {
    throw new StoreCheckoutPricingError('unapproved_price', 'This invitation price is not approved for online checkout.')
  }
  const languagePricePaise = languages.reduce((sum, id) =>
    sum + (INVITATION_LANGUAGES.find((language) => language.id === id)?.additionalPaise || 0), 0)
  const photoPricePaise = photoUploadIds.length * 1900
  const totalPricePaise = basePricePaise + languagePricePaise + photoPricePaise
  const lines = [
    { label: 'Base digital invitation', amountPaise: basePricePaise, included: false }
  ]
  if (languagePricePaise > 0) {
    lines.push({ label: `Additional languages (${languages.filter((id) => id !== 'english').length})`, amountPaise: languagePricePaise, included: false })
  }
  if (photoPricePaise > 0) {
    lines.push({ label: `Customer photos (${photoUploadIds.length} × ₹19)`, amountPaise: photoPricePaise, included: false })
  }

  return {
    productId,
    productSlug,
    productName: product.name,
    categoryId: product.categoryId,
    packageId: packageOption.id,
    packageName: packageOption.name,
    countryCode: null,
    configuration: {
      packageId: packageOption.id,
      packageName: packageOption.name,
      ...normalizedConfiguration
    },
    selectedAddons: [],
    deliverySpeed: 'standard',
    quantity: 1,
    unitPricePaise: totalPricePaise,
    totalPricePaise,
    pricingBreakdown: {
      version: INVITATION_PRICING_VERSION,
      basePricePaise,
      photoPricePaise,
      languagePricePaise,
      deliveryEstimate: packageOption.deliveryDuration,
      lines,
      subtotalPaise: totalPricePaise,
      discountPaise: 0,
      taxPaise: 0,
      totalPaise: totalPricePaise
    },
    checkoutConfiguration: {
      productId,
      productSlug,
      packageId: packageOption.id,
      countryCode: null,
      addOnIds: [],
      configuration: normalizedConfiguration,
      quantity: 1
    }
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
    pricingVersion: [
      STORE_PRICING_VERSION,
      items.some((item) => item.categoryId === 'invitations') ? INVITATION_PRICING_VERSION : null,
      items.some((item) => item.categoryId === 'gaming') ? GAMING_PRICING_VERSION : null
    ].filter(Boolean).join('+')
  }
}
