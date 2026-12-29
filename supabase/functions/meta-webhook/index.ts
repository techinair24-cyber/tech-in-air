import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  claimMetaWebhookEvent,
  extractMetaEvents,
  MetaWebhookError,
  storeMetaWebhookEventDetails,
  verifyMetaChallenge,
  verifyMetaSignature,
} from '../_shared/metaWebhookCore.mjs'

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'content-type, x-hub-signature-256',
      },
    })
  }

  try {
    if (request.method === 'GET') {
      const challenge = verifyMetaChallenge(
        request.url,
        Deno.env.get('META_WEBHOOK_VERIFY_TOKEN') || ''
      )
      return new Response(challenge, {
        status: 200,
        headers: { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store' },
      })
    }

    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Method not allowed.' }, 405)
    }

    const rawBody = await request.text()
    if (new TextEncoder().encode(rawBody).byteLength > 256 * 1024) {
      return jsonResponse({ error: 'The webhook request is too large.' }, 413)
    }

    await verifyMetaSignature(
      rawBody,
      request.headers.get('x-hub-signature-256') || '',
      Deno.env.get('META_APP_SECRET') || ''
    )

    let payload: unknown
    try {
      payload = JSON.parse(rawBody)
    } catch {
      throw new MetaWebhookError('The webhook body is not valid JSON.', 400, 'invalid_json')
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      throw new MetaWebhookError('Webhook storage is not configured.', 503, 'storage_not_configured')
    }

    const service = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const events = extractMetaEvents(payload)
    let accepted = 0
    let duplicates = 0

    for (const event of events) {
      const claim = await claimMetaWebhookEvent(service, event)
      if (claim.duplicate) {
        duplicates += 1
        continue
      }
      await storeMetaWebhookEventDetails(service, event, claim.eventRowId)
      accepted += 1
    }

    return jsonResponse({ received: true, accepted, duplicates })
  } catch (error) {
    if (error instanceof MetaWebhookError) {
      return jsonResponse({ error: error.message, code: error.code }, error.status)
    }
    console.error(JSON.stringify({ event: 'meta_webhook_unexpected_failure' }))
    return jsonResponse({ error: 'Webhook could not be processed.' }, 503)
  }
})
