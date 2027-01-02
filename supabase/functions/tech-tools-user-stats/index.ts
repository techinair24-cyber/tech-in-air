import { createClient } from 'npm:@supabase/supabase-js@2'

const allowedOrigins = new Set([
  'https://tech-in-air.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
])

let memoryCount: number | null = null
let memoryFetchedAt = 0
const CACHE_TTL_MS = 60_000

function jsonResponse(request: Request, body: unknown, status = 200) {
  const origin = request.headers.get('origin') || ''
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Access-Control-Allow-Origin': allowedOrigins.has(origin) ? origin : 'null',
      'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=60',
      Vary: 'Origin',
      'Content-Type': 'application/json',
    },
  })
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') || ''
  if (request.method === 'OPTIONS') {
    if (origin && !allowedOrigins.has(origin)) {
      return jsonResponse(request, { error: 'Origin is not allowed.' }, 403)
    }
    return jsonResponse(request, { ok: true })
  }
  if (request.method !== 'POST') {
    return jsonResponse(request, { error: 'Method not allowed.' }, 405)
  }
  if (origin && !allowedOrigins.has(origin)) {
    return jsonResponse(request, { error: 'Origin is not allowed.' }, 403)
  }

  const now = Date.now()
  if (memoryCount !== null && now - memoryFetchedAt < CACHE_TTL_MS) {
    return jsonResponse(request, { count: memoryCount })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse(request, { error: 'Statistics unavailable.' }, 503)
  }

  try {
    const service = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
    const { data, error } = await service.rpc('get_public_tech_tools_user_count')
    const normalizedCount = typeof data === 'string' ? Number(data) : data
    if (error || !Number.isInteger(normalizedCount) || normalizedCount < 0) {
      return jsonResponse(request, { error: 'Statistics unavailable.' }, 503)
    }

    memoryCount = normalizedCount
    memoryFetchedAt = now
    return jsonResponse(request, { count: normalizedCount })
  } catch {
    return jsonResponse(request, { error: 'Statistics unavailable.' }, 503)
  }
})
