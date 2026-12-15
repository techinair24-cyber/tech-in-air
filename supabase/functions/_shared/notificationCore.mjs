export const NOTIFICATION_EVENT_TEMPLATES = {
  welcome: { emailSubject: 'Welcome to Tech in Air', whatsappTemplate: null },
  order_confirmation: { emailSubject: 'Your Tech in Air order is confirmed', whatsappTemplate: 'order_confirmation' },
  payment_successful: { emailSubject: 'Payment confirmed', whatsappTemplate: 'payment_confirmation' },
  payment_failed: { emailSubject: 'Payment unsuccessful', whatsappTemplate: null },
  requirements_received: { emailSubject: 'Your requirements have been received', whatsappTemplate: null },
  project_accepted: { emailSubject: 'Your project has been accepted', whatsappTemplate: null },
  project_in_progress: { emailSubject: 'Your project is in progress', whatsappTemplate: null },
  ready_for_delivery: { emailSubject: 'Your order is ready for delivery', whatsappTemplate: 'ready_for_delivery' },
  order_delivered: { emailSubject: 'Your order has been delivered', whatsappTemplate: 'order_delivered' },
  order_completed: { emailSubject: 'Your order is complete', whatsappTemplate: null },
  order_cancelled: { emailSubject: 'Your order was cancelled', whatsappTemplate: null },
  refund_processed: { emailSubject: 'Refund processed', whatsappTemplate: 'refund_processed' },
  account_security: { emailSubject: 'Account security notification', whatsappTemplate: null },
  account_deletion_requested: { emailSubject: 'Account deletion request received', whatsappTemplate: null }
}

export const MAX_NOTIFICATION_ATTEMPTS = 5

export async function notificationProcessorSecretMatches(expected, supplied) {
  if (typeof expected !== 'string' || typeof supplied !== 'string' ||
      !expected || !supplied || expected.length > 1024 || supplied.length > 1024) {
    return false
  }
  const encoder = new TextEncoder()
  const [expectedDigest, suppliedDigest] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
    crypto.subtle.digest('SHA-256', encoder.encode(supplied))
  ])
  const expectedBytes = new Uint8Array(expectedDigest)
  const suppliedBytes = new Uint8Array(suppliedDigest)
  let difference = 0
  for (let index = 0; index < expectedBytes.length; index += 1) {
    difference |= expectedBytes[index] ^ suppliedBytes[index]
  }
  return difference === 0
}

export function getStaleNotificationState(attempts) {
  const exhausted = attempts >= MAX_NOTIFICATION_ATTEMPTS
  return {
    status: exhausted ? 'failed' : 'pending',
    historyStatus: exhausted ? 'failed' : 'retry_scheduled'
  }
}

