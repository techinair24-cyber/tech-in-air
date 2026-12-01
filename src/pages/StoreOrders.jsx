import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Package, ShieldCheck } from 'lucide-react'
import { getSavedStoreOrderNumbers } from '../lib/storeCheckoutApi'

const actionClass = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500'

export default function StoreOrders() {
  const [savedOrders] = useState(() => {
    try {
      return { orderNumbers: getSavedStoreOrderNumbers(), error: '' }
    } catch {
      return {
        orderNumbers: [],
        error: 'Secure saved order access is unavailable in this browser session. Return to the browser session used to place the order or contact support.'
      }
    }
  })
  const { orderNumbers, error } = savedOrders

  return (
    <div className="mx-auto max-w-4xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
      <header className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-xl shadow-slate-900/5 sm:p-9">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-blue-500/10 text-blue-600 dark:text-blue-300">
            <Package size={23} aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-500">Tech in Air Store</p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">Track your orders</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
              Order access is available only when this browser session has the secure access token saved.
              We do not look up orders by order number, email, or phone.
            </p>
          </div>
        </div>
      </header>

      <section aria-label="Orders saved in this browser session" className="mt-6">
        {error ? (
          <div role="alert" className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-6 text-sm leading-6 text-amber-900 dark:text-amber-100">
            {error}
          </div>
        ) : orderNumbers.length > 0 ? (
          <ul className="space-y-3">
            {orderNumbers.map((orderNumber) => (
              <li
                key={orderNumber}
                className="flex flex-col gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="text-xs text-[var(--muted)]">Securely saved order reference</p>
                  <p className="mt-1 break-all font-mono text-sm font-bold">{orderNumber}</p>
                </div>
                <Link
                  to={`/store/order/${encodeURIComponent(orderNumber)}`}
                  className={actionClass}
                >
                  View order status <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
            <h2 className="text-lg font-bold">No securely saved orders in this session</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--muted)]">
              Return to the same browser session used to place the order. If secure access is unavailable,
              contact support with your order reference; do not share payment credentials or OTPs.
            </p>
            <Link to="/contact" className={`${actionClass} mt-5`}>
              Contact Support <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        )}
      </section>

      <p className="mt-6 flex items-start gap-2 text-xs leading-5 text-[var(--muted)]">
        <ShieldCheck size={15} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true" />
        The order reference in the link is not sufficient to access order details. Each status request also requires its saved secure token.
      </p>

      <div className="mt-8">
        <Link
          to="/store"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] px-4 py-2 text-sm font-semibold transition hover:border-blue-500/40"
        >
          Continue shopping
        </Link>
      </div>
    </div>
  )
}
