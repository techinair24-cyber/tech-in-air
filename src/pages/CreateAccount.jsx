import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { signUpCustomer } from '../lib/customerApi'
import { validateCustomerRegistration } from '../lib/customerAccountValidation.mjs'

const field = 'mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm outline-none focus:border-blue-500'

export default function CreateAccount() {
  const [values, setValues] = useState({ fullName: '', email: '', phone: '', password: '', confirmPassword: '' })
  const [consent, setConsent] = useState({ terms: false, privacy: false, whatsapp: false })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function update(fieldName, value) {
    setValues((current) => ({ ...current, [fieldName]: value }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    const validationError = validateCustomerRegistration(values, consent)
    if (validationError) return setError(validationError)
    setBusy(true)
    const { error: authError } = await signUpCustomer({
      fullName: values.fullName,
      email: values.email,
      phone: values.phone,
      password: values.password,
      whatsappConsent: consent.whatsapp
    })
    setBusy(false)
    if (authError) return setError(authError.message)
    setMessage('Account created. Check your email and verify your account before signing in.')
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-12">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-500">Tech in Air Account</p>
        <h1 className="mt-2 text-3xl font-bold">Create Account</h1>
        {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
        {message && <p role="status" className="mt-5 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}
        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <label className="block text-sm font-medium">Full name<input required autoComplete="name" className={field} value={values.fullName} onChange={(event) => update('fullName', event.target.value)} /></label>
          <label className="block text-sm font-medium">Email address<input required type="email" autoComplete="email" className={field} value={values.email} onChange={(event) => update('email', event.target.value)} /></label>
          <label className="block text-sm font-medium">Mobile number<input required inputMode="tel" placeholder="+919876543210" autoComplete="tel" className={field} value={values.phone} onChange={(event) => update('phone', event.target.value)} /></label>
          <label className="block text-sm font-medium">Password
            <span className="relative block"><input required type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={field} value={values.password} onChange={(event) => update('password', event.target.value)} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-3 top-[22px]" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span>
          </label>
          <label className="block text-sm font-medium">Confirm password<input required type={showPassword ? 'text' : 'password'} autoComplete="new-password" className={field} value={values.confirmPassword} onChange={(event) => update('confirmPassword', event.target.value)} /></label>
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={consent.terms} onChange={(event) => setConsent((current) => ({ ...current, terms: event.target.checked }))} /><span>I accept the <Link className="text-blue-500" to="/terms-and-conditions">Terms and Conditions</Link>.</span></label>
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={consent.privacy} onChange={(event) => setConsent((current) => ({ ...current, privacy: event.target.checked }))} /><span>I accept the <Link className="text-blue-500" to="/privacy-policy">Privacy Policy</Link>.</span></label>
          <label className="flex gap-3 text-sm"><input type="checkbox" checked={consent.whatsapp} onChange={(event) => setConsent((current) => ({ ...current, whatsapp: event.target.checked }))} /><span>Optional: send WhatsApp transactional updates to this number.</span></label>
          <button disabled={busy} className="primary-button w-full" type="submit">{busy ? 'Creating account…' : 'Create Account'}</button>
        </form>
        <p className="mt-5 text-center text-sm text-[var(--muted)]">Already have an account? <Link className="text-blue-500" to="/login">Login</Link></p>
      </div>
    </div>
  )
}
