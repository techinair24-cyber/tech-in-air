import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { rpcCustomer } from '../lib/customerApi'
import { useAuth } from '../context/AuthContext'
import { isCustomerDashboardPayload } from '../lib/customerDashboard.mjs'

export default function CustomerDashboard() {
  const { profile, user } = useAuth()
  const [dashboard, setDashboard] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    rpcCustomer('get_customer_dashboard').then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError || !isCustomerDashboardPayload(data)) {
        setError('Your dashboard could not be loaded. Please try again later.')
      } else {
        setDashboard(data)
      }
    }).catch(() => {
      if (active) setError('Your dashboard could not be loaded. Please try again later.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const totals = dashboard?.totals
  const profileName = profile?.fullName?.trim()
  const customerName = (profileName && profileName !== 'Customer' && profileName) ||
    user?.user_metadata?.full_name?.trim() ||
    user?.user_metadata?.name?.trim() ||
    'there'
  const cards = [
    ['Total orders', totals?.totalOrders],
    ['Active orders', totals?.activeOrders],
    ['Completed', totals?.completedOrders],
    ['Cancelled or refunded', totals?.closedOrders]
  ]
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-500">My Account</p><h1 className="mt-2 text-3xl font-bold">Welcome, {customerName}</h1></div>
        <div className="flex gap-2"><Link className="primary-button" to="/store">Shop Store</Link><Link className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold" to="/contact">Support</Link></div>
      </header>
      {error
        ? <p role="alert" className="mt-6 rounded-xl bg-red-500/10 p-3 text-sm">{error}</p>
        : loading
          ? <p role="status" className="mt-6 text-sm text-[var(--muted)]">Loading your dashboard…</p>
          : (
            <>
              <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([label, value]) => <div key={label} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"><p className="text-sm text-[var(--muted)]">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>)}</div>
              <section className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
                <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
                  <div className="flex items-center justify-between"><h2 className="text-xl font-bold">Recent orders</h2><Link to="/account/orders" className="text-sm text-blue-500">View all</Link></div>
                  {dashboard.recentOrders.length === 0 ? <p className="mt-5 text-sm text-[var(--muted)]">No orders linked to this account yet.</p> : <ul className="mt-4 space-y-3">{dashboard.recentOrders.map((order) => <li key={order.orderNumber} className="flex items-center justify-between rounded-xl border border-[var(--border)] p-4"><div><p className="font-mono text-sm font-bold">{order.orderNumber}</p><p className="mt-1 text-xs text-[var(--muted)]">{order.orderStatus?.replaceAll('_', ' ')}</p></div><Link className="text-sm font-semibold text-blue-500" to={`/account/orders/${encodeURIComponent(order.orderNumber)}`}>View</Link></li>)}</ul>}
                </div>
                <aside className="space-y-3 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5"><Link className="block rounded-xl bg-blue-500/10 px-4 py-3 text-sm font-semibold" to="/account/orders">My Orders</Link><Link className="block rounded-xl px-4 py-3 text-sm font-semibold hover:bg-[var(--surface)]" to="/account/profile">My Profile</Link><Link className="block rounded-xl px-4 py-3 text-sm font-semibold hover:bg-[var(--surface)]" to="/account/claim-order">Claim Previous Order</Link></aside>
              </section>
            </>
          )}
    </div>
  )
}
