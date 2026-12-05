import { useState } from 'react'
import { Link } from 'react-router-dom'
import { rpcCustomer } from '../lib/customerApi'

export default function ClaimPreviousOrder() {
  const [orderNumber, setOrderNumber] = useState('')
  const [accessToken, setAccessToken] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setResult('')
    setBusy(true)
    try {
      const { data, error: rpcError } = await rpcCustomer('claim_store_order', {
        p_order_number: orderNumber.trim(),
        p_access_token: accessToken.trim()
      })
      if (rpcError) setError(rpcError.message)
      else if (!data || typeof data.status !== 'string') {
        setError('The order claim could not be confirmed. Please try again.')
      } else {
        const status = data.status
        if (status === 'claimed' || status === 'already_claimed_by_same_customer') setResult('The previous order is now linked to your account.')
        else setResult(status === 'already_claimed_by_other_customer' ? 'This order is already linked to another account.' : 'The order and secure tracking credential could not be verified.')
      }
    } catch {
      setError('The order claim could not be confirmed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-10">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <h1 className="text-3xl font-bold">Claim Previous Order</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--muted)]">Use the order reference and secure access credential from the browser session used to place the guest order. Email or phone matching is not sufficient.</p>
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}
        {result && <p role="status" className="mt-5 rounded-xl bg-blue-500/10 p-3 text-sm">{result}</p>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Order reference<input required pattern="TIA-[A-F0-9]{32}" placeholder="TIA-..." className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={orderNumber} onChange={(event) => setOrderNumber(event.target.value)} /></label>
          <label className="block text-sm font-medium">Secure tracking credential<input required autoComplete="off" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 font-mono" value={accessToken} onChange={(event) => setAccessToken(event.target.value)} /></label>
          <button disabled={busy} className="primary-button w-full disabled:cursor-not-allowed disabled:opacity-60">{busy ? 'Verifying…' : 'Verify and Claim'}</button>
        </form>
        <Link to="/account/orders" className="mt-5 block text-center text-sm text-blue-500">Back to My Orders</Link>
      </div>
    </div>
  )
}
