import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { rpcCustomer } from '../lib/customerApi'
import { formatStorePaise } from '../lib/storePricing'

export default function CustomerReceipt() {
  const { orderNumber } = useParams()
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reloadId, setReloadId] = useState(0)

  useEffect(() => {
    let active = true
    rpcCustomer('get_customer_receipt', { p_order_number: orderNumber }).then(({ data, error: rpcError }) => {
      if (!active) return
      if (rpcError || !data) setError('A verified receipt is not available for this order.')
      else setReceipt(data)
    }).catch(() => {
      if (active) setError('A verified receipt is not available for this order.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    setLoading(true)
    setError('')
    setReceipt(null)
    return () => { active = false }
  }, [orderNumber, reloadId])

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <Link to={`/account/orders/${encodeURIComponent(orderNumber)}`} className="text-sm text-blue-500">← Order details</Link>
      {error && <div role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm"><p>{error}</p><button type="button" onClick={() => setReloadId((value) => value + 1)} className="mt-3 rounded-lg border border-red-500/30 px-3 py-2 font-semibold">Retry</button></div>}
      {loading ? <p role="status" className="mt-5 text-sm text-[var(--muted)]">Loading verified receipt…</p> : !receipt ? null : (
        <article className="mt-5 rounded-3xl border border-[var(--border)] bg-white p-6 text-slate-950 print:border-0 sm:p-8">
          <header className="flex items-start justify-between border-b pb-5"><div><p className="text-sm font-bold uppercase tracking-[0.14em] text-blue-700">Tech in Air</p><h1 className="mt-2 text-2xl font-bold">Payment Receipt</h1></div><div className="text-right text-xs"><p className="font-mono font-bold">{receipt.receiptNumber}</p><p className="mt-1">{receipt.paymentDate ? new Date(receipt.paymentDate).toLocaleString() : ''}</p></div></header>
          <dl className="mt-5 grid gap-3 text-sm sm:grid-cols-2"><div><dt className="text-slate-500">Order ID</dt><dd className="mt-1 font-mono font-bold">{receipt.orderNumber}</dd></div><div><dt className="text-slate-500">Payment reference</dt><dd className="mt-1 font-mono font-bold">{receipt.paymentReference}</dd></div><div><dt className="text-slate-500">Customer</dt><dd className="mt-1">{receipt.customerName}</dd></div><div><dt className="text-slate-500">Payment status</dt><dd className="mt-1 capitalize">{receipt.paymentStatus?.replaceAll('_',' ')}</dd></div></dl>
          <div className="mt-6 overflow-x-auto"><table className="w-full min-w-[32rem] text-left text-sm"><thead><tr className="border-b"><th className="py-3">Item</th><th className="py-3 text-right">Quantity</th><th className="py-3 text-right">Amount</th></tr></thead><tbody>{receipt.items?.map((item, index) => <tr key={`${item.productName}-${index}`} className="border-b"><td className="py-3 pr-3">{item.productName}</td><td className="py-3 text-right">{item.quantity}</td><td className="py-3 text-right">{formatStorePaise(item.totalPricePaise)}</td></tr>)}</tbody></table></div>
          <div className="ml-auto mt-5 max-w-xs space-y-2 text-sm"><div className="flex justify-between"><span>Subtotal</span><strong>{formatStorePaise(receipt.subtotalPaise)}</strong></div>{receipt.couponCode && <div className="flex justify-between"><span>Coupon</span><strong>{receipt.couponCode}</strong></div>}<div className="flex justify-between"><span>Discount</span><strong>−{formatStorePaise(receipt.discountPaise)}</strong></div><div className="flex justify-between"><span>Tax</span><strong>{formatStorePaise(receipt.taxPaise)}</strong></div>{receipt.refundedPaise > 0 && <div className="flex justify-between"><span>Refunded</span><strong>{formatStorePaise(receipt.refundedPaise)}</strong></div>}<div className="flex justify-between border-t pt-3 text-base"><span>Verified total</span><strong>{formatStorePaise(receipt.totalPaise)}</strong></div></div>
          <p className="mt-8 text-xs text-slate-500">This is a verified payment receipt, not a GST tax invoice.</p>
          <button type="button" onClick={() => window.print()} className="mt-5 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white print:hidden">Print / Download PDF</button>
        </article>
      )}
    </div>
  )
}
