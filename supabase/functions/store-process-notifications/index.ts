import { createClient } from 'npm:@supabase/supabase-js@2'
import {
  buildTextEmailTemplate,
  getStaleNotificationState,
  MAX_NOTIFICATION_ATTEMPTS,
  notificationProcessorSecretMatches,
  NOTIFICATION_EVENT_TEMPLATES
} from '../_shared/notificationCore.mjs'
import { sendGmailEmail } from '../_shared/gmailProvider.mjs'

type NotificationOrder = {
  order_number: string
  customer_name: string
  customer_email: string
  payment_status: string
  order_status: string
  currency: string
  total_paise: number
  subtotal_paise: number
  discount_paise: number
  coupon_code: string | null
  customer_requirements: string | null
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed.' }), { status: 405 })
  }

  const secret = Deno.env.get('STORE_NOTIFICATION_PROCESSOR_SECRET') || ''
  const supplied = request.headers.get('x-store-notification-secret') || ''
  if (!await notificationProcessorSecretMatches(secret, supplied)) {
    return new Response(JSON.stringify({ error: 'Unauthorized.' }), { status: 401 })
  }

  const url = Deno.env.get('SUPABASE_URL')
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'Notification processor unavailable.' }), { status: 503 })
  }
  const service = createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  })

  const emailEnabled = Deno.env.get('STORE_EMAIL_NOTIFICATIONS_ENABLED') === 'true'
  const whatsappEnabled = Deno.env.get('STORE_WHATSAPP_NOTIFICATIONS_ENABLED') === 'true'
  if (!emailEnabled && !whatsappEnabled) {
    return new Response(JSON.stringify({ status: 'disabled', processed: 0 }), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    })
  }

  const now = new Date().toISOString()
  const staleBefore = new Date(Date.now() - 15 * 60 * 1000).toISOString()
  const { data: staleProcessing, error: staleError } = await service
    .from('store_notification_outbox')
    .select('id,attempts')
    .eq('status', 'processing')
    .lt('updated_at', staleBefore)
    .limit(20)
  if (staleError) {
    return new Response(JSON.stringify({ error: 'Notification queue unavailable.' }), { status: 503 })
  }

  for (const staleItem of staleProcessing || []) {
    const attempts = Number(staleItem.attempts) || 0
    const recoveredState = getStaleNotificationState(attempts)
    const { data: recovered, error: recoveryError } = await service
      .from('store_notification_outbox')
      .update({
        status: recoveredState.status,
        next_attempt_at: now,
        last_error: 'notification_processing_timeout',
        updated_at: now
      })
      .eq('id', staleItem.id)
      .eq('status', 'processing')
      .lt('updated_at', staleBefore)
      .select('id')
      .maybeSingle()
    if (recoveryError) {
      return new Response(JSON.stringify({ error: 'Notification queue unavailable.' }), { status: 503 })
    }
    if (!recovered) continue

    const { error: recoveryHistoryError } = await service
      .from('store_notification_delivery_history')
      .insert({
        outbox_id: staleItem.id,
        status: recoveredState.historyStatus,
        error_code: 'notification_processing_timeout'
      })
    if (recoveryHistoryError) {
      return new Response(JSON.stringify({ error: 'Notification history unavailable.' }), { status: 503 })
    }
  }

  const { data: pending, error } = await service
    .from('store_notification_outbox')
    .select('id,customer_id,order_id,channel,event_type,payload,attempts')
    .eq('status', 'pending')
    .lte('next_attempt_at', now)
    .lt('attempts', MAX_NOTIFICATION_ATTEMPTS)
    .limit(20)
  if (error) {
    return new Response(JSON.stringify({ error: 'Notification queue unavailable.' }), { status: 503 })
  }

  let processed = 0
  for (const item of pending || []) {
    if ((item.channel === 'email' && !emailEnabled) ||
        (item.channel === 'whatsapp' && !whatsappEnabled)) continue

    const { data: claimed, error: claimError } = await service
      .from('store_notification_outbox')
      .update({
        status: 'processing',
        attempts: (item.attempts || 0) + 1,
        updated_at: new Date().toISOString()
      })
      .eq('id', item.id)
      .eq('status', 'pending')
      .select('id')
      .maybeSingle()
    if (claimError) {
      return new Response(JSON.stringify({ error: 'Notification queue unavailable.' }), { status: 503 })
    }
    if (!claimed) continue

    let sent = false
    let providerMessageId: string | null = null
    let errorCode: string | null = null

    if (item.channel === 'email') {
      let customer: { full_name: string | null } | null = null
      let customerError = false
      let authError = false
      let recipient: string | null = null
      if (item.customer_id) {
        const customerResult = await service
          .from('customer_profiles')
          .select('full_name')
          .eq('id', item.customer_id)
          .maybeSingle()
        customer = customerResult.data
        customerError = Boolean(customerResult.error)
        const authResult = await service.auth.admin.getUserById(item.customer_id)
        recipient = authResult.data?.user?.email || null
        authError = Boolean(authResult.error)
      }

      let order: NotificationOrder | null = null
      let items: Array<Record<string, unknown>> = []
      let refundAmountPaise: number | null = null
      let orderError = false
      let itemsError = false
      let paymentError = false

      if (item.order_id) {
        const orderResult = await service
          .from('store_orders')
          .select('order_number,customer_name,customer_email,payment_status,order_status,currency,total_paise,subtotal_paise,discount_paise,coupon_code,customer_requirements')
          .eq('id', item.order_id)
          .maybeSingle()
        order = orderResult.data
        orderError = Boolean(orderResult.error)

        if (!item.customer_id) recipient = order?.customer_email || null

        const itemsResult = await service
          .from('store_order_items')
          .select('product_name,quantity,total_price_paise')
          .eq('order_id', item.order_id)
          .order('created_at', { ascending: true })
        items = itemsResult.data || []
        itemsError = Boolean(itemsResult.error)

        const paymentResult = await service
          .from('store_payments')
          .select('refunded_amount_paise')
          .eq('order_id', item.order_id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
        refundAmountPaise = paymentResult.data?.refunded_amount_paise ?? null
        paymentError = Boolean(paymentResult.error)
      }

      const template = buildTextEmailTemplate({
        eventType: item.event_type,
        customerName: customer?.full_name || order?.customer_name,
        order: order || null,
        items,
        refundAmountPaise
      })
      if (!recipient ||
          (item.customer_id && (customerError || authError || !customer)) ||
          orderError || (item.order_id && !order) ||
          itemsError || paymentError || !template) {
        errorCode = !template ? 'email_template_unavailable' : 'email_data_unavailable'
      } else {
        const delivery = await sendGmailEmail({
          to: recipient,
          subject: template.subject,
          text: template.text,
          html: template.html,
          env: {
            GMAIL_CLIENT_ID: Deno.env.get('GMAIL_CLIENT_ID'),
            GMAIL_CLIENT_SECRET: Deno.env.get('GMAIL_CLIENT_SECRET'),
            GMAIL_REFRESH_TOKEN: Deno.env.get('GMAIL_REFRESH_TOKEN'),
            GMAIL_SENDER_EMAIL: Deno.env.get('GMAIL_SENDER_EMAIL')
          }
        })
        sent = delivery.ok
        providerMessageId = delivery.ok ? delivery.messageId : null
        errorCode = delivery.ok ? null : (delivery.errorCode ?? null)
      }
    } else {
      const token = Deno.env.get('WHATSAPP_ACCESS_TOKEN')
      const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')
      const apiVersion = Deno.env.get('WHATSAPP_API_VERSION') || 'v22.0'
      const { data: customer } = await service
        .from('customer_profiles')
        .select('full_name,mobile_phone')
        .eq('id', item.customer_id)
        .maybeSingle()
      const templateName =
        NOTIFICATION_EVENT_TEMPLATES[
          item.event_type as keyof typeof NOTIFICATION_EVENT_TEMPLATES
        ]?.whatsappTemplate
      if (!token || !phoneNumberId || !customer?.mobile_phone || !templateName) {
        errorCode = 'whatsapp_configuration_incomplete'
      } else {
        try {
          const response = await fetch(
            `https://graph.facebook.com/${apiVersion}/${phoneNumberId}/messages`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                to: customer.mobile_phone.replace(/[^0-9]/g, ''),
                type: 'template',
                template: {
                  name: templateName,
                  language: { code: 'en' }
                }
              })
            }
          )
          if (response.ok) {
            sent = true
            const responseData = await response.json().catch(() => null)
            providerMessageId = typeof responseData?.messages?.[0]?.id === 'string'
              ? responseData.messages[0].id
              : null
          } else {
            errorCode = 'whatsapp_provider_failed'
          }
        } catch {
          errorCode = 'whatsapp_provider_failed'
        }
      }
    }

    if (sent) {
      const { error: updateError } = await service.from('store_notification_outbox').update({
        status: 'sent',
        provider_message_id: providerMessageId,
        sent_at: new Date().toISOString(),
        last_error: null,
        updated_at: new Date().toISOString()
      }).eq('id', item.id)
      if (updateError) {
        return new Response(JSON.stringify({ error: 'Notification queue unavailable.' }), { status: 503 })
      }
      const { error: historyError } = await service.from('store_notification_delivery_history').insert({
        outbox_id: item.id,
        status: 'sent',
        provider_message_id: providerMessageId
      })
      if (historyError) {
        return new Response(JSON.stringify({ error: 'Notification history unavailable.' }), { status: 503 })
      }
    } else {
      const attempts = (item.attempts || 0) + 1
      const retryDelayMinutes = Math.min(60, 5 * 2 ** Math.max(0, attempts - 1))
      const exhausted = attempts >= MAX_NOTIFICATION_ATTEMPTS
      const { error: updateError } = await service.from('store_notification_outbox').update({
        status: exhausted ? 'failed' : 'pending',
        next_attempt_at: exhausted
          ? now
          : new Date(Date.now() + retryDelayMinutes * 60 * 1000).toISOString(),
        last_error: errorCode,
        updated_at: new Date().toISOString()
      }).eq('id', item.id)
      if (updateError) {
        return new Response(JSON.stringify({ error: 'Notification queue unavailable.' }), { status: 503 })
      }
      const { error: historyError } = await service.from('store_notification_delivery_history').insert({
        outbox_id: item.id,
        status: exhausted ? 'failed' : 'retry_scheduled',
        error_code: errorCode
      })
      if (historyError) {
        return new Response(JSON.stringify({ error: 'Notification history unavailable.' }), { status: 503 })
      }
    }
    processed += 1
  }

  return new Response(JSON.stringify({ status: 'processed', processed }), {
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  })
})
