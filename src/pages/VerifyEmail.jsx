import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { resendVerification } from '../lib/customerApi'

export default function VerifyEmail() {
  const location = useLocation()
  const { user, isVerified } = useAuth()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const email = location.state?.email || user?.email || ''
  async function resend() {
    setError('')
    setMessage('')
    if (!email) return setError('Enter your account email from the login page.')
    const { error: authError } = await resendVerification(email)
    if (authError) setError(authError.message)
    else setMessage('A new verification email was requested.')
  }
  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <h1 className="text-3xl font-bold">{isVerified ? 'Email verified' : 'Verify your email'}</h1>
        {isVerified
          ? <p role="status" className="mt-3 text-sm text-[var(--muted)]">Your email is verified. Your Tech in Air account is ready.</p>
          : <p className="mt-3 text-sm text-[var(--muted)]">Protected customer pages require verified email. Check {email ? <strong>{email}</strong> : 'your inbox'}.</p>}
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        {message && <p role="status" className="mt-4 rounded-xl bg-emerald-500/10 p-3 text-sm">{message}</p>}
        {isVerified
          ? <Link to="/account" className="primary-button mt-6 block w-full text-center">Go to your account</Link>
          : <button type="button" onClick={resend} className="primary-button mt-6 w-full">Resend verification email</button>}
      </div>
    </div>
  )
}
