import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { signInWithPassword, signInWithGoogle } from '../lib/customerApi'

export default function Login() {
  const { isConfigured } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const googleEnabled = isConfigured &&
    import.meta.env.VITE_SUPABASE_GOOGLE_AUTH_ENABLED === 'true'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error: authError } = await signInWithPassword(email, password)
    setBusy(false)
    if (authError) return setError(authError.message)
    navigate(location.state?.from || '/account', { replace: true })
  }

  async function google() {
    setError('')
    const { error: authError } = await signInWithGoogle()
    if (authError) setError(authError.message)
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <h1 className="text-3xl font-bold">Login</h1>
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-700">{error}</p>}
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Email<input type="email" required autoComplete="email" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="block text-sm font-medium">Password<input type="password" required autoComplete="current-password" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          <button disabled={busy} type="submit" className="primary-button w-full">{busy ? 'Signing in…' : 'Login'}</button>
        </form>
        {googleEnabled && <button type="button" onClick={google} className="mt-3 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold">Continue with Google</button>}
        {!googleEnabled && <p className="mt-3 text-center text-xs text-[var(--muted)]">Google sign-in is awaiting Supabase OAuth configuration.</p>}
        <div className="mt-5 flex justify-between text-sm"><Link className="text-blue-500" to="/forgot-password">Forgot password?</Link><Link className="text-blue-500" to="/create-account">Create Account</Link></div>
      </div>
    </div>
  )
}
