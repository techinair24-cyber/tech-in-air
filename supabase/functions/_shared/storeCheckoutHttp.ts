import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  getCorsHeaders,
  getStoreCheckoutAllowedOrigins,
  isCorsOriginAllowed
} from './cors.mjs'
import {
  StoreCheckoutError,
  parseJsonObject,
  resolveStoreCheckoutAuthenticatedUser
} from './storeCheckoutCore.mjs'

const allowedOrigins = getStoreCheckoutAllowedOrigins(Deno.env.get('STORE_ALLOWED_ORIGINS'))

type StoreServiceClient = SupabaseClient<any, any, any, any, any>

const allowedHeaders = [
  'authorization',
  'apikey',
  'x-client-info',
  'content-type',
  'idempotency-key',
  'x-store-order-token',
  'x-store-document-cleanup-secret',
  'x-razorpay-signature',
  'x-razorpay-event-id'
].join(', ')

function response(request: Request, body: unknown, status = 200) {
  const origin = request.headers.get('origin') || ''
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(origin || null, allowedOrigins),
      'Access-Control-Allow-Headers': allowedHeaders,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      'Content-Type': 'application/json'
    }
  })
}

function readEnvironment() {
  return {
    SUPABASE_URL: Deno.env.get('SUPABASE_URL'),
    SUPABASE_ANON_KEY: Deno.env.get('SUPABASE_ANON_KEY'),
    SUPABASE_SERVICE_ROLE_KEY: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    RAZORPAY_KEY_ID: Deno.env.get('RAZORPAY_KEY_ID'),
    RAZORPAY_KEY_SECRET: Deno.env.get('RAZORPAY_KEY_SECRET'),
    RAZORPAY_WEBHOOK_SECRET: Deno.env.get('RAZORPAY_WEBHOOK_SECRET'),
    STORE_PAYMENTS_ENABLED: Deno.env.get('STORE_PAYMENTS_ENABLED'),
    STORE_TERMS_POLICY_VERSION: Deno.env.get('STORE_TERMS_POLICY_VERSION'),
    STORE_PRIVACY_POLICY_VERSION: Deno.env.get('STORE_PRIVACY_POLICY_VERSION'),
    STORE_CANCEL_REFUND_POLICY_VERSION: Deno.env.get('STORE_CANCEL_REFUND_POLICY_VERSION'),
    STORE_CHECKOUT_SCHEMA_READY: Deno.env.get('STORE_CHECKOUT_SCHEMA_READY'),
    STORE_COUPON_IDENTITY_SECRET: Deno.env.get('STORE_COUPON_IDENTITY_SECRET')
  }
}

function getServiceClient(env: Record<string, string | undefined>): StoreServiceClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new StoreCheckoutError('service_not_configured', 'Checkout is temporarily unavailable.', 503)
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  })
}

function logStoreCheckoutFailure(error: StoreCheckoutError) {
  const diagnostics: Record<string, unknown> = error.diagnostics
  const logEntry: Record<string, unknown> = {
    event: 'store_checkout_failure',
    code: /^[a-z][a-z0-9_]{0,63}$/.test(error.code) ? error.code : 'unknown',
    status: error.status
  }
  if (typeof diagnostics.stage === 'string' && /^[a-z0-9_:-]{1,80}$/.test(diagnostics.stage)) {
    logEntry.stage = diagnostics.stage
  }
  if (Number.isInteger(diagnostics.providerStatus)) {
    logEntry.providerStatus = diagnostics.providerStatus
  }
  if (typeof diagnostics.providerCode === 'string' && /^[A-Z0-9_]{1,64}$/.test(diagnostics.providerCode)) {
    logEntry.providerCode = diagnostics.providerCode
  }
  if (typeof diagnostics.databaseCode === 'string' && /^[A-Z0-9_]{1,16}$/.test(diagnostics.databaseCode)) {
    logEntry.databaseCode = diagnostics.databaseCode
  }
  if (Array.isArray(diagnostics.mismatches)) {
    logEntry.mismatches = diagnostics.mismatches.filter(
      (field: unknown) => typeof field === 'string' && /^[a-z]{1,32}$/.test(field)
    )
  }
  console.error(JSON.stringify(logEntry))
}

