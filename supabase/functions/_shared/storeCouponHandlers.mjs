import { storeProducts } from '../../../src/data/storeProducts.js'
import { priceStoreCheckoutItems } from '../../../src/lib/storeCheckoutPricing.mjs'
import {
  checkStoreRateLimit,
  StoreCheckoutError
} from './storeCheckoutCore.mjs'
import {
  getStoreCouponError,
  hashStoreCouponCustomerEmail,
  normalizeStoreCouponCode
} from './storeCouponCore.mjs'

function isRecord(value) {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function quoteItems(pricing) {
  return pricing.items.map((item) => ({
    product_id: item.productId,
    category_id: item.categoryId,
    total_price_paise: item.totalPricePaise
  }))
}

export async function validateCouponHandler({
  request,
  body,
  env,
  service,
  authenticatedUser
}) {
  await checkStoreRateLimit(service, request, 'coupon-validate', 8, 600)
  if (
    !isRecord(body) ||
    Object.keys(body).some((key) => !['couponCode', 'email', 'items'].includes(key)) ||
    typeof body.couponCode !== 'string' ||
    typeof body.email !== 'string' ||
    !Array.isArray(body.items)
  ) {
    throw new StoreCheckoutError('invalid_request', 'Coupon details are invalid.')
  }

  const couponCode = normalizeStoreCouponCode(body.couponCode)
  if (!couponCode) {
    return {
      valid: false,
      code: 'coupon_invalid',
      message: getStoreCouponError('coupon_invalid').message
    }
  }

  let pricing
  try {
    pricing = priceStoreCheckoutItems(body.items, { products: storeProducts })
  } catch (error) {
    if (error?.code && typeof error.message === 'string') {
      throw new StoreCheckoutError(error.code, error.message, 400)
    }
    throw error
  }
  const customerEmailHash = await hashStoreCouponCustomerEmail(
    body.email,
    env.STORE_COUPON_IDENTITY_SECRET
  )
  const { data: quote, error } = await service.rpc('quote_store_coupon', {
    p_code: couponCode,
    p_items: quoteItems(pricing),
    p_subtotal_paise: pricing.subtotalPaise,
    p_customer_user_id: authenticatedUser?.email_confirmed_at
      ? authenticatedUser.id
      : null,
    p_customer_email_hash: customerEmailHash
  })
  if (error || !isRecord(quote)) {
    throw new StoreCheckoutError(
      'coupon_service_unavailable',
      'Promotional coupons are temporarily unavailable.',
      503,
      { stage: 'database_rpc:quote_store_coupon' }
    )
  }
  if (quote.valid !== true) {
    const couponError = getStoreCouponError(quote.code)
    return {
      valid: false,
      code: couponError.code,
      message: couponError.message
    }
  }
  if (
    typeof quote.code !== 'string' ||
    typeof quote.name !== 'string' ||
    !['percentage', 'fixed'].includes(quote.discountType) ||
    !Number.isSafeInteger(quote.discountValue) ||
    !Number.isSafeInteger(quote.subtotalPaise) ||
    !Number.isSafeInteger(quote.eligibleSubtotalPaise) ||
    !Number.isSafeInteger(quote.discountPaise) ||
    !Number.isSafeInteger(quote.totalPaise) ||
    quote.discountPaise < 0 ||
    quote.discountPaise > quote.subtotalPaise ||
    quote.totalPaise !== quote.subtotalPaise - quote.discountPaise
  ) {
    throw new StoreCheckoutError(
      'coupon_service_unavailable',
      'Promotional coupons are temporarily unavailable.',
      503
    )
  }

  return {
    valid: true,
    coupon: {
      code: quote.code,
      name: quote.name,
      discountType: quote.discountType,
      discountValue: quote.discountValue,
      eligibleSubtotalPaise: quote.eligibleSubtotalPaise,
      subtotalPaise: quote.subtotalPaise,
      discountPaise: quote.discountPaise,
      totalPaise: quote.totalPaise
    }
  }
}
