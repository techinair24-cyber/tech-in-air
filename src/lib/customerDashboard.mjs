const dashboardCounts = [
  'totalOrders',
  'activeOrders',
  'completedOrders',
  'closedOrders'
]

export function isCustomerDashboardPayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      !value.totals || typeof value.totals !== 'object' ||
      !Array.isArray(value.recentOrders)) {
    return false
  }

  return dashboardCounts.every((key) =>
    Number.isSafeInteger(value.totals[key]) && value.totals[key] >= 0
  ) && value.recentOrders.every((order) =>
    order && typeof order === 'object' && !Array.isArray(order) &&
    typeof order.orderNumber === 'string' && order.orderNumber.length > 0 &&
    typeof order.orderStatus === 'string'
  )
}
