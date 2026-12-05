import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { rpcCustomer, updateEmail, updatePassword } from '../lib/customerApi'
import { useAuth } from '../context/AuthContext'

function providerLabel(provider) {
  if (provider === 'google') return 'Google'
  if (provider === 'email') return 'Email and password'
  return provider.replaceAll('_', ' ')
}

function formatDate(value) {
  if (typeof value !== 'string') return 'Not available'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not available' : date.toLocaleDateString()
}

export default function CustomerSecurity() {
  const { profile, user, isVerified, refreshProfile, signOut } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [reason, setReason] = useState('')
  const [confirmDeletion, setConfirmDeletion] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const providers = Array.from(new Set([
    ...(Array.isArray(user?.identities) ? user.identities.map((identity) => identity.provider) : []),
    ...(Array.isArray(user?.app_metadata?.providers) ? user.app_metadata.providers : []),
    user?.app_metadata?.provider
  ].filter((provider) => typeof provider === 'string')))
  const hasEmailProvider = providers.includes('email')
  const googleOnly = providers.includes('google') && !hasEmailProvider
  const pendingDeletion = profile?.accountStatus === 'deletion_requested'

  async function changePassword(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (password.length < 8) {
      setError('Password must contain at least 8 characters.')
      return
    }
    setBusy(true)
    try {
      const { error: authError } = await updatePassword(password)
      if (authError) {
        setError('Your password could not be changed. Please try again.')
        return
      }
      setPassword('')
      setMessage('Password changed.')
    } catch {
      setError('Your password could not be changed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function changeEmail(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.')
      return
    }
    setBusy(true)
    try {
      const { error: authError } = await updateEmail(email)
      if (authError) {
        setError('Your email change could not be requested. Please try again.')
        return
      }
      setEmail('')
      setMessage('Email change verification has been requested. Confirm the verification link before using the new address.')
    } catch {
      setError('Your email change could not be requested. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function requestDeletion(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!confirmDeletion) {
      setError('Confirm that you want to submit an account deletion request.')
      return
    }
    if (reason.trim().length > 1000) {
      setError('The optional reason must be 1000 characters or fewer.')
      return
    }

    setBusy(true)
    try {
      const { data, error: rpcError } = await rpcCustomer(
        'request_customer_account_deletion',
        { p_reason: reason.trim() || null }
      )
      if (rpcError) {
        setError(rpcError.message?.includes('Recent authentication required')
          ? 'For your security, sign out and sign in again, then submit the request.'
          : 'Your deletion request could not be recorded. Please try again or contact support.')
        return
      }
      if (data?.status !== 'deletion_requested') {
        setError('The deletion request status could not be confirmed. Please refresh your account and try again.')
        return
      }
      setMessage('Deletion request recorded. This request does not delete your account or order records.')
      setConfirmDeletion(false)
      const refreshedProfile = await refreshProfile()
      if (!refreshedProfile) {
        setError('The request was recorded, but its latest status could not be loaded. Please refresh this page.')
      }
    } catch {
      setError('Your deletion request could not be recorded. Please try again or contact support.')
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    setError('')
    try {
      const signOutError = await signOut()
      if (signOutError) throw signOutError
    } catch {
      setError('Logout failed. Please try again.')
      return
    }
    navigate('/login', { replace: true })
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/account" className="text-sm text-blue-500">← My Account</Link>
          <h1 className="mt-3 text-3xl font-bold">Account &amp; Security</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">Review sign-in and verification details and manage account security.</p>
        </div>
        <button type="button" onClick={logout} className="rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold">Log out</button>
      </div>

      {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}

      <section className="mt-6 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-bold">Account information</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <div className="min-w-0"><dt className="text-[var(--muted)]">Email</dt><dd className="mt-1 break-all font-medium">{profile?.email || user?.email || 'Not available'}</dd></div>
          <div><dt className="text-[var(--muted)]">Email verification</dt><dd className="mt-1 font-medium">{isVerified ? 'Verified' : 'Not verified'}</dd></div>
          <div><dt className="text-[var(--muted)]">Sign-in method</dt><dd className="mt-1 font-medium">{providers.length ? providers.map(providerLabel).join(', ') : 'Not available'}</dd></div>
          <div><dt className="text-[var(--muted)]">Customer since</dt><dd className="mt-1 font-medium">{formatDate(profile?.createdAt)}</dd></div>
          {user?.last_sign_in_at && <div><dt className="text-[var(--muted)]">Last sign-in</dt><dd className="mt-1 font-medium">{formatDate(user.last_sign_in_at)}</dd></div>}
        </dl>
      </section>

      <section className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-bold">Sign-in credentials</h2>
        {googleOnly
          ? <p className="mt-3 text-sm text-[var(--muted)]">This account uses Google sign-in. Manage its password and email address with Google.</p>
          : hasEmailProvider
            ? <div className="mt-4 grid gap-5 md:grid-cols-2">
              <form onSubmit={changePassword} className="min-w-0">
                <label className="block text-sm font-medium">New password<input required minLength={8} type="password" autoComplete="new-password" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm" value={password} onChange={(event) => setPassword(event.target.value)} /></label>
                <button disabled={busy} className="primary-button mt-3 disabled:opacity-60">{busy ? 'Saving…' : 'Change password'}</button>
              </form>
              <form onSubmit={changeEmail} className="min-w-0">
                <label className="block text-sm font-medium">New email<input required type="email" autoComplete="email" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
                <button disabled={busy} className="mt-3 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold disabled:opacity-60">{busy ? 'Submitting…' : 'Request email change'}</button>
              </form>
            </div>
            : <p className="mt-3 text-sm text-[var(--muted)]">Credential changes are unavailable for this sign-in method. Contact support if you need help.</p>}
      </section>

      <section className="mt-5 rounded-3xl border border-red-500/30 bg-[var(--card)] p-5 sm:p-6">
        <h2 className="text-lg font-bold text-red-700 dark:text-red-300">Account deletion</h2>
        {pendingDeletion
          ? <div className="mt-3 rounded-xl bg-amber-500/10 p-4 text-sm">
            <p className="font-semibold text-amber-800 dark:text-amber-200">Request pending</p>
            <p className="mt-1 text-[var(--muted)]">Submitted {formatDate(profile?.deletionRequestedAt)}. Your account and order records have not been deleted by submitting this request.</p>
            {profile?.deletionRequestReason && <p className="mt-2 text-[var(--muted)]">Reason provided: {profile.deletionRequestReason}</p>}
          </div>
          : <form onSubmit={requestDeletion} className="mt-3 space-y-4">
              <p className="text-sm text-[var(--muted)]">Submitting a request does not immediately delete your account. Order and financial records remain subject to retention requirements.</p>
              <label className="block text-sm font-medium">Optional reason<textarea rows="3" maxLength={1000} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm" value={reason} onChange={(event) => setReason(event.target.value)} /></label>
              <label className="flex items-start gap-3 text-sm"><input className="mt-1" type="checkbox" checked={confirmDeletion} onChange={(event) => setConfirmDeletion(event.target.checked)} /><span>I understand this submits a deletion request and does not immediately delete my account or records.</span></label>
              <p className="text-xs text-[var(--muted)]">For security, the server requires that you authenticated within the last 15 minutes. If your session is older, sign out and sign in again before submitting.</p>
              <button type="submit" disabled={busy} className="rounded-xl border border-red-500/40 px-4 py-3 text-sm font-semibold text-red-700 disabled:opacity-60 dark:text-red-300">{busy ? 'Submitting request…' : 'Submit deletion request'}</button>
          </form>}
        <p className="mt-4 text-sm text-[var(--muted)]">Need help? <Link to="/contact" className="text-blue-500">Contact support</Link>.</p>
      </section>
    </div>
  )
}
