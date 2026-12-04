import test from 'node:test'
import assert from 'node:assert/strict'
import { isCustomerDashboardPayload } from './customerDashboard.mjs'

test('dashboard payload requires complete non-negative counts and an orders array', () => {
  assert.equal(isCustomerDashboardPayload({
    totals: {
      totalOrders: 2,
      activeOrders: 1,
      completedOrders: 1,
      closedOrders: 0
    },
    recentOrders: []
  }), true)

  assert.equal(isCustomerDashboardPayload(null), false)
  assert.equal(isCustomerDashboardPayload({
    totals: { totalOrders: 0 },
    recentOrders: []
  }), false)
  assert.equal(isCustomerDashboardPayload({
    totals: {
      totalOrders: 0,
      activeOrders: -1,
      completedOrders: 0,
      closedOrders: 0
    },
    recentOrders: []
  }), false)
  assert.equal(isCustomerDashboardPayload({
    totals: {
      totalOrders: 0,
      activeOrders: 0,
      completedOrders: 0,
      closedOrders: 0
    },
    recentOrders: null
  }), false)
  assert.equal(isCustomerDashboardPayload({
    totals: {
      totalOrders: 1,
      activeOrders: 1,
      completedOrders: 0,
      closedOrders: 0
    },
    recentOrders: [null]
  }), false)
})
