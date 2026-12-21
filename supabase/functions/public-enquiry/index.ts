import { createClient } from 'npm:@supabase/supabase-js@2'
import { RequestError, validateEnquiry } from './core.mjs'

const allowedOrigins = new Set([
  'https://tech-in-air.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

function response(request: Request, body: unknown, status = 200) {
  const origin = request.headers.get('origin') || ''
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Access-Control-Allow-Origin': allowedOrigins.has(origin) ? origin : 'null',
      'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      'Content-Type': 'application/json',
    },
  })
}

async function hashIdentifier(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`public-enquiry:${value}`))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') || ''
  if (request.method === 'OPTIONS') {
    if (!allowedOrigins.has(origin)) return response(request, { error: 'Origin is not allowed.' }, 403)
    return response(request, { ok: true })
  }
  if (request.method !== 'POST') return response(request, { error: 'Method not allowed.' }, 405)
  if (origin && !allowedOrigins.has(origin)) return response(request, { error: 'Origin is not allowed.' }, 403)

  let body: Record<string, unknown>
  try {
    const text = await request.text()
    if (text.length > 20 * 1024) return response(request, { error: 'Request is too large.' }, 413)
    const parsed = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return response(request, { error: 'A JSON object is required.' }, 400)
    }
    body = parsed as Record<string, unknown>
  } catch {
    return response(request, { error: 'The request body is not valid JSON.' }, 400)
  }

  try {
    const input = validateEnquiry(body)
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      throw new RequestError('The enquiry service is not configured.', 500)
    }

    const clientIdentifier = request.headers.get('cf-connecting-ip')
      || request.headers.get('x-real-ip')
      || request.headers.get('x-forwarded-for')?.split(',').pop()?.trim()
      || 'unknown'
    const keyHash = await hashIdentifier(clientIdentifier)
    const service = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await service.rpc('submit_public_enquiry', {
      p_key_hash: keyHash,
      p_customer_name: input.customerName,
      p_email: input.email,
      p_phone: input.phone,
      p_organization: input.organization,
      p_service_requested: input.serviceRequested,
      p_requirements: input.requirements,
      p_estimated_budget_minor: input.estimatedBudgetMinor,
      p_source: input.source,
    })
    if (error) {
      throw new RequestError('Unable to accept this enquiry right now. Please try WhatsApp or contact Tech In Air directly.', 503)
    }
    if (data?.rateLimited) {
      return response(request, { error: 'Too many enquiries were submitted. Please try again later.' }, 429)
    }
    if (data?.accepted !== true) {
      throw new RequestError('The enquiry service did not confirm acceptance.', 503)
    }
    return response(request, { accepted: true }, 201)
  } catch (error) {
    if (error instanceof RequestError) return response(request, { error: error.message }, error.status)
    return response(request, { error: 'Unable to accept this enquiry. Please try again later.' }, 500)
  }
})
