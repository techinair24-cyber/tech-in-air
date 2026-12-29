export class MetaWebhookError extends Error {
  constructor(message, status = 400, code = 'invalid_request') {
    super(message)
    this.status = status
    this.code = code
  }
}

function textValue(value, maxLength) {
  return typeof value === 'string'
    ? value.slice(0, maxLength)
    : ''
}

function timingSafeEqual(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string') return false
  let difference = first.length ^ second.length
  for (let index = 0; index < Math.max(first.length, second.length); index += 1) {
    difference |= (first.charCodeAt(index) || 0) ^ (second.charCodeAt(index) || 0)
  }
  return difference === 0
}

export function verifyMetaChallenge(url, configuredToken) {
  const parsed = new URL(url)
  const mode = parsed.searchParams.get('hub.mode')
  const suppliedToken = parsed.searchParams.get('hub.verify_token')
  const challenge = parsed.searchParams.get('hub.challenge')

  if (
    mode !== 'subscribe'
    || !configuredToken
    || !timingSafeEqual(suppliedToken || '', configuredToken)
    || !challenge
  ) {
    throw new MetaWebhookError('Webhook verification failed.', 403, 'invalid_verification')
  }

  return challenge
}

export async function verifyMetaSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret) {
    throw new MetaWebhookError('Webhook signature validation is not configured.', 503, 'signature_not_configured')
  }
  if (!/^sha256=[a-f0-9]{64}$/i.test(signatureHeader || '')) {
    throw new MetaWebhookError('Invalid webhook signature.', 403, 'invalid_signature')
  }

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(appSecret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const digest = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(rawBody))
  const actual = `sha256=${Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')}`
  const supplied = signatureHeader.toLowerCase()

  if (!timingSafeEqual(actual, supplied)) {
    throw new MetaWebhookError('Invalid webhook signature.', 403, 'invalid_signature')
  }
}

export function extractMetaEvents(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return []

  const events = []
  const entries = Array.isArray(payload.entry) ? payload.entry : []

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue
    const entryId = textValue(entry.id, 128)
    const entryTime = Number.isFinite(Number(entry.time)) ? Number(entry.time) : null
    const changes = Array.isArray(entry.changes) ? entry.changes : []

    for (const change of changes) {
      if (!change || typeof change !== 'object') continue
      const value = change.value && typeof change.value === 'object' ? change.value : {}
      const messaging = Array.isArray(value.messages) ? value.messages : []
      const statuses = Array.isArray(value.statuses) ? value.statuses : []

      for (const message of messaging) {
        if (!message || typeof message !== 'object') continue
        const messageId = textValue(message.id, 256)
        if (!messageId) continue
        events.push({
          providerEventId: `message:${entryId}:${messageId}`,
          eventType: 'incoming_message',
          payload: {
            entryId,
            entryTime,
            metadata: value.metadata && typeof value.metadata === 'object' ? value.metadata : null,
            sender: message.from ? textValue(message.from, 128) : null,
            recipient: value.metadata?.phone_number_id ? textValue(value.metadata.phone_number_id, 128) : null,
            messageId,
            timestamp: textValue(message.timestamp, 32),
            messageType: textValue(message.type, 64),
            message,
          },
        })
      }

      for (const status of statuses) {
        if (!status || typeof status !== 'object') continue
        const statusId = textValue(status.id, 256)
        if (!statusId) continue
        const statusName = textValue(status.status, 32)
        const recipient = textValue(status.recipient_id, 128)
        const timestamp = textValue(status.timestamp, 32)
        events.push({
          providerEventId: `status:${entryId}:${statusId}:${recipient}:${statusName}:${timestamp}`,
          eventType: 'delivery_status',
          payload: {
            entryId,
            entryTime,
            metadata: value.metadata && typeof value.metadata === 'object' ? value.metadata : null,
            messageId: statusId,
            recipient,
            status: statusName,
            timestamp,
            statusEvent: status,
          },
        })
      }
    }
  }

  return events
}

export async function claimMetaWebhookEvent(service, event) {
  const { data, error } = await service
    .from('tech_in_air_connect_webhook_events')
    .insert({
      provider: 'meta',
      provider_event_id: event.providerEventId,
      event_type: event.eventType,
      payload: event.payload,
      processing_status: 'received',
    })
    .select('id')
    .maybeSingle()

  if (!error) {
    return { duplicate: false, eventRowId: data?.id || null }
  }
  if (error.code === '23505') return { duplicate: true, eventRowId: null }
  throw new MetaWebhookError('Webhook event could not be stored safely.', 503, 'event_storage_failed')
}

export async function storeMetaWebhookEventDetails(service, event, eventRowId) {
  if (event.eventType === 'incoming_message') {
    const message = event.payload
    const { error } = await service
      .from('tech_in_air_connect_incoming_messages')
      .insert({
        webhook_event_id: eventRowId,
        meta_message_id: message.messageId,
        meta_sender_id: message.sender,
        meta_recipient_id: message.recipient,
        message_type: message.messageType || 'unknown',
        message_timestamp: message.timestamp || null,
        payload: message.message,
      })
    if (error && error.code !== '23505') {
      throw new MetaWebhookError('Incoming message could not be stored safely.', 503, 'message_storage_failed')
    }
  }

  if (event.eventType === 'delivery_status') {
    const status = event.payload
    const { error } = await service
      .from('tech_in_air_connect_delivery_statuses')
      .insert({
        webhook_event_id: eventRowId,
        meta_message_id: status.messageId,
        meta_recipient_id: status.recipient,
        delivery_status: status.status || 'unknown',
        status_timestamp: status.timestamp || null,
        payload: status.statusEvent,
      })
    if (error && error.code !== '23505') {
      throw new MetaWebhookError('Delivery status could not be stored safely.', 503, 'status_storage_failed')
    }
  }
}
