import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  checkStoreRateLimit,
  StoreCheckoutError
} from '../_shared/storeCheckoutCore.mjs'
import { runStoreFunction } from '../_shared/storeCheckoutHttp.ts'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function assertKeys(value: Record<string, unknown>, keys: string[]) {
  if (Object.keys(value).some((key) => !keys.includes(key))) {
    throw new StoreCheckoutError('invalid_request', 'Coupon management request is invalid.')
  }
}

function integerOrNull(value: unknown, field: string): number | null {
  if (value === undefined || value === null || value === '') return null
  if (!Number.isSafeInteger(value) || Number(value) <= 0) {
    throw new StoreCheckoutError('invalid_request', `${field} must be a positive whole number.`)
  }
  return Number(value)
}

function dateOrNull(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) {
    throw new StoreCheckoutError('invalid_request', `${field} must be a valid date.`)
  }
  return new Date(value).toISOString()
}

function uuidOrNull(value: unknown, field: string, required = false): string | null {
  if (value === undefined || value === null || value === '') {
    if (required) {
      throw new StoreCheckoutError('invalid_request', `${field} is required.`)
    }
    return null
  }
  if (
    typeof value !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
  ) {
    throw new StoreCheckoutError('invalid_request', `${field} is invalid.`)
  }
  return value
}

async function authorizeCouponAdmin(
  request: Request,
  env: Record<string, string | undefined>
) {
  const authorization = request.headers.get('authorization') || ''
  if (!authorization.startsWith('Bearer ')) {
    throw new StoreCheckoutError('admin_auth_required', 'Administrator sign-in is required.', 401)
  }
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
    throw new StoreCheckoutError('admin_auth_unavailable', 'Administrator verification is unavailable.', 503)
  }
  const authClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } }
  })
  const { data, error } = await authClient.auth.getUser()
  if (error || !data.user) {
    throw new StoreCheckoutError('admin_auth_required', 'Administrator session is invalid or expired.', 401)
  }
  if (data.user.app_metadata?.role !== 'admin') {
    throw new StoreCheckoutError('admin_forbidden', 'Administrator access is required.', 403)
  }
  return data.user.id
}

async function callAdminRpc(service: {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<{
    data: unknown
    error: unknown
  }>
}, name: string, args: Record<string, unknown>) {
  const { data, error } = await service.rpc(name, args)
  if (error) {
    throw new StoreCheckoutError(
      'coupon_admin_unavailable',
      'Coupon management is temporarily unavailable.',
      503,
      { stage: `database_rpc:${name}` }
    )
  }
  return data
}

