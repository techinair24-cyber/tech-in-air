import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { rpcCustomer } from '../lib/customerApi'
import { useAuth } from '../context/AuthContext'
import { isCustomerDashboardPayload } from '../lib/customerDashboard.mjs'
import { getCustomerInitials } from '../lib/customerProfileData.mjs'
import { formatStorePaise } from '../lib/storePricing'

function formatDate(value) {
  if (typeof value !== 'string') return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleDateString()
}

export default function CustomerDashboard() {
  const { profile, user, isVerified, signOut } = useAuth()
  const navigate = useNavigate()
  const [dashboard, setDashboard] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadId, setReloadId] = useState(0)
  const [logoutError, setLogoutError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    rpcCustomer('get_customer_dashboard').then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError || !isCustomerDashboardPayload(data)) {
        setError('Your dashboard could not be loaded. Please try again.')
      } else {
        setDashboard(data)
      }
    }).catch(() => {
      if (active) setError('Your dashboard could not be loaded. Please try again.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [reloadId])

  async function logout() {
    setLogoutError('')
    try {
      const signOutError = await signOut()
      if (signOutError) throw signOutError
    } catch {
      setLogoutError('Logout failed. Please try again.')
      return
    }
    navigate('/login', { replace: true })
  }

  const totals = dashboard?.totals
  const customerName = profile?.fullName?.trim() || 'Customer'
  const initials = getCustomerInitials(customerName)
  const avatarUrl = [
    user?.user_metadata?.avatar_url,
    user?.user_metadata?.picture
  ].find((value) => typeof value === 'string' && value.startsWith('https://'))
  const cards = [
    ['Total orders', totals?.totalOrders],
    ['Active orders', totals?.activeOrders],
    ['Completed', totals?.completedOrders],
    ['Cancelled or refunded', totals?.closedOrders]
  ]

  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <header className="flex flex-col gap-5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-blue-500/10 text-lg font-bold text-blue-700 dark:text-blue-300" aria-label={`${initials || 'Customer'} profile avatar`}>
            {initials}
            {avatarUrl && <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover" onError={(event) => { event.currentTarget.style.display = 'none' }} />}
          </div>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-500">My Account</p>
            <h1 className="mt-1 break-words text-2xl font-bold sm:text-3xl">Welcome, {customerName}</h1>
            <p className="mt-1 break-all text-sm text-[var(--muted)]">{profile?.email || user?.email}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-full px-3 py-1 font-semibold ${isVerified ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>
                {isVerified ? 'Email verified' : 'Email not verified'}
              </span>
              <span className="text-[var(--muted)]">Customer since {formatDate(profile?.createdAt)}</span>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className="primary-button" to="/store">Shop Store</Link>
          <Link className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold" to="/contact">Support</Link>
          <button type="button" onClick={logout} className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold">Log out</button>
        </div>
      </header>

      {logoutError && <p role="alert" className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{logoutError}</p>}
      {profile?.accountStatus === 'deletion_requested' && <p role="status" className="mt-5 rounded-xl bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">Your account deletion request is recorded. You can view its status in <Link to="/account/security" className="font-semibold underline">Account &amp; Security</Link>.</p>}

      {error
        ? <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"><p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p><button type="button" onClick={() => setReloadId((value) => value + 1)} className="mt-4 rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold">Retry</button></div>
        : loading
          ? <p role="status" className="mt-6 text-sm text-[var(--muted)]">Loading your dashboard…</p>
          : (
            <>
              <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{cards.map(([label, value]) => <div key={label} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"><p className="text-sm text-[var(--muted)]">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>)}</div>
              <section className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px]">
                <div className="min-w-0 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-3"><h2 className="text-xl font-bold">Recent orders</h2><Link to="/account/orders" className="shrink-0 text-sm text-blue-500">View all</Link></div>
                  {dashboard.recentOrders.length === 0
                    ? <p className="mt-5 text-sm text-[var(--muted)]">No orders linked to this account yet. Guest orders remain available through secure order tracking.</p>
                    : <ul className="mt-4 space-y-3">{dashboard.recentOrders.map((order) => {
                      const itemNames = Array.isArray(order.items)
                        ? order.items.map((item) => item?.productName).filter((name) => typeof name === 'string' && name.trim())
                        : []
                      return (
                        <li key={order.orderNumber} className="flex min-w-0 flex-col gap-3 rounded-xl border border-[var(--border)] p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0">
                            <p className="break-all font-mono text-sm font-bold">{order.orderNumber}</p>
                            <p className="mt-1 break-words text-sm text-[var(--muted)]">{itemNames.length ? itemNames.join(', ') : 'Order details'}</p>
                            <p className="mt-1 text-xs capitalize text-[var(--muted)]">{order.orderStatus?.replaceAll('_', ' ')}</p>
                          </div>
                          <div className="flex items-center justify-between gap-4 sm:justify-end">
                            {Number.isSafeInteger(order.totalPaise) && <span className="text-sm font-semibold">{formatStorePaise(order.totalPaise)}</span>}
                            <Link className="text-sm font-semibold text-blue-500" to={`/account/orders/${encodeURIComponent(order.orderNumber)}`}>View</Link>
                          </div>
                        </li>
                      )
                    })}</ul>}
                </div>
                <aside className="space-y-2 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5">
                  <Link className="block rounded-xl bg-blue-500/10 px-4 py-3 text-sm font-semibold" to="/account/orders">My Orders</Link>
                  <Link className="block rounded-xl px-4 py-3 text-sm font-semibold hover:bg-[var(--surface)]" to="/account/profile">My Profile</Link>
                  <Link className="block rounded-xl px-4 py-3 text-sm font-semibold hover:bg-[var(--surface)]" to="/account/security">Account &amp; Security</Link>
                  <Link className="block rounded-xl px-4 py-3 text-sm font-semibold hover:bg-[var(--surface)]" to="/account/claim-order">Claim Previous Order</Link>
                  <Link className="block rounded-xl px-4 py-3 text-sm font-semibold hover:bg-[var(--surface)]" to="/contact">Contact Support</Link>
                </aside>
              </section>
            </>
          )}
    </div>
  )
}
