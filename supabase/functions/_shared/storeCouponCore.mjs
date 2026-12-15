import { hmacSha256Hex, StoreCheckoutError } from './storeCheckoutCore.mjs'

const couponErrors = Object.freeze({
  coupon_invalid: ['invalid_coupon', 'That coupon code is not valid.'],
  coupon_inactive: ['coupon_inactive', 'This coupon is no longer active.'],
  coupon_not_started: ['coupon_not_started', 'This coupon is not active yet.'],
  coupon_expired: ['coupon_expired', 'This coupon has expired.'],
  coupon_minimum_not_met: ['coupon_ineligible', 'Your order does not meet this coupon’s minimum amount.'],
  coupon_ineligible: ['coupon_ineligible', 'This coupon does not apply to the selected services.'],
  coupon_redemption_limit: ['coupon_redemption_limit', 'This coupon has reached its redemption limit.'],
  coupon_customer_redemption_limit: ['coupon_redemption_limit', 'You have reached this coupon’s redemption limit.'],
  coupon_identity_required: ['coupon_identity_required', 'Enter a valid email address before applying this coupon.'],
  coupon_discount_too_small: ['coupon_ineligible', 'This coupon does not provide a discount for this order.'],
  coupon_payable_below_minimum: ['coupon_payable_below_minimum', 'After this discount, the payable amount is below Razorpay’s ₹1 minimum. Adjust your cart or use another coupon.'],
  coupon_reservation_expired: ['coupon_reservation_expired', 'The coupon reservation expired. Apply the coupon again.'],
  coupon_changed: ['coupon_changed', 'This coupon changed after it was applied. Apply it again before continuing.'],
  documents_pending: ['documents_pending', 'Supporting document uploads or removals are still being processed. Retry checkout shortly.'],
  order_not_confirmable: ['order_not_confirmable', 'This order cannot be confirmed. Contact support before retrying.']
})

export function normalizeStoreCouponCode(value) {
  if (typeof value !== 'string') return null
  const code = value.trim()
  return /^[A-Za-z0-9][A-Za-z0-9_-]{2,31}$/.test(code) ? code : null
}

export function getStoreCouponError(code) {
  const [errorCode, message] = couponErrors[code] || [
    'coupon_unavailable',
    'The coupon could not be verified. Please try again.'
  ]
  return new StoreCheckoutError(errorCode, message, 400)
}

export async function hashStoreCouponCustomerEmail(email, secret) {
  if (
    typeof email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    typeof secret !== 'string' ||
    secret.length < 32
  ) {
    throw new StoreCheckoutError(
      'coupon_service_unavailable',
      'Promotional coupons are temporarily unavailable.',
      503
    )
  }
  return hmacSha256Hex(
    secret,
    `store-coupon-email-v1:${email.trim().toLowerCase()}`
  )
}
