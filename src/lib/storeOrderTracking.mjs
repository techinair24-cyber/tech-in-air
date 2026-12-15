const orderStatusLabels = Object.freeze({
  pending_payment: 'Awaiting payment',
  confirmed: 'Order confirmed',
  requirements_received: 'Order received and requirements received',
  accepted: 'Order accepted',
  in_progress: 'Work in progress',
  ready_for_delivery: 'Ready for delivery',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Order cancelled'
})

const paymentStatusLabels = Object.freeze({
  pending: 'Payment pending',
  authorized: 'Payment authorized',
  paid: 'Paid',
  free: 'No payment due (fully discounted)',
  failed: 'Payment failed',
  partially_refunded: 'Partially refunded',
  refunded: 'Refunded'
})

const progressStatuses = new Set([
  'confirmed',
  'requirements_received',
  'accepted',
  'in_progress',
  'ready_for_delivery',
  'delivered',
  'completed'
])

function validTimestamp(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.getTime()) ? null : timestamp.toISOString()
}

export function getStoreOrderStatusLabel(status) {
  return orderStatusLabels[status] || 'Order status unavailable'
}

export function getStorePaymentStatusLabel(status) {
  return paymentStatusLabels[status] || 'Payment status unavailable'
}

export function buildStoreOrderTimeline(order) {
  if (
    !order ||
    order.paymentReconciliationRequired !== false ||
    !['paid', 'free', 'partially_refunded'].includes(order.paymentStatus) ||
    order.orderStatus === 'pending_payment' ||
    order.orderStatus === 'cancelled'
  ) return []

  const entries = []
  const seenStatuses = new Set()
  const addEntry = (status, timestamp, isCurrent = false) => {
    if (!progressStatuses.has(status) || seenStatuses.has(status)) return
    seenStatuses.add(status)
    entries.push({
      status,
      label: getStoreOrderStatusLabel(status),
      createdAt: validTimestamp(timestamp),
      isCurrent
    })
  }

  const recordedEvents = Array.isArray(order.statusEvents)
    ? order.statusEvents
      .map((event, index) => ({
        status: event?.status,
        createdAt: validTimestamp(event?.createdAt),
        index
      }))
      .filter((event) => progressStatuses.has(event.status))
      .sort((left, right) => {
        if (left.createdAt && right.createdAt) {
          return left.createdAt.localeCompare(right.createdAt) || left.index - right.index
        }
        if (left.createdAt) return -1
        if (right.createdAt) return 1
        return left.index - right.index
      })
    : []

  recordedEvents.forEach((event) => {
    addEntry(event.status, event.createdAt, event.status === order.orderStatus)
  })

  if (!seenStatuses.has('confirmed') && validTimestamp(order.paidAt)) {
    addEntry('confirmed', order.paidAt)
  }
  if (
    ['delivered', 'completed'].includes(order.orderStatus) &&
    !seenStatuses.has('delivered')
  ) {
    addEntry('delivered', order.deliveredAt)
  }
  if (order.orderStatus === 'completed' && !seenStatuses.has('completed')) {
    addEntry('completed', order.completedAt)
  }
  if (progressStatuses.has(order.orderStatus) && !seenStatuses.has(order.orderStatus)) {
    addEntry(order.orderStatus, null, true)
  }

  return entries.sort((left, right) => {
    if (left.createdAt && right.createdAt) {
      return left.createdAt.localeCompare(right.createdAt)
    }
    if (left.createdAt) return -1
    if (right.createdAt) return 1
    return 0
  })
}