export async function runStoreFunction(
  request: Request,
  handler: (context: {
    env: Record<string, string | undefined>,
    service?: StoreServiceClient,
    body?: Record<string, unknown>,
    rawBody?: string,
    request: Request,
    authenticatedUser?: { id: string; email_confirmed_at?: string | null }
  }) => Promise<unknown>,
  {
    methods = ['POST'],
    bodyKind = 'json',
    maxBytes = 32 * 1024,
    needsDatabase = true,
    logClientErrorCodes = false
  } = {}
) {
  const origin = request.headers.get('origin') || ''
  if (!isCorsOriginAllowed(origin, allowedOrigins)) {
    return response(request, { error: 'Origin is not allowed.' }, 403)
  }
  if (request.method === 'OPTIONS') {
    return response(request, { ok: true })
  }
  if (!methods.includes(request.method)) {
    return response(request, { error: 'Method not allowed.' }, 405)
  }

  const env = readEnvironment()
  let context: {
    env: Record<string, string | undefined>,
    service?: StoreServiceClient,
    body?: Record<string, unknown>,
    rawBody?: string,
    request: Request,
    authenticatedUser?: { id: string; email_confirmed_at?: string | null }
  } = { env, request }
  if (needsDatabase) {
    try {
      context.service = getServiceClient(env)
    } catch (error) {
      return response(
        request,
        { error: error instanceof StoreCheckoutError ? error.message : 'Checkout is temporarily unavailable.' },
        error instanceof StoreCheckoutError ? error.status : 503
      )
    }
  }

  try {
    if (bodyKind !== 'none') {
      const text = await request.text()
      if (new TextEncoder().encode(text).byteLength > maxBytes) {
        return response(request, { error: 'The request is too large.' }, 413)
      }
      if (bodyKind === 'raw') {
        context.rawBody = text
      } else {
        context.body = parseJsonObject(text) || undefined
        if (!context.body) {
          return response(request, { error: 'The request body is not valid JSON.' }, 400)
        }
      }
    }
    const authorization = request.headers.get('authorization') || ''
    if (authorization.startsWith('Bearer ')) {
      const token = authorization.slice('Bearer '.length)
      if (token !== env.SUPABASE_ANON_KEY) {
        if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
          throw new StoreCheckoutError(
            'customer_auth_unavailable',
            'Checkout is temporarily unavailable.',
            503
          )
        }
        const authClient = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
          auth: { autoRefreshToken: false, persistSession: false }
        })
        const authResult = await authClient.auth.getUser(token).catch(() => {
          throw new StoreCheckoutError(
            'customer_auth_unavailable',
            'We could not verify your sign-in. Please try again.',
            503
          )
        })
        context.authenticatedUser = resolveStoreCheckoutAuthenticatedUser(authResult)
      }
    }
    const result = await handler(context)
    return response(request, result, 200)
  } catch (error) {
    if (error instanceof StoreCheckoutError) {
      if (error.status >= 500) logStoreCheckoutFailure(error)
      if (logClientErrorCodes && error.status < 500) {
        console.warn('Store webhook request rejected:', error.code)
      }
      return response(request, { error: error.message, code: error.code }, error.status)
    }
    const errorType = error instanceof Error && ['Error', 'TypeError', 'RangeError', 'SyntaxError', 'TimeoutError'].includes(error.name)
      ? error.name
      : 'unknown'
    console.error(JSON.stringify({
      event: 'store_checkout_unexpected_failure',
      errorType
    }))
    return response(request, { error: 'Checkout is temporarily unavailable.' }, 503)
  }
}