async function handleCouponAdmin({
  request,
  body,
  env,
  service
}: {
  request: Request
  body?: Record<string, unknown>
  env: Record<string, string | undefined>
  service?: Parameters<typeof callAdminRpc>[0]
}) {
  if (!isRecord(body) || typeof body.action !== 'string') {
    throw new StoreCheckoutError('invalid_request', 'Coupon management request is invalid.')
  }
  if (!service) {
    throw new StoreCheckoutError('service_not_configured', 'Coupon management is unavailable.', 503)
  }
  await checkStoreRateLimit(service, request, 'coupon-admin', 30, 600)
  const adminUserId = await authorizeCouponAdmin(request, env)

  if (body.action === 'list') {
    assertKeys(body, ['action', 'search', 'status', 'limit', 'offset'])
    const search = body.search === undefined || body.search === ''
      ? null
      : body.search
    const status = body.status === undefined || body.status === 'all'
      ? null
      : body.status
    if (
      (search !== null && (typeof search !== 'string' || search.length > 100)) ||
      (status !== null && status !== 'active' && status !== 'inactive')
    ) {
      throw new StoreCheckoutError('invalid_request', 'Coupon filters are invalid.')
    }
    return callAdminRpc(service, 'store_coupon_admin_list', {
      p_search: search,
      p_status: status,
      p_limit: body.limit === undefined ? 25 : body.limit,
      p_offset: body.offset === undefined ? 0 : body.offset
    })
  }

  if (body.action === 'save') {
    assertKeys(body, ['action', 'couponId', 'coupon'])
    const coupon = body.coupon
    if (!isRecord(coupon)) {
      throw new StoreCheckoutError('invalid_request', 'Coupon details are invalid.')
    }
    assertKeys(coupon, [
      'code', 'name', 'description', 'discountType', 'percentageBasisPoints',
      'fixedAmountPaise', 'status', 'startsAt', 'expiresAt', 'minimumOrderPaise',
      'maximumDiscountPaise', 'maximumRedemptions',
      'maximumRedemptionsPerCustomer', 'allProducts', 'productIds', 'categoryIds'
    ])
    if (
      typeof coupon.code !== 'string' ||
      typeof coupon.name !== 'string' ||
      typeof coupon.description !== 'string' ||
      !['percentage', 'fixed'].includes(String(coupon.discountType)) ||
      !['active', 'inactive'].includes(String(coupon.status)) ||
      typeof coupon.allProducts !== 'boolean' ||
      !Array.isArray(coupon.productIds) ||
      coupon.productIds.some((item) => typeof item !== 'string') ||
      !Array.isArray(coupon.categoryIds) ||
      coupon.categoryIds.some((item) => typeof item !== 'string')
    ) {
      throw new StoreCheckoutError('invalid_request', 'Coupon details are invalid.')
    }
    const discountValue = coupon.discountType === 'percentage'
      ? integerOrNull(coupon.percentageBasisPoints, 'Percentage basis points')
      : integerOrNull(coupon.fixedAmountPaise, 'Fixed discount amount')
    if (discountValue === null) {
      throw new StoreCheckoutError('invalid_request', 'Coupon discount value is required.')
    }
    const couponId = uuidOrNull(body.couponId, 'Coupon identifier')

    return callAdminRpc(service, 'store_coupon_admin_save', {
      p_coupon_id: couponId,
      p_code: coupon.code,
      p_name: coupon.name,
      p_description: coupon.description,
      p_discount_type: coupon.discountType,
      p_discount_value: discountValue,
      p_status: coupon.status,
      p_starts_at: dateOrNull(coupon.startsAt, 'Start date'),
      p_expires_at: dateOrNull(coupon.expiresAt, 'Expiration date'),
      p_minimum_order_paise: integerOrNull(coupon.minimumOrderPaise, 'Minimum order amount'),
      p_maximum_discount_paise: integerOrNull(coupon.maximumDiscountPaise, 'Maximum discount'),
      p_maximum_redemptions: integerOrNull(coupon.maximumRedemptions, 'Total redemption limit'),
      p_maximum_redemptions_per_customer: integerOrNull(
        coupon.maximumRedemptionsPerCustomer,
        'Per-customer redemption limit'
      ),
      p_all_products: coupon.allProducts,
      p_product_ids: coupon.productIds,
      p_category_ids: coupon.categoryIds,
      p_admin_user_id: adminUserId
    })
  }

  if (body.action === 'redemptions') {
    assertKeys(body, ['action', 'couponId', 'limit', 'offset'])
    return callAdminRpc(service, 'store_coupon_admin_redemptions', {
      p_coupon_id: uuidOrNull(body.couponId, 'Coupon identifier', true),
      p_limit: body.limit === undefined ? 25 : body.limit,
      p_offset: body.offset === undefined ? 0 : body.offset
    })
  }

  if (body.action === 'statistics') {
    assertKeys(body, ['action', 'couponId'])
    return callAdminRpc(service, 'store_coupon_admin_statistics', {
      p_coupon_id: uuidOrNull(body.couponId, 'Coupon identifier')
    })
  }

  if (body.action === 'audit') {
    assertKeys(body, ['action', 'couponId', 'limit', 'offset'])
    return callAdminRpc(service, 'store_coupon_admin_audit', {
      p_coupon_id: uuidOrNull(body.couponId, 'Coupon identifier'),
      p_limit: body.limit === undefined ? 50 : body.limit,
      p_offset: body.offset === undefined ? 0 : body.offset
    })
  }

  throw new StoreCheckoutError('invalid_action', 'Coupon management action is not supported.')
}

Deno.serve((request) => runStoreFunction(
  request,
  (context) => handleCouponAdmin(context),
  { maxBytes: 64 * 1024 }
))
