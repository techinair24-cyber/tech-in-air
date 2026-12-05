import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import {
  rpcCustomer,
  signInWithGoogle,
  signUpCustomer,
  updateCustomerConsent
} from '../lib/customerApi'
import {
  isGoogleAuthEnabled,
  validateCustomerProfileSetup,
  validateCustomerRegistration
} from '../lib/customerAccountValidation.mjs'
import { useAuth } from '../context/AuthContext'

const field = 'mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm outline-none focus:border-blue-500'

export default function CreateAccount() {
  const {
    isConfigured,
    loading: authLoading,
    user,
    profile,
    isCustomer,
    requiresCustomerSetup,
    refreshProfile,
    refreshSession
  } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const initializedSetupFor = useRef(null)
  const googleEnabled = isConfigured &&
    isGoogleAuthEnabled(import.meta.env.VITE_SUPABASE_GOOGLE_AUTH_ENABLED)
  const [values, setValues] = useState({ fullName: '', email: '', phone: '', password: '', confirmPassword: '' })
  const [consent, setConsent] = useState({ terms: false, privacy: false, whatsapp: false })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const profileSetup = Boolean(user && isCustomer && requiresCustomerSetup)

  useEffect(() => {
    if (!authLoading && isCustomer && !requiresCustomerSetup) {
      navigate('/account', { replace: true })
    }
  }, [authLoading, isCustomer, requiresCustomerSetup, navigate])

  useEffect(() => {
    if (!profileSetup || !profile || initializedSetupFor.current === user.id) return
    initializedSetupFor.current = user.id
    const metadata = user.user_metadata || {}
    setValues((current) => ({
      ...current,
      fullName: profile.fullName && profile.fullName !== 'Customer'
        ? profile.fullName
        : metadata.full_name || metadata.name || '',
      email: profile.email || user.email || '',
      phone: profile.mobilePhone || metadata.mobile_phone || ''
    }))
    setConsent({
      terms: metadata.customer_terms_accepted === true,
      privacy: metadata.customer_privacy_accepted === true,
      whatsapp: false
    })
  }, [profileSetup, profile, user])

  function update(fieldName, value) {
    setValues((current) => ({ ...current, [fieldName]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')

    if (profileSetup) {
      const validationError = validateCustomerProfileSetup({
        fullName: values.fullName,
        phone: values.phone
      }, consent)
      if (validationError) return setError(validationError)
      setBusy(true)
      try {
        const { error: profileError } = await rpcCustomer('update_customer_profile', {
          p_full_name: values.fullName.trim(),
          p_mobile_phone: values.phone.trim(),
          p_billing_address: profile.billingAddress || {},
          p_notification_preferences: profile.notificationPreferences || {
            emailTransactional: true,
            whatsappTransactional: false,
            marketing: false
          }
        })
        if (profileError) {
          setError('Your customer profile could not be saved. Please try again.')
          return
        }

        const { error: consentError } = await updateCustomerConsent()
        if (consentError) {
          setError('Your profile was saved, but policy consent could not be recorded.')
          return
        }

        const { error: sessionError } = await refreshSession()
        if (sessionError) {
          setError('Your profile was saved, but the updated session could not be confirmed. Please refresh and try again.')
          return
        }

        const refreshedProfile = await refreshProfile()
        if (!refreshedProfile) {
          setError('Your profile was saved, but could not be reloaded. Please refresh and try again.')
          return
        }

        const requestedPath = location.state?.from
        const destination = typeof requestedPath === 'string' &&
          requestedPath.startsWith('/account')
          ? requestedPath
          : '/account'
        navigate(destination, { replace: true })
      } catch {
        setError('Your customer profile could not be saved. Please try again.')
      } finally {
        setBusy(false)
      }
      return
    }

    const validationError = validateCustomerRegistration(values, consent)
    if (validationError) return setError(validationError)
    setBusy(true)
    try {
      const { error: authError } = await signUpCustomer({
        fullName: values.fullName,
        email: values.email,
        phone: values.phone,
        password: values.password,
        whatsappConsent: false,
        termsAccepted: consent.terms,
        privacyAccepted: consent.privacy
      })
      if (authError) return setError(authError.message)
      setMessage('Account created. Check your email and verify your account before signing in.')
    } catch {
      setError('Your account could not be created. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setError('')
    setBusy(true)
    try {
      const { error: authError } = await signInWithGoogle()
      if (authError) {
        setBusy(false)
        setError(authError.message)
      }
    } catch {
      setBusy(false)
      setError('Google sign-in could not be started. Please try again.')
    }
  }

  if (authLoading) {
    return <div className="mx-auto max-w-lg px-4 py-12" role="status">Checking your account…</div>
  }

  if (isCustomer && !requiresCustomerSetup) {
    return <Navigate to="/account" replace />
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-500">Tech in Air Account</p>
        <h1 className="mt-2 text-3xl font-bold">{profileSetup ? 'Complete Your Account' : 'Create Account'}</h1>
        {profileSetup && <p className="mt-3 text-sm text-[var(--muted)]">Complete your profile and accept the customer policies to continue to your account.</p>}
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
        {message && <p role="status" className="mt-5 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Full name<input required autoComplete="name" className={field} value={values.fullName} onChange={(event) => update('fullName', event.target.value)} /></label>
          {!profileSetup && <label className="block text-sm font-medium">Email address<input required type="email" autoComplete="email" className={field} value={values.email} onChange={(event) => update('email', event.target.value)} /></label>}
          {profileSetup && <label className="block text-sm font-medium">Email address<input disabled type="email" autoComplete="email" className={`${field} opacity-70`} value={values.email} /></label>}
          <label className="block text-sm font-medium">Mobile number<input required inputMode="tel" placeholder="+919876543210" autoComplete="tel" className={field} value={values.phone} onChange={(event) => update('phone', event.target.value)} /></label>
          {!profileSetup && <label className="block text-sm font-medium">Password
            <span className="relative block"><input required type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={field} value={values.password} onChange={(event) => update('password', event.target.value)} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-3 top-[22px]" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>
          </label>}
          {!profileSetup && <label className="block text-sm font-medium">Confirm password<input required type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={field} value={values.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} /></label>}
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={consent.terms} onChange={(event) => setConsent((current) => ({ ...current, terms: event.target.checked }))} /><span>I accept the <Link className="text-blue-500" to="/terms-and-conditions">Terms and Conditions</Link>.</span></label>
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={consent.privacy} onChange={(event) => setConsent((current) => ({ ...current, privacy: event.target.checked }))} /><span>I accept the <Link className="text-blue-500" to="/privacy-policy">Privacy Policy</Link>.</span></label>
          <button disabled={busy} className="primary-button w-full" type="submit">{busy ? (profileSetup ? 'Saving profile…' : 'Creating account…') : (profileSetup ? 'Save and Continue' : 'Create Account')}</button>
        </form>
        {googleEnabled && !profileSetup && <button type="button" disabled={busy} onClick={google} className="mt-3 flex w-full items-center justify-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm font-semibold transition-colors hover:bg-blue-500/5 disabled:cursor-not-allowed disabled:opacity-60"><svg aria-hidden="true" viewBox="0 0 48 48" className="h-5 w-5"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 38.01 46.98 31.95 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a23.9 23.9 0 0 0 0 21.56l7.98-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.91 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>Continue with Google</button>}
        {!googleEnabled && !profileSetup && isConfigured && <p className="mt-3 text-center text-xs text-[var(--muted)]">Google sign-in is awaiting Supabase OAuth configuration.</p>}
        {!profileSetup && <p className="mt-5 text-center text-sm text-[var(--muted)]">Already have an account? <Link className="text-blue-500" to="/login">Login</Link></p>}
      </div>
    </div>
  )
}
