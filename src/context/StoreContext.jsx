
import {
  createContext,
  useContext,
  useEffect,
  useState
} from 'react'

import {
  getPublishedPackage,
  isPackagePurchasable,
  PRODUCT_STATUS,
  RESUME_MARKETS
} from '../data/storeProducts'
import {
  getCartPriceBreakdown as calculateCartPriceBreakdown
} from '../lib/storePricing'
import {
  addStoreCartEntry,
  getStoreEntryKey,
  replaceStoreCartEntry
} from '../lib/storeCartEntries'
import {
  getResumeTypeForExperienceLevel,
  RESUME_TYPES
} from '../data/resumeConfiguration'
import { getCareerConfigurationPricing } from '../data/careerServices'

const StoreContext = createContext(null)

const CART_STORAGE_KEY = 'tech-in-air-store-cart-v1'
const WISHLIST_STORAGE_KEY = 'tech-in-air-store-wishlist-v1'
const LEGACY_TEMPORARY_SLUG_PREFIX = 'test-'

function normalizeConfiguration(configuration) {
  if (!configuration || typeof configuration !== 'object' || Array.isArray(configuration)) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(configuration)
      .filter(([key, value]) =>
        typeof key === 'string' &&
        key.length <= 80 &&
        (typeof value === 'string' ||
          typeof value === 'number' ||
          typeof value === 'boolean' ||
          Array.isArray(value))
      )
      .slice(0, 40)
  )
}

function normalizeEntry(item) {
  const entry = typeof item === 'string'
    ? { productSlug: item }
    : item

  if (
    !entry ||
    typeof entry.productSlug !== 'string' ||
    entry.productSlug.length === 0 ||
    entry.productSlug.length > 200 ||
    entry.productSlug.toLowerCase().startsWith(
      LEGACY_TEMPORARY_SLUG_PREFIX
    )
  ) {
    return null
  }

  const experienceLevelId =
    typeof entry.experienceLevelId === 'string'
      ? entry.experienceLevelId
      : null
  const storedResumeTypeId =
    typeof entry.resumeTypeId === 'string' &&
    RESUME_TYPES.some((resumeType) => resumeType.id === entry.resumeTypeId)
      ? entry.resumeTypeId
      : null

  return {
    productSlug: entry.productSlug,
    packageId:
      typeof entry.packageId === 'string' &&
      entry.packageId.length <= 200
        ? entry.packageId
        : null,
    countryCode:
      typeof entry.countryCode === 'string' &&
      entry.countryCode.length <= 40
        ? entry.countryCode
        : null,
    sectorId: typeof entry.sectorId === 'string' ? entry.sectorId : null,
    industryId: typeof entry.industryId === 'string' ? entry.industryId : null,
    jobRoleId: typeof entry.jobRoleId === 'string' ? entry.jobRoleId : null,
    otherJobRole: typeof entry.otherJobRole === 'string' ? entry.otherJobRole.slice(0, 200) : null,
    experienceLevelId,
    resumeTypeId:
      getResumeTypeForExperienceLevel(experienceLevelId) || storedResumeTypeId,
    addOnIds: Array.isArray(entry.addOnIds)
      ? entry.addOnIds.filter((id) => typeof id === 'string').slice(0, 20)
      : [],
    pricingConfigId: typeof entry.pricingConfigId === 'string' ? entry.pricingConfigId : null,
    configuration: normalizeConfiguration(entry.configuration),
    quantity:
      Number.isSafeInteger(entry.quantity) && entry.quantity > 0
        ? entry.quantity
        : 1
  }
}

function readStorage(key) {
  try {
    const stored = localStorage.getItem(key)

    if (!stored) return []

    const parsed = JSON.parse(stored)

    if (!Array.isArray(parsed)) {
      console.warn('Store preferences have an invalid format.')
      return []
    }

    const entries = parsed
      .map(normalizeEntry)
      .filter(Boolean)

    return [...new Map(
      entries.map((entry) => [getStoreEntryKey(entry), entry])
    ).values()]
  } catch (error) {
    console.warn('Unable to read store preferences:', error)
    return []
  }
}

