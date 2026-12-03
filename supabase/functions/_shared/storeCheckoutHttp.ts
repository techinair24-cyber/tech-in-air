import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  getCorsHeaders,
  getStoreCheckoutAllowedOrigins,
  isCorsOriginAllowed
} from './cors.mjs'
import { StoreCheckoutError, parseJsonObject } from './storeCheckoutCore.mjs'

const allowedOrigins = getStoreCheckoutAllowedOrigins(Deno.env.get('STORE_ALLOWED_ORIGINS'))

const allowedHeaders = [
  'authorization',
  'apikey',
  'x-client-info',
  'content-type',
  'idempotency-key',
  'x-store-order-token',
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
    SUPABASE_SERVICE_ROLE_KEY: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
    RAZORPAY_KEY_ID: Deno.env.get('RAZORPAY_KEY_ID'),
    RAZORPAY_KEY_SECRET: Deno.env.get('RAZORPAY_KEY_SECRET'),
    RAZORPAY_WEBHOOK_SECRET: Deno.env.get('RAZORPAY_WEBHOOK_SECRET'),
    STORE_PAYMENTS_ENABLED: Deno.env.get('STORE_PAYMENTS_ENABLED'),
    STORE_TERMS_POLICY_VERSION: Deno.env.get('STORE_TERMS_POLICY_VERSION'),
    STORE_PRIVACY_POLICY_VERSION: Deno.env.get('STORE_PRIVACY_POLICY_VERSION'),
    STORE_CANCEL_REFUND_POLICY_VERSION: Deno.env.get('STORE_CANCEL_REFUND_POLICY_VERSION'),
    STORE_CHECKOUT_SCHEMA_READY: Deno.env.get('STORE_CHECKOUT_SCHEMA_READY')
  }
}

function getServiceClient(env) {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new StoreCheckoutError('service_not_configured', 'Checkout is temporarily unavailable.', 503)
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false }
  })
}

export async function runStoreFunction(
  request: Request,
  handler: (context: {
    env: Record<string, string | undefined>,
    service?: ReturnType<typeof createClient>,
    body?: Record<string, unknown>,
    rawBody?: string,
    request: Request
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
    service?: ReturnType<typeof createClient>,
    body?: Record<string, unknown>,
    rawBody?: string,
    request: Request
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
    const result = await handler(context)
    return response(request, result, 200)
  } catch (error) {
    if (error instanceof StoreCheckoutError) {
      if (logClientErrorCodes && error.status < 500) {
        console.warn('Store webhook request rejected:', error.code)
      }
      return response(request, { error: error.message, code: error.code }, error.status)
    }
    console.error('Store checkout request failed:', error?.code || error?.name || 'unknown')
    return response(request, { error: 'Checkout is temporarily unavailable.' }, 503)
  }
}
