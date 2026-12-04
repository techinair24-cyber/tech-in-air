import { useState } from 'react'
import { updatePassword } from '../lib/customerApi'

export default function ResetPassword() {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (password.length < 8) return setError('Password must contain at least 8 characters.')
    if (password !== confirm) return setError('Passwords do not match.')
    const { error: authError } = await updatePassword(password)
    if (authError) setError(authError.message)
    else setMessage('Password updated successfully.')
  }
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <h1 className="text-3xl font-bold">Reset Password</h1>
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm">{message}</p>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <input aria-label="New password" required type="password" autoComplete="new-password" className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" placeholder="New password" value={password} onChange={(event) => setPassword(event.target.value)} />
          <input aria-label="Confirm new password" required type="password" autoComplete="new-password" className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" placeholder="Confirm new password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          <button className="primary-button w-full">Update password</button>
        </form>
      </div>
    </div>
  )
}