function writeStorage(key, value) {
  try {
    localStorage.setItem(
      key,
      JSON.stringify(value)
    )
  } catch (error) {
    console.warn(
      'Unable to save store preferences:',
      error
    )
  }
}

function getProductKey(
  product,
  packageId = null,
  countryCode = null
) {
  if (
    typeof product?.slug !== 'string' ||
    product.slug.length === 0 ||
    product.slug.length > 200 ||
    (countryCode &&
      (typeof countryCode !== 'string' || countryCode.length > 40)) ||
    (packageId &&
      (typeof packageId !== 'string' || packageId.length > 200))
  ) {
    return null
  }

  return {
    productSlug: String(product.slug),
    packageId: packageId || null,
    countryCode: countryCode || null
  }
}

function isEntrySelected(entry, productSlug, packageId, countryCode) {
  if (entry.productSlug !== productSlug) return false
  if (packageId && entry.packageId !== packageId) return false
  if (countryCode && entry.countryCode !== countryCode) return false

  return true
}

export function StoreProvider({ children }) {
  const [cart, setCart] = useState(() =>
    readStorage(CART_STORAGE_KEY)
  )

  const [wishlist, setWishlist] = useState(() =>
    readStorage(WISHLIST_STORAGE_KEY)
  )

  // Persist cart
  useEffect(() => {
    writeStorage(CART_STORAGE_KEY, cart)
  }, [cart])

  // Persist wishlist
  useEffect(() => {
    writeStorage(WISHLIST_STORAGE_KEY, wishlist)
  }, [wishlist])

  // Synchronize selections across browser tabs
  useEffect(() => {
    function handleStorage(event) {
      if (
        event.key === CART_STORAGE_KEY ||
        event.key === null
      ) {
        setCart(readStorage(CART_STORAGE_KEY))
      }

      if (
        event.key === WISHLIST_STORAGE_KEY ||
        event.key === null
      ) {
        setWishlist(
          readStorage(WISHLIST_STORAGE_KEY)
        )
      }
    }

    window.addEventListener(
      'storage',
      handleStorage
    )

    return () => {
      window.removeEventListener(
        'storage',
        handleStorage
      )
    }
  }, [])

  function addToCart(product, packageId, countryCode, configuration = {}) {
    const key = getProductKey(
      product,
      packageId,
      countryCode
    )

    if (!key) {
      return {
        success: false,
        message: 'Invalid product.'
      }
    }

    if (product.status !== PRODUCT_STATUS.ACTIVE) {
      return {
        success: false,
        message: 'This product is unavailable.'
      }
    }

    if (!packageId) {
      return {
        success: false,
        message: 'Choose an available package before adding this item.'
      }
    }

    const packageOption = getPublishedPackage(
      product,
      packageId,
      countryCode
    )

    if (
      !isPackagePurchasable(packageOption)
    ) {
      return {
        success: false,
        message: 'This package is unavailable or unpriced.'
      }
    }

    const careerPricing = product.categoryId === 'career'
      ? getCareerConfigurationPricing(product, {
          ...configuration,
          countryCode: countryCode || packageOption.countryCode,
          packageId
        })
      : null
    if (product.categoryId === 'career' && !careerPricing) {
      return {
        success: false,
        message: 'Complete the required career service selections to add this priced configuration.'
      }
    }

    const selectedEntry = {
      ...key,
      countryCode: countryCode || packageOption.countryCode || null,
      resumeTypeId: configuration.resumeTypeId || null,
      sectorId: configuration.sectorId || null,
      industryId: configuration.industryId || null,
      jobRoleId: configuration.jobRoleId || null,
      otherJobRole: configuration.otherJobRole || null,
      experienceLevelId: configuration.experienceLevelId || null,
      addOnIds: Array.isArray(configuration.addOnIds) ? configuration.addOnIds : [],
      pricingConfigId: careerPricing?.id ||
        configuration.pricingConfigId ||
        `${packageOption.id}:${countryCode || packageOption.countryCode || 'none'}`
      ,
      configuration: normalizeConfiguration(configuration.configuration),
      quantity: Number.isSafeInteger(configuration.quantity) && configuration.quantity > 0
        ? configuration.quantity
        : 1
    }
    if (cart.some((entry) => getStoreEntryKey(entry) === getStoreEntryKey(selectedEntry))) {
      return {
        success: true,
        message: 'This package is already in your cart.'
      }
    }

    setCart((previous) => addStoreCartEntry(previous, selectedEntry))

    return {
      success: true,
      message: 'Package added to cart.'
    }
  }

  function removeFromCart(target, packageId, countryCode) {
    if (target && typeof target === 'object') {
      const targetKey = getStoreEntryKey(target)

      setCart((previous) =>
        previous.filter((entry) => getStoreEntryKey(entry) !== targetKey)
      )
      return
    }

    const productSlug =
      typeof target === 'string'
        ? target
        : null
    const selectedPackageId = packageId || null
    const selectedCountryCode = countryCode || null

    setCart((previous) =>
      previous.filter(
        (entry) =>
          !isEntrySelected(
            entry,
            productSlug,
            selectedPackageId,
            selectedCountryCode
          )
      )
    )
  }

  function updateCartEntry(originalEntry, product, packageId, countryCode, configuration = {}) {
    if (!originalEntry) return addToCart(product, packageId, countryCode, configuration)

    const key = getProductKey(product, packageId, countryCode)
    const packageOption = key
      ? getPublishedPackage(product, packageId, countryCode)
      : null

    if (!key || !isPackagePurchasable(packageOption)) {
      return {
        success: false,
        message: 'This package is unavailable or unpriced.'
      }
    }

    const careerPricing = product.categoryId === 'career'
      ? getCareerConfigurationPricing(product, {
          ...configuration,
          countryCode: countryCode || packageOption.countryCode,
          packageId
        })
      : null
    if (product.categoryId === 'career' && !careerPricing) {
      return {
        success: false,
        message: 'Complete the required career service selections to add this priced configuration.'
      }
    }

    const replacement = {
      ...key,
      countryCode: countryCode || packageOption.countryCode || null,
      resumeTypeId: configuration.resumeTypeId || null,
      sectorId: configuration.sectorId || null,
      industryId: configuration.industryId || null,
      jobRoleId: configuration.jobRoleId || null,
      otherJobRole: configuration.otherJobRole || null,
      experienceLevelId: configuration.experienceLevelId || null,
      addOnIds: Array.isArray(configuration.addOnIds) ? configuration.addOnIds : [],
      pricingConfigId: careerPricing?.id ||
        configuration.pricingConfigId ||
        `${packageOption.id}:${countryCode || packageOption.countryCode || 'none'}`
      ,
      configuration: normalizeConfiguration(configuration.configuration),
      quantity: Number.isSafeInteger(configuration.quantity) && configuration.quantity > 0
        ? configuration.quantity
        : 1
    }
    setCart((previous) =>
      replaceStoreCartEntry(previous, originalEntry, replacement)
    )

    return {
      success: true,
      message: 'Cart configuration updated.'
    }
  }

  function isInCart(productSlug, packageId, countryCode, configuration = null) {
    return cart.some((entry) =>
      isEntrySelected(entry, productSlug, packageId, countryCode) &&
      (!configuration || (
        entry.resumeTypeId === (configuration.resumeTypeId || null) &&
        entry.sectorId === (configuration.sectorId || null) &&
        entry.industryId === (configuration.industryId || null) &&
        entry.jobRoleId === (configuration.jobRoleId || null) &&
        entry.otherJobRole === (configuration.otherJobRole || null) &&
        entry.experienceLevelId === (configuration.experienceLevelId || null) &&
        JSON.stringify([...(entry.addOnIds || [])].sort()) ===
          JSON.stringify([...(configuration.addOnIds || [])].sort()) &&
        JSON.stringify(normalizeConfiguration(entry.configuration)) ===
          JSON.stringify(normalizeConfiguration(configuration.configuration)) &&
        (entry.quantity || 1) === (configuration.quantity || 1)
      ))
    )
  }

  // Clear cart
  function clearCart() {
    setCart([])
  }

  function addToWishlist(product, packageId, countryCode, configuration = {}) {
    const key = getProductKey(product, packageId, countryCode)

    if (!key || product.status !== PRODUCT_STATUS.ACTIVE) {
      return {
        success: false,
        message: 'This product is unavailable.'
      }
    }

    if (
      countryCode &&
      !product.countryOptions?.includes(countryCode)
    ) {
      return {
        success: false,
        message: 'This market is not available for the product.'
      }
    }

    const packageOption = packageId
      ? getPublishedPackage(product, packageId, countryCode)
      : null

    if (
      packageId && !packageOption
    ) {
      return {
        success: false,
        message: 'This product or package is unavailable.'
      }
    }

    const careerPricing = product.categoryId === 'career' && packageOption
      ? getCareerConfigurationPricing(product, {
          ...configuration,
          countryCode: countryCode || packageOption.countryCode,
          packageId
        })
      : null
    const selectedEntry = {
      ...key,
      countryCode: countryCode || packageOption?.countryCode || null,
      resumeTypeId: configuration.resumeTypeId || null,
      sectorId: configuration.sectorId || null,
      industryId: configuration.industryId || null,
      jobRoleId: configuration.jobRoleId || null,
      otherJobRole: configuration.otherJobRole || null,
      experienceLevelId: configuration.experienceLevelId || null,
      addOnIds: Array.isArray(configuration.addOnIds) ? configuration.addOnIds : [],
      pricingConfigId: careerPricing?.id ||
        configuration.pricingConfigId ||
        (packageOption ? `${packageOption.id}:${countryCode || packageOption.countryCode || 'none'}` : null)
      ,
      configuration: normalizeConfiguration(configuration.configuration),
      quantity: Number.isSafeInteger(configuration.quantity) && configuration.quantity > 0
        ? configuration.quantity
        : 1
    }
    setWishlist((previous) =>
      previous.some(
        (entry) => getStoreEntryKey(entry) === getStoreEntryKey(selectedEntry)
      )
        ? previous
        : [...previous, selectedEntry]
    )

    return {
      success: true,
      message: 'Product saved to wishlist.'
    }
  }

  function removeFromWishlist(target, packageId, countryCode) {
    if (target && typeof target === 'object') {
      const targetKey = getStoreEntryKey(target)

      setWishlist((previous) =>
        previous.filter((entry) => getStoreEntryKey(entry) !== targetKey)
      )
      return
    }

    const productSlug =
      typeof target === 'string'
        ? target
        : null
    const selectedPackageId = packageId || null
    const selectedCountryCode = countryCode || null

    setWishlist((previous) =>
      previous.filter(
        (entry) =>
          !isEntrySelected(
            entry,
            productSlug,
            selectedPackageId,
            selectedCountryCode
          )
      )
    )
  }

  function toggleWishlist(product, packageId, countryCode, configuration = {}) {
    const key = getProductKey(product, packageId, countryCode)

    if (!key) {
      return {
        success: false,
        message: 'Invalid product.'
      }
    }

    const packageOption = packageId
      ? getPublishedPackage(product, packageId, countryCode)
      : null
    const careerPricing = product.categoryId === 'career' && packageOption
      ? getCareerConfigurationPricing(product, {
          ...configuration,
          countryCode: countryCode || packageOption.countryCode,
          packageId
        })
      : null
    const selectedCountryCode =
      countryCode || packageOption?.countryCode || null
    const selectedEntry = {
      ...key,
      countryCode: selectedCountryCode,
      resumeTypeId: configuration.resumeTypeId || null,
      sectorId: configuration.sectorId || null,
      industryId: configuration.industryId || null,
      jobRoleId: configuration.jobRoleId || null,
      otherJobRole: configuration.otherJobRole || null,
      experienceLevelId: configuration.experienceLevelId || null,
      addOnIds: Array.isArray(configuration.addOnIds) ? configuration.addOnIds : [],
      pricingConfigId: careerPricing?.id ||
        configuration.pricingConfigId ||
        (packageOption ? `${packageOption.id}:${selectedCountryCode || 'none'}` : null)
      ,
      configuration: normalizeConfiguration(configuration.configuration),
      quantity: Number.isSafeInteger(configuration.quantity) && configuration.quantity > 0
        ? configuration.quantity
        : 1
    }
    const isSaved = wishlist.some(
      (entry) => getStoreEntryKey(entry) === getStoreEntryKey(selectedEntry)
    )

    if (isSaved) {
      removeFromWishlist(selectedEntry)

      return {
        success: true,
        saved: false,
        message: 'Product removed from wishlist.'
      }
    }

    const result = addToWishlist(
      product,
      packageId,
      countryCode,
      configuration
    )

    return {
      ...result,
      saved: result.success
    }
  }

  // Check wishlist membership
  function isInWishlist(productSlug, packageId, countryCode, configuration = null) {
    return wishlist.some((entry) =>
      isEntrySelected(
        entry,
        productSlug,
        packageId,
        countryCode
      ) &&
      (!configuration || (
        entry.resumeTypeId === (configuration.resumeTypeId || null) &&
        entry.sectorId === (configuration.sectorId || null) &&
        entry.industryId === (configuration.industryId || null) &&
        entry.jobRoleId === (configuration.jobRoleId || null) &&
        entry.otherJobRole === (configuration.otherJobRole || null) &&
        entry.experienceLevelId === (configuration.experienceLevelId || null) &&
        JSON.stringify([...(entry.addOnIds || [])].sort()) ===
          JSON.stringify([...(configuration.addOnIds || [])].sort()) &&
        JSON.stringify(normalizeConfiguration(entry.configuration)) ===
          JSON.stringify(normalizeConfiguration(configuration.configuration)) &&
        (entry.quantity || 1) === (configuration.quantity || 1)
      ))
    )
  }

  // Clear wishlist
  function clearWishlist() {
    setWishlist([])
  }

  function resolveEntry(entry, products, requireAvailablePackage) {
    const product = products.find(
      (item) =>
        item.slug === entry.productSlug &&
        item.status === PRODUCT_STATUS.ACTIVE
    )

    if (!product) return null

    const selectedPackage = entry.packageId
      ? getPublishedPackage(
          product,
          entry.packageId,
          entry.countryCode
        )
      : null
    const careerPricing = product.categoryId === 'career' && selectedPackage
      ? getCareerConfigurationPricing(product, {
          ...entry,
          countryCode: entry.countryCode || selectedPackage.countryCode,
          packageId: selectedPackage.id
        })
      : null

    if (
      requireAvailablePackage &&
      (
        !selectedPackage ||
        !isPackagePurchasable(selectedPackage) ||
        (product.categoryId === 'career' && !careerPricing)
      )
    ) {
      return null
    }

    const countryCode =
      selectedPackage?.countryCode || entry.countryCode || null

    return {
      ...product,
      cartEntry: entry,
      selectedPackage: product.categoryId === 'career' && selectedPackage
        ? {
            ...selectedPackage,
            price: careerPricing?.price ?? null,
            salePrice: null
          }
        : selectedPackage,
      careerPricing,
      selectedCountry:
        RESUME_MARKETS.find((market) => market.id === countryCode) ||
        null
    }
  }

  function getCartProducts(products = []) {
    return cart
      .map((entry) =>
        resolveEntry(entry, products, true)
      )
      .filter(Boolean)
  }

  function getWishlistProducts(products = []) {
    return wishlist
      .map((entry) =>
        resolveEntry(entry, products, false)
      )
      .filter(Boolean)
  }

  function getCartPricingBreakdown(products = []) {
    return calculateCartPriceBreakdown(
      getCartProducts(products)
    )
  }

  function getCartSubtotal(products = []) {
    return getCartPricingBreakdown(products).subtotalPaise / 100
  }

  const cartCount = cart.length
  const wishlistCount = wishlist.length

  const value = {
    cart,
    wishlist,

    cartCount,
    wishlistCount,

    addToCart,
    removeFromCart,
    updateCartEntry,
    isInCart,
    clearCart,

    addToWishlist,
    removeFromWishlist,
    toggleWishlist,
    isInWishlist,
    clearWishlist,

    getCartProducts,
    getWishlistProducts,
    getCartSubtotal,
    getCartPricingBreakdown
  }

  return (
    <StoreContext.Provider value={value}>
      {children}
    </StoreContext.Provider>
  )
}

export function useStore() {
  const context = useContext(StoreContext)

  if (!context) {
    throw new Error(
      'useStore must be used inside StoreProvider.'
    )
  }

  return context
}
