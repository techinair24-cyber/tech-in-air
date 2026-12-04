import { useState } from 'react'
import { Link } from 'react-router-dom'
import { requestPasswordReset } from '../lib/customerApi'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    const { error: authError } = await requestPasswordReset(email)
    if (authError) setError(authError.message)
    else setMessage('If an account exists for this email, password reset instructions have been sent.')
  }
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <h1 className="text-3xl font-bold">Forgot Password</h1>
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm">{message}</p>}
        <form onSubmit={submit} className="mt-6 space-y-4"><label className="block text-sm font-medium">Email<input required type="email" autoComplete="email" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={email} onChange={(event) => setEmail(event.target.value)} /></label><button className="primary-button w-full">Send reset link</button></form>
        <Link className="mt-5 block text-center text-sm text-blue-500" to="/login">Back to Login</Link>
      </div>
    </div>
  )
}
