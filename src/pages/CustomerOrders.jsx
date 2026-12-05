import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { rpcCustomer } from '../lib/customerApi'

export default function CustomerOrders() {
  const { orderNumber } = useParams()
  const [ordersData, setOrdersData] = useState({ orders: [], total: 0 })
  const [detail, setDetail] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [listLoading, setListLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)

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
  }, [page, search, status])

  useEffect(() => {
    if (!orderNumber) { setDetail(null); setDetailLoading(false); return undefined }
    let active = true
    setError('')
    setDetail(null)
    setDetailLoading(true)
    rpcCustomer('get_customer_order_detail', { p_order_number: orderNumber }).then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError || !data) setError('Order details could not be loaded.')
      else setDetail(data)
    }).catch(() => {
      if (active) setError('Order details could not be loaded.')
    }).finally(() => {
      if (active) setDetailLoading(false)
    })
    return () => { active = false }
  }, [orderNumber])

  if (orderNumber) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <Link to="/account/orders" className="text-sm text-blue-500">← All orders</Link>
        <h1 className="mt-3 text-3xl font-bold">Order {orderNumber}</h1>
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm">{error}</p>}
        {detailLoading ? <p className="mt-5 text-sm text-[var(--muted)]" role="status">Loading secure order details…</p> : detail ? <div className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6"><p>Payment: <strong>{detail.paymentStatus}</strong></p><p className="mt-2">Fulfillment: <strong>{detail.orderStatus}</strong></p><h2 className="mt-6 font-bold">Items</h2><ul className="mt-3 space-y-2">{detail.items?.map((item) => <li key={item.productId || item.productName} className="flex justify-between rounded-xl bg-[var(--surface)] p-3 text-sm"><span>{item.productName}</span><span>×{item.quantity}</span></li>)}</ul>{['paid','partially_refunded','refunded'].includes(detail.paymentStatus) && <Link className="primary-button mt-6 inline-flex" to={`/account/receipt/${encodeURIComponent(orderNumber)}`}>View Receipt</Link>}</div> : null}
      </div>
    )
  }

  const statuses = [['all','All Orders'],['pending_payment','Pending Payment'],['paid','Paid'],['in_progress','In Progress'],['ready_for_delivery','Ready for Delivery'],['delivered','Delivered'],['completed','Completed'],['cancelled','Cancelled'],['refunded','Refunded']]
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-bold">My Orders</h1>
      <div className="mt-6 flex flex-col gap-3 sm:flex-row"><input aria-label="Search orders" className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm sm:max-w-xs" placeholder="Search order number" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} /><select aria-label="Order status" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1) }}>{statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm">{error}</p>}
      <div className="mt-5 space-y-3">{listLoading ? <p className="text-sm text-[var(--muted)]" role="status">Loading your orders…</p> : ordersData.orders.length === 0 ? <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted)]">No orders match this view.</div> : ordersData.orders.map((order) => <article key={order.orderNumber} className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-mono text-sm font-bold">{order.orderNumber}</p><p className="mt-1 text-xs text-[var(--muted)]">{new Date(order.createdAt).toLocaleString()}</p></div><div className="text-sm"><p><strong>Payment:</strong> {order.paymentStatus}</p><p><strong>Fulfillment:</strong> {order.orderStatus?.replaceAll('_',' ')}</p></div><Link className="primary-button" to={`/account/orders/${encodeURIComponent(order.orderNumber)}`}>View details</Link></div></article>)}</div>
      <div className="mt-5 flex items-center justify-between text-sm"><button disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="rounded-xl border border-[var(--border)] px-4 py-2 disabled:opacity-40">Previous</button><span>Page {page}</span><button disabled={ordersData.orders.length < 10} onClick={() => setPage((value) => value + 1)} className="rounded-xl border border-[var(--border)] px-4 py-2 disabled:opacity-40">Next</button></div>
    </div>
  )
}
