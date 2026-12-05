import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { signInWithPassword, signInWithGoogle } from '../lib/customerApi'
import { isGoogleAuthEnabled } from '../lib/customerAccountValidation.mjs'

export default function Login() {
  const {
    isConfigured,
    loading: authLoading,
    user,
    isCustomer,
    requiresCustomerSetup,
    profileLoadError,
    refreshProfile,
    authError,
    clearAuthError
  } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const googleEnabled = isConfigured &&
    isGoogleAuthEnabled(import.meta.env.VITE_SUPABASE_GOOGLE_AUTH_ENABLED)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    clearAuthError()
    try {
      const { error: authError } = await signInWithPassword(email, password)
      if (authError) return setError(authError.message)
      const requestedPath = location.state?.from
      const destination = typeof requestedPath === 'string' &&
        requestedPath.startsWith('/account')
        ? requestedPath
        : '/account'
      navigate(destination, { replace: true })
    } catch {
      setError('Sign-in could not be completed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setError('')
    clearAuthError()
    setBusy(true)
    try {
      const { error: authError } = await signInWithGoogle()
      if (authError) setError(authError.message)
    } catch {
      setError('Google sign-in could not be started. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (!authLoading && user?.app_metadata?.role !== 'admin') {
    if (user && !user.email_confirmed_at) {
      return <Navigate to="/verify-email" replace state={{ email: user.email }} />
    }
    if (user && profileLoadError) {
      return (
        <div className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              Your signed-in customer profile could not be loaded.
            </p>
            <button type="button" onClick={refreshProfile} className="primary-button mt-5 w-full">
              Retry
            </button>
          </div>
        </div>
      )
    }
    if (user && isCustomer) {
      return (
        <Navigate
          to={requiresCustomerSetup ? '/create-account' : '/account'}
          replace
        />
      )
    }
    if (user) {
      return (
        <div className="mx-auto max-w-md px-4 py-12" role="status">
          Loading your customer profile…
        </div>
      )
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <h1 className="text-3xl font-bold">Login</h1>
        {(error || authError) && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{error || authError}</p>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Email<input type="email" required autoComplete="email" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="block text-sm font-medium">Password<input type="password" required autoComplete="current-password" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <button disabled={busy} type="submit" className="primary-button w-full">{busy ? 'Signing in…' : 'Login'}</button>
        </form>
        {googleEnabled && <button type="button" disabled={busy} onClick={google} className="mt-3 flex w-full items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold transition-colors hover:bg-blue-500/5 disabled:cursor-not-allowed disabled:opacity-60"><svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 38.01 46.98 31.95 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.91 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>Continue with Google</button>}
        {!googleEnabled && <p className="mt-3 text-center text-xs text-[var(--muted)]">Google sign-in is awaiting Supabase OAuth configuration.</p>}
        <div className="mt-5 flex justify-between text-sm"><Link className="text-blue-500" to="/forgot-password">Forgot password?</Link><Link className="text-blue-500" to="/create-account">Create Account</Link></div>
      </div>
    </div>
  )
}
