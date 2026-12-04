import { useEffect, useState } from 'react'
import { rpcCustomer, updatePassword, updateEmail } from '../lib/customerApi'
import { useAuth } from '../context/AuthContext'

export default function CustomerProfile() {
  const { profile, refreshProfile } = useAuth()
  const [values, setValues] = useState({ fullName: '', mobilePhone: '', address: '' })
  const [preferences, setPreferences] = useState({ emailTransactional: true, whatsappTransactional: false, marketing: false })
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!profile) return
    setValues({
      fullName: profile.fullName || '',
      mobilePhone: profile.mobilePhone || '',
      address: typeof profile.billingAddress === 'object' ? JSON.stringify(profile.billingAddress, null, 2) : ''
    })
    setPreferences({
      emailTransactional: profile.notificationPreferences?.emailTransactional !== false,
      whatsappTransactional: profile.notificationPreferences?.whatsappTransactional === true,
      marketing: profile.notificationPreferences?.marketing === true
    })
  }, [profile])

  async function save(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    let address = {}
    if (values.address.trim()) {
      try { address = JSON.parse(values.address) } catch { return setError('Billing address must be valid JSON.') }
    }
    const { error: rpcError } = await rpcCustomer('update_customer_profile', {
      p_full_name: values.fullName,
      p_mobile_phone: values.mobilePhone,
      p_billing_address: address,
      p_notification_preferences: preferences
    })
    if (rpcError) return setError(rpcError.message)
    await refreshProfile()
    setMessage('Profile updated.')
  }

  async function changePassword(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (password.length < 8) return setError('Password must contain at least 8 characters.')
    const { error: authError } = await updatePassword(password)
    if (authError) setError(authError.message)
    else { setPassword(''); setMessage('Password changed.') }
  }

  async function changeEmail(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setError('Enter a valid email address.')
    }
    const { error: authError } = await updateEmail(email)
    if (authError) setError(authError.message)
    else {
      setEmail('')
      setMessage('Email change verification has been requested. Confirm the verification link before signing in with the new address.')
    }
  }

  async function requestDeletion() {
    if (!window.confirm('Request account deletion? Financial and order records will be preserved.')) return
    setError('')
    setMessage('')
    const { error: rpcError } = await rpcCustomer('request_customer_account_deletion')
    if (rpcError) setError(rpcError.message)
    else setMessage('Deletion request recorded. Financial records will be preserved.')
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-bold">My Profile</h1>
      {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-xl bg-emerald-500/10 p-3 text-sm">{message}</p>}
      <form onSubmit={save} className="mt-6 space-y-5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6">
        <label className="block text-sm font-medium">Full name<input className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={values.fullName} onChange={(event) => setValues((current) => ({ ...current, fullName: event.target.value }))} /></label>
        <label className="block text-sm font-medium">Mobile number<input className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={values.mobilePhone} onChange={(event) => setValues((current) => ({ ...current, mobilePhone: event.target.value }))} /></label>
        <label className="block text-sm font-medium">Email address<input disabled className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 opacity-70" value={profile?.email || ''} /></label>
        <label className="block text-sm font-medium">Optional billing address<textarea rows="4" className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" value={values.address} onChange={(event) => setValues((current) => ({ ...current, address: event.target.value }))} /></label>
        <fieldset className="space-y-3"><legend className="text-sm font-bold">Notification preferences</legend><label className="flex gap-3 text-sm"><input type="checkbox" checked={preferences.emailTransactional} onChange={(event) => setPreferences((current) => ({ ...current, emailTransactional: event.target.checked }))} />Email transactional notifications</label><label className="flex gap-3 text-sm"><input type="checkbox" checked={preferences.whatsappTransactional} onChange={(event) => setPreferences((current) => ({ ...current, whatsappTransactional: event.target.checked }))} />WhatsApp transactional notifications</label><label className="flex gap-3 text-sm"><input type="checkbox" checked={preferences.marketing} onChange={(event) => setPreferences((current) => ({ ...current, marketing: event.target.checked }))} />Optional marketing email</label></fieldset>
        <button className="primary-button">Save profile</button>
      </form>
      <form onSubmit={changePassword} className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6"><h2 className="font-bold">Change password</h2><input type="password" autoComplete="new-password" className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" placeholder="New password" value={password} onChange={(event) => setPassword(event.target.value)} /><button className="primary-button mt-3">Change password</button></form>
      <form onSubmit={changeEmail} className="mt-5 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6"><h2 className="font-bold">Change email</h2><input type="email" autoComplete="email" className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" placeholder="New email address" value={email} onChange={(event) => setEmail(event.target.value)} /><button className="primary-button mt-3">Request email verification</button></form>
      <button type="button" onClick={requestDeletion} className="mt-5 rounded-xl border border-red-500/40 px-4 py-3 text-sm font-semibold text-red-600">Request account deletion</button>
    </div>
  )
}