const EVENT_COPY = {
  welcome: {
    heading: 'Welcome to Tech in Air',
    message: 'Your email is verified and your customer account is ready.'
  },
  order_confirmation: {
    heading: 'Your order is confirmed',
    message: 'We have received your order and will keep you updated as it progresses.'
  },
  payment_successful: {
    heading: 'Payment confirmed',
    message: 'Your payment was successful. Thank you for choosing Tech in Air.'
  },
  payment_failed: {
    heading: 'Payment not completed',
    message: 'We could not confirm your payment. Please review the payment status before trying again.'
  },
  requirements_received: {
    heading: 'Requirements received',
    message: 'We have received the requirements for your order and will review them shortly.'
  },
  project_accepted: {
    heading: 'Your order has been accepted',
    message: 'Your project has been accepted and is moving into the next stage.'
  },
  project_in_progress: {
    heading: 'Work is in progress',
    message: 'Our team is working on your order.'
  },
  ready_for_delivery: {
    heading: 'Ready for delivery',
    message: 'Your order is ready for delivery.'
  },
  order_delivered: {
    heading: 'Your order has been delivered',
    message: 'Your order has been marked as delivered.'
  },
  order_completed: {
    heading: 'Your order is complete',
    message: 'Your order has been completed. Thank you for working with Tech in Air.'
  },
  order_cancelled: {
    heading: 'Your order was cancelled',
    message: 'Your order has been cancelled. Contact us if you need help.'
  },
  refund_processed: {
    heading: 'Refund processed',
    message: 'A refund has been processed for your order. Your bank may take additional time to post it.'
  },
  account_security: {
    heading: 'Account security update',
    message: 'There has been an update to your Tech in Air account security.'
  },
  account_deletion_requested: {
    heading: 'Account deletion request received',
    message: 'We received your account deletion request. Your account and order records have not been deleted by submitting this request.'
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatAmount(amountPaise, currency = 'INR') {
  const amount = Number(amountPaise)
  if (!Number.isFinite(amount)) return ''
  return `${currency} ${(amount / 100).toFixed(2)}`
}

function statusLabel(value) {
  return typeof value === 'string' && value
    ? value.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
    : 'Not available'
}

export function notificationEventKey(orderId, eventType, channel) {
  if (
    typeof orderId !== 'string' ||
    orderId.length === 0 ||
    typeof eventType !== 'string' ||
    eventType.length === 0 ||
    typeof eventType !== 'string' ||
    !['email', 'whatsapp'].includes(channel)
  ) return null
  return `${channel}:${orderId}:${eventType}`
}

/**
 * @param {{
 *   eventType: string,
 *   customerName?: string | null,
 *   orderNumber?: string | null,
 *   status?: string | null,
 *   order?: {
 *     order_number?: string | null,
 *     orderNumber?: string,
 *     payment_status?: string | null,
 *     paymentStatus?: string,
 *     order_status?: string | null,
 *     orderStatus?: string,
 *     currency?: string | null,
 *     total_paise?: number | null,
 *     totalPaise?: number,
 *     subtotal_paise?: number | null,
 *     subtotalPaise?: number,
 *     discount_paise?: number | null,
 *     discountPaise?: number,
 *     coupon_code?: string | null,
 *     couponCode?: string,
 *     customer_requirements?: string | null,
 *     customerRequirements?: string
 *   } | null,
 *   items?: Array<Record<string, unknown>>,
 *   refundAmountPaise?: number | null
 * }} params
 */
export function buildTextEmailTemplate({
  eventType,
  customerName,
  orderNumber,
  status,
  order = null,
  items = [],
  refundAmountPaise
}) {
  const template = NOTIFICATION_EVENT_TEMPLATES[eventType]
  const copy = EVENT_COPY[eventType]
  if (!template || !copy) return null
  const name = typeof customerName === 'string' && customerName.trim()
    ? customerName.trim()
    : 'Customer'
  const number = orderNumber || order?.order_number || order?.orderNumber
  const paymentStatus = order?.payment_status || order?.paymentStatus
  const orderStatus = order?.order_status || order?.orderStatus
  const currency = order?.currency || 'INR'
  const total = formatAmount(order?.total_paise ?? order?.totalPaise, currency)
  const subtotal = formatAmount(order?.subtotal_paise ?? order?.subtotalPaise, currency)
  const discount = formatAmount(order?.discount_paise ?? order?.discountPaise, currency)
  const couponCode = order?.coupon_code || order?.couponCode
  const paymentStatusLabel = paymentStatus === 'free'
    ? 'No payment due (fully discounted)'
    : statusLabel(paymentStatus || status)
  const requirement = order?.customer_requirements || order?.customerRequirements
  const safeItems = Array.isArray(items) ? items : []
  const itemLines = safeItems.map((item) => {
    const itemName = item?.product_name || item?.productName || 'Order item'
    const quantity = item?.quantity || 1
    const lineTotal = formatAmount(
      item?.total_price_paise ?? item?.totalPricePaise,
      currency
    )
    return `- ${itemName} x ${quantity}${lineTotal ? ` — ${lineTotal}` : ''}`
  })
  const details = []
  if (number) details.push(`Order: ${number}`)
  if (paymentStatus || status) details.push(`Payment status: ${paymentStatusLabel}`)
  if (orderStatus) details.push(`Order status: ${statusLabel(orderStatus)}`)
  if (subtotal && couponCode) details.push(`Original subtotal: ${subtotal}`)
  if (discount && couponCode) details.push(`Coupon ${couponCode} discount: ${discount}`)
  if (total) details.push(`Order total: ${total}`)
  if (refundAmountPaise != null) {
    const refundAmount = formatAmount(refundAmountPaise, currency)
    if (refundAmount) details.push(`Refund amount: ${refundAmount}`)
  }
  if (itemLines.length) details.push('', 'Items:', ...itemLines)
  if (eventType === 'requirements_received' && requirement) {
    details.push('', 'Requirements:', requirement)
  }
  const accountUrl = 'https://tech-in-air.vercel.app/account/orders'
  const storeUrl = 'https://tech-in-air.vercel.app/store'
  const contactUrl = 'https://tech-in-air.vercel.app/contact'
  const actionUrl = eventType === 'welcome' ? storeUrl : accountUrl
  const actionLabel = eventType === 'welcome' ? 'Explore the Store' : 'View your account'
  const text = [
    `Hello ${name},`,
    '',
    copy.message,
    ...(number ? ['', ...details] : []),
    '',
    `${actionLabel}: ${actionUrl}`,
    `For support, visit ${contactUrl}.`,
    '',
    'Tech in Air'
  ].join('\n')
  const htmlItems = safeItems.map((item) => {
    const itemName = item?.product_name || item?.productName || 'Order item'
    const quantity = item?.quantity || 1
    const lineTotal = formatAmount(
      item?.total_price_paise ?? item?.totalPricePaise,
      currency
    )
    return `<tr><td style="padding:10px 0;border-bottom:1px solid #e8edf4;color:#263247">${escapeHtml(itemName)} <span style="color:#68758a">× ${escapeHtml(quantity)}</span></td><td align="right" style="padding:10px 0;border-bottom:1px solid #e8edf4;color:#263247;white-space:nowrap">${escapeHtml(lineTotal)}</td></tr>`
  }).join('')
  const htmlDetails = number ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin:22px 0">
      <tr><td style="padding:8px 0;color:#68758a">Order number</td><td align="right" style="padding:8px 0;font-weight:700;color:#17233b">${escapeHtml(number)}</td></tr>
      ${paymentStatus || status ? `<tr><td style="padding:8px 0;color:#68758a">Payment status</td><td align="right" style="padding:8px 0;color:#17233b">${escapeHtml(paymentStatusLabel)}</td></tr>` : ''}
      ${orderStatus ? `<tr><td style="padding:8px 0;color:#68758a">Order status</td><td align="right" style="padding:8px 0;color:#17233b">${escapeHtml(statusLabel(orderStatus))}</td></tr>` : ''}
      ${subtotal && couponCode ? `<tr><td style="padding:8px 0;color:#68758a">Original subtotal</td><td align="right" style="padding:8px 0;color:#17233b">${escapeHtml(subtotal)}</td></tr>` : ''}
      ${discount && couponCode ? `<tr><td style="padding:8px 0;color:#68758a">Coupon ${escapeHtml(couponCode)} discount</td><td align="right" style="padding:8px 0;color:#17233b">${escapeHtml(discount)}</td></tr>` : ''}
      ${total ? `<tr><td style="padding:8px 0;color:#68758a">Order total</td><td align="right" style="padding:8px 0;font-weight:700;color:#17233b">${escapeHtml(total)}</td></tr>` : ''}
      ${refundAmountPaise != null ? `<tr><td style="padding:8px 0;color:#68758a">Refund amount</td><td align="right" style="padding:8px 0;color:#17233b">${escapeHtml(formatAmount(refundAmountPaise, currency))}</td></tr>` : ''}
      ${htmlItems ? `<tr><td colspan="2" style="padding-top:10px"><strong style="color:#17233b">Items</strong></td></tr>${htmlItems}` : ''}
    </table>
    ${eventType === 'requirements_received' && requirement ? `<div style="background:#f4f7fb;border-radius:10px;padding:14px;margin:18px 0"><strong>Requirements</strong><p style="margin:8px 0 0;white-space:pre-wrap">${escapeHtml(requirement)}</p></div>` : ''}
  ` : ''
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(template.emailSubject)}</title>
<style>@media only screen and (max-width:600px){.email-card{padding:24px!important}.email-shell{padding:12px!important}.email-title{font-size:24px!important}}</style></head>
<body style="margin:0;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#263247">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f6fa"><tr><td align="center" class="email-shell" style="padding:32px 16px">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px">
      <tr><td style="padding:0 8px 16px;font-weight:800;letter-spacing:.04em;color:#1458c8">TECH IN AIR</td></tr>
      <tr><td class="email-card" style="background:#fff;border:1px solid #e4eaf2;border-radius:16px;padding:36px">
        <h1 class="email-title" style="font-size:28px;line-height:1.25;margin:0 0 16px;color:#17233b">${escapeHtml(copy.heading)}</h1>
        <p style="font-size:16px;line-height:1.6;margin:0 0 12px">Hello ${escapeHtml(name)},</p>
        <p style="font-size:15px;line-height:1.7;margin:0;color:#526078">${escapeHtml(copy.message)}</p>
        ${htmlDetails}
        <p style="margin:24px 0"><a href="${actionUrl}" style="display:inline-block;background:#1458c8;color:#fff;text-decoration:none;padding:13px 20px;border-radius:9px;font-weight:700">${actionLabel}</a></p>
        <p style="font-size:13px;line-height:1.6;color:#68758a;margin:22px 0 0">Need help? <a href="${contactUrl}" style="color:#1458c8">Contact Tech in Air</a>.</p>
      </td></tr>
      <tr><td style="padding:18px 8px;color:#7a8798;font-size:12px">Tech in Air · <a href="https://tech-in-air.vercel.app" style="color:#68758a">tech-in-air.vercel.app</a></td></tr>
    </table>
  </td></tr></table>
</body></html>`

  return {
    subject: template.emailSubject,
    text,
    html
  }
}
