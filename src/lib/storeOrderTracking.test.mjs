import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildStoreOrderTimeline,
  getStoreOrderStatusLabel,
  getStorePaymentStatusLabel
} from './storeOrderTracking.mjs'

test('maps each existing order status to its customer-facing label', () => {
  const statuses = [
    ['pending_payment', 'Awaiting payment'],
    ['confirmed', 'Order confirmed'],
    ['requirements_received', 'Order received and requirements received'],
    ['accepted', 'Order accepted'],
    ['in_progress', 'Work in progress'],
    ['ready_for_delivery', 'Ready for delivery'],
    ['delivered', 'Delivered'],
    ['completed', 'Completed'],
    ['cancelled', 'Order cancelled']
  ]

  for (const [status, label] of statuses) {
    assert.equal(getStoreOrderStatusLabel(status), label)
  }
  assert.equal(getStoreOrderStatusLabel('unknown'), 'Order status unavailable')
  assert.equal(getStorePaymentStatusLabel('partially_refunded'), 'Partially refunded')
  assert.equal(getStorePaymentStatusLabel('free'), 'No payment due (fully discounted)')
})

test('shows only recorded progress and supported timestamps', () => {
  const timeline = buildStoreOrderTimeline({
    paymentReconciliationRequired: false,
    paymentStatus: 'paid',
    orderStatus: 'in_progress',
    paidAt: '2026-01-02T03:04:05.000Z',
    statusEvents: [
      { status: 'requirements_received', createdAt: '2026-01-03T03:04:05.000Z' },
      { status: 'in_progress', createdAt: '2026-01-04T03:04:05.000Z' }
    ]
  })

  assert.deepEqual(timeline.map(({ status }) => status), [
    'confirmed',
    'requirements_received',
    'in_progress'
  ])
  assert.equal(timeline[0].createdAt, '2026-01-02T03:04:05.000Z')
  assert.equal(timeline[2].isCurrent, true)
})

test('uses current database status without inventing a transition time', () => {
  const timeline = buildStoreOrderTimeline({
    paymentReconciliationRequired: false,
    paymentStatus: 'paid',
    orderStatus: 'accepted',
    paidAt: null,
    statusEvents: []
  })

  assert.deepEqual(timeline, [
    {
      status: 'accepted',
      label: 'Order accepted',
      createdAt: null,
      isCurrent: true
    }
  ])
})

test('hides fulfillment progress for reconciliation, refunds, cancellation, and unresolved payment', () => {
  const baseOrder = {
    paymentReconciliationRequired: false,
    paymentStatus: 'paid',
    orderStatus: 'in_progress',
    statusEvents: [{ status: 'in_progress', createdAt: '2026-01-04T03:04:05.000Z' }]
  }

  for (const order of [
    { ...baseOrder, paymentReconciliationRequired: true },
    { ...baseOrder, paymentReconciliationRequired: undefined },
    { ...baseOrder, paymentStatus: 'refunded' },
    { ...baseOrder, paymentStatus: 'pending' },
    { ...baseOrder, orderStatus: 'cancelled' }
  ]) {
    assert.deepEqual(buildStoreOrderTimeline(order), [])
  }
})

test('keeps progress visible for a partial refund when reconciliation is clear', () => {
  const timeline = buildStoreOrderTimeline({
    paymentReconciliationRequired: false,
    paymentStatus: 'partially_refunded',
    orderStatus: 'in_progress',
    statusEvents: [{ status: 'in_progress', createdAt: '2026-01-04T03:04:05.000Z' }]
  })

  assert.deepEqual(timeline.map(({ status }) => status), ['in_progress'])
})

test('shows fulfillment progress for a confirmed fully discounted order', () => {
  const timeline = buildStoreOrderTimeline({
    paymentReconciliationRequired: false,
    paymentStatus: 'free',
    orderStatus: 'confirmed',
    statusEvents: [{ status: 'confirmed', createdAt: '2026-01-04T03:04:05.000Z' }]
  })

  assert.deepEqual(timeline.map(({ status }) => status), ['confirmed'])
})
