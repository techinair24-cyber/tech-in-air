const corsResponseHeaders = {
  'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
  Vary: 'Origin',
}

export function parseCorsAllowedOrigins(configuredOrigins) {
  const origins = new Set()
  if (typeof configuredOrigins !== 'string' || configuredOrigins.trim() === '') return origins

  for (const value of configuredOrigins.split(',')) {
    const origin = value.trim()
    if (!origin) continue
    let parsed
    try {
      parsed = new URL(origin)
    } catch {
      throw new Error('The CORS origin configuration is invalid.')
    }
    const isLocalHttp = parsed.protocol === 'http:'
      && ['localhost', '127.0.0.1'].includes(parsed.hostname)
    if (parsed.origin !== origin || (parsed.protocol !== 'https:' && !isLocalHttp)) {
      throw new Error('The CORS origin configuration is invalid.')
    }
    origins.add(origin)
  }
  return origins
}

export function getStoreCheckoutAllowedOrigins(configuredOrigins) {
  const configured = typeof configuredOrigins === 'string' ? configuredOrigins.trim() : ''
  return parseCorsAllowedOrigins(configured || 'https://tech-in-air.vercel.app')
}

export function isCorsOriginAllowed(origin, allowedOrigins) {
  return !origin || allowedOrigins.has(origin)
}

export function getCorsHeaders(origin, allowedOrigins) {
  const headers = { ...corsResponseHeaders }
  if (origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin
  return headers
}
