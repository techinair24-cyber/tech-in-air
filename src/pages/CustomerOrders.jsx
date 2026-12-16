import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { rpcCustomer } from '../lib/customerApi'
import DeliveredInvitationFiles from '../components/store/DeliveredInvitationFiles.jsx'
import { loadStoreInvitationDeliverables } from '../lib/storeInvitationDeliverables.mjs'
import {
  INVITATION_DIGITAL_NOTICE,
  INVITATION_LANGUAGES,
  INVITATION_STYLES
} from '../data/digitalInvitations'
import { formatStorePaise } from '../lib/storePricing'

function formatDate(value) {
  if (typeof value !== 'string') return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleString()
}

function statusLabel(value) {
  return typeof value === 'string' ? value.replaceAll('_', ' ') : 'Not available'
}

export default function CustomerOrders() {
  const { orderNumber } = useParams()
  const [ordersData, setOrdersData] = useState({ orders: [], total: 0 })
  const [detail, setDetail] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [reloadId, setReloadId] = useState(0)
  const [error, setError] = useState('')
  const [listLoading, setListLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [invitationFiles, setInvitationFiles] = useState([])
  const [invitationFilesLoading, setInvitationFilesLoading] = useState(false)
  const [invitationFilesError, setInvitationFilesError] = useState('')

  useEffect(() => {
    let active = true
    setError('')
    setListLoading(true)
    rpcCustomer('get_customer_orders', { p_page: page, p_page_size: 10, p_search: search || null, p_status: status }).then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError || !data || !Array.isArray(data.orders)) {
        setError('Order history could not be loaded.')
        setOrdersData({ orders: [], total: 0 })
      } else {
        setOrdersData(data)
      }
    }).catch(() => {
      if (!active) return
      setError('Order history could not be loaded.')
      setOrdersData({ orders: [], total: 0 })
    }).finally(() => {
      if (active) setListLoading(false)
    })
    return () => { active = false }
  }, [page, search, status, reloadId])

  useEffect(() => {
    if (!orderNumber) { setDetail(null); setDetailLoading(false); return undefined }
    let active = true
    setError('')
    setDetail(null)
    setDetailLoading(true)
    setInvitationFiles([])
    setInvitationFilesError('')
    rpcCustomer('get_customer_order_detail', { p_order_number: orderNumber }).then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError || !data) {
        setError('Order details could not be loaded.')
        return
      }
      setDetail(data)
      if (['delivered', 'completed'].includes(data.orderStatus)
        && data.items?.some((item) => item.categoryId === 'invitations')) {
        setInvitationFilesLoading(true)
        loadStoreInvitationDeliverables(orderNumber).then((files) => {
          if (active) setInvitationFiles(files)
        }).catch((fileError) => {
          if (active) setInvitationFilesError(fileError instanceof Error
            ? fileError.message
            : 'Delivered invitation files could not be loaded securely.')
        }).finally(() => {
          if (active) setInvitationFilesLoading(false)
        })
      }
    }).catch(() => {
      if (active) setError('Order details could not be loaded.')
    }).finally(() => {
      if (active) setDetailLoading(false)
    })
    return () => { active = false }
  }, [orderNumber, reloadId])

  if (orderNumber) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Link to="/account/orders" className="text-sm text-blue-500">← All orders</Link>
        <h1 className="mt-3 text-3xl font-bold">Order {orderNumber}</h1>
        {error && <div role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm"><p>{error}</p><button type="button" onClick={() => setReloadId((value) => value + 1)} className="mt-3 rounded-lg border border-red-500/30 px-3 py-2 font-semibold">Retry</button></div>}
        {detailLoading ? <p className="mt-5 text-sm text-[var(--muted)]" role="status">Loading secure order details…</p> : detail ? (
          <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-[var(--muted)]">Payment</dt><dd className="mt-1 font-semibold capitalize">{statusLabel(detail.paymentStatus)}</dd></div>
              <div><dt className="text-[var(--muted)]">Fulfillment</dt><dd className="mt-1 font-semibold capitalize">{statusLabel(detail.orderStatus)}</dd></div>
              {Number.isSafeInteger(detail.totalPaise) && <div><dt className="text-[var(--muted)]">Order total</dt><dd className="mt-1 font-semibold">{formatStorePaise(detail.totalPaise)}</dd></div>}
              {Number.isSafeInteger(detail.subtotalPaise) && <div><dt className="text-[var(--muted)]">Original subtotal</dt><dd className="mt-1 font-semibold">{formatStorePaise(detail.subtotalPaise)}</dd></div>}
              {Number.isSafeInteger(detail.discountPaise) && detail.discountPaise > 0 && <div><dt className="text-[var(--muted)]">Promotional discount{detail.couponCode ? ` · ${detail.couponCode}` : ''}</dt><dd className="mt-1 font-semibold">−{formatStorePaise(detail.discountPaise)}</dd></div>}
              {detail.deliveryMethod && <div><dt className="text-[var(--muted)]">Delivery method</dt><dd className="mt-1 font-semibold capitalize">{statusLabel(detail.deliveryMethod)}</dd></div>}
              {detail.createdAt && <div><dt className="text-[var(--muted)]">Order date</dt><dd className="mt-1 font-semibold">{formatDate(detail.createdAt)}</dd></div>}
              {detail.deliveredAt && <div><dt className="text-[var(--muted)]">Delivered</dt><dd className="mt-1 font-semibold">{formatDate(detail.deliveredAt)}</dd></div>}
              {detail.completedAt && <div><dt className="text-[var(--muted)]">Completed</dt><dd className="mt-1 font-semibold">{formatDate(detail.completedAt)}</dd></div>}
            </dl>
            <h2 className="mt-6 font-bold">Services and items</h2>
            {detail.items?.some((item) => item.categoryId === 'invitations') && (
              <p className="mt-3 rounded-xl border border-blue-500/25 bg-blue-500/[0.06] p-4 text-xs leading-5 text-[var(--muted)]">
                {INVITATION_DIGITAL_NOTICE}
              </p>
            )}
            {Array.isArray(detail.items) && detail.items.length > 0
              ? <ul className="mt-3 space-y-2">{detail.items.map((item, index) => {
                const canReview = ['delivered', 'completed'].includes(detail.orderStatus)
                  && ['paid', 'free'].includes(detail.paymentStatus)
                  && item.productId
                const isInvitation = item.categoryId === 'invitations'
                return (
                  <li key={item.productId || `${item.productName}-${index}`} className="flex min-w-0 flex-col gap-3 rounded-xl bg-[var(--surface)] p-3 text-sm sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <p className="break-words font-medium">{item.productName || 'Order item'} <span className="text-[var(--muted)]">×{item.quantity}</span></p>
                      {isInvitation && (
                        <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
                          <li>Design: {INVITATION_STYLES.find((style) => style.id === item.configuration?.designId)?.name || 'To be confirmed'}</li>
                          <li>Event: {item.configuration?.eventTitle || '—'} · {item.configuration?.eventDate || 'Date to be confirmed'}</li>
                          <li>
                            Languages: {(item.configuration?.languages || [])
                              .map((id) => INVITATION_LANGUAGES.find((language) => language.id === id)?.name || id)
                              .join(', ') || 'English'}
                          </li>
                          <li>Customer photos: {item.configuration?.photoUploadIds?.length || 0}</li>
                        </ul>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-3">
                      {Number.isSafeInteger(item.totalPricePaise) && <span className="shrink-0">{formatStorePaise(item.totalPricePaise)}</span>}
                      {canReview && (
                        item.reviewed
                          ? <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Already reviewed</span>
                          : <Link
                              className="rounded-lg border border-blue-500/40 px-3 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-500/10 dark:text-blue-300"
                              to={`/reviews?orderNumber=${encodeURIComponent(orderNumber)}&productId=${encodeURIComponent(item.productId)}#write-review`}
                            >
                              Write a Review
                            </Link>
                      )}
                    </div>
                  </li>
                )
              })}</ul>
              : <p className="mt-3 text-sm text-[var(--muted)]">No item details are available for this order.</p>}
            <DeliveredInvitationFiles
              files={invitationFiles}
              loading={invitationFilesLoading}
              error={invitationFilesError}
              hasInvitationItems={detail.items?.some((item) =>
                item.categoryId === 'invitations' || item.categoryId === 'gaming'
              )}
            />
            {Array.isArray(detail.statusEvents) && detail.statusEvents.length > 0 && <section className="mt-6"><h2 className="font-bold">Order updates</h2><ol className="mt-3 space-y-2">{detail.statusEvents.map((event, index) => <li key={`${event.status}-${event.createdAt}-${index}`} className="flex flex-col gap-1 rounded-xl border border-[var(--border)] p-3 text-sm sm:flex-row sm:items-center sm:justify-between"><span className="font-medium capitalize">{statusLabel(event.status)}</span><time className="text-xs text-[var(--muted)]">{formatDate(event.createdAt)}</time></li>)}</ol></section>}
            {['paid','partially_refunded','refunded'].includes(detail.paymentStatus) && <Link className="primary-button mt-6 inline-flex" to={`/account/receipt/${encodeURIComponent(orderNumber)}`}>View payment receipt</Link>}
            <p className="mt-5 text-sm text-[var(--muted)]">Need help with this order? <Link to="/contact" className="text-blue-500">Contact support</Link>.</p>
          </div>
        ) : null}
      </div>
    )
  }

  const statuses = [['all','All Orders'],['pending_payment','Pending Payment'],['paid','Paid'],['free','Fully Discounted'],['in_progress','In Progress'],['ready_for_delivery','Ready for Delivery'],['delivered','Delivered'],['completed','Completed'],['cancelled','Cancelled'],['refunded','Refunded']]
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">My Orders</h1>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row"><input aria-label="Search orders" className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm sm:max-w-xs" placeholder="Search order number" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} /><select aria-label="Order status" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      {error && <div role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm"><p>{error}</p><button type="button" onClick={() => setReloadId((value) => value + 1)} className="mt-3 rounded-lg border border-red-500/30 px-3 py-2 font-semibold">Retry</button></div>}
      <div className="mt-5 space-y-3">{listLoading ? <p className="text-sm text-[var(--muted)]" role="status">Loading your orders…</p> : ordersData.orders.length === 0 ? <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted)]">No orders match this view.</div> : ordersData.orders.map((order) => {
        const itemNames = Array.isArray(order.items)
          ? order.items.map((item) => item?.productName).filter((name) => typeof name === 'string' && name.trim())
          : []
        return (
          <article key={order.orderNumber} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="break-all font-mono text-sm font-bold">{order.orderNumber}</p>
                <p className="mt-1 text-xs text-[var(--muted)]">{formatDate(order.createdAt)}</p>
                <p className="mt-2 break-words text-sm text-[var(--muted)]">{itemNames.length ? itemNames.join(', ') : 'Order details'}</p>
              </div>
              <div className="grid gap-2 text-sm sm:min-w-40">
                <p><strong>Payment:</strong> <span className="capitalize">{statusLabel(order.paymentStatus)}</span></p>
                <p><strong>Fulfillment:</strong> <span className="capitalize">{statusLabel(order.orderStatus)}</span></p>
                {Number.isSafeInteger(order.totalPaise) && <p><strong>Total:</strong> {formatStorePaise(order.totalPaise)}</p>}
              </div>
              <Link className="primary-button shrink-0 text-center" to={`/account/orders/${encodeURIComponent(order.orderNumber)}`}>View details</Link>
            </div>
          </article>
        )
      })}</div>
      <div className="mt-5 flex items-center justify-between text-sm"><button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="rounded-xl border border-[var(--border)] px-4 py-2 disabled:opacity-40">Previous</button><span>Page {page}</span><button disabled={ordersData.orders.length < 10} onClick={() => setPage((value) => value + 1)} className="rounded-xl border border-[var(--border)] px-4 py-2 disabled:opacity-40">Next</button></div>
    </div>
  )
}
