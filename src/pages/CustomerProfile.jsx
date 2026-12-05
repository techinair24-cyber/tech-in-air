import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { rpcCustomer } from '../lib/customerApi'
import { useAuth } from '../context/AuthContext'
import {
  getBillingAddressFields,
  updateBillingAddress
} from '../lib/customerProfileData.mjs'

const fieldClass = 'mt-2 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-slate-900 outline-none focus:border-blue-500 dark:text-slate-100'
const addressFieldNames = ['addressLine1', 'addressLine2', 'city', 'state', 'postalCode', 'country']

export default function CustomerProfile() {
  const { profile, refreshProfile, isVerified } = useAuth()
  const [values, setValues] = useState({
    fullName: '',
    mobilePhone: '',
    address: getBillingAddressFields({})
  })
  const [preferences, setPreferences] = useState({
    emailTransactional: true,
    whatsappTransactional: false,
    marketing: false
  })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!profile) return
    setValues({
      fullName: profile.fullName || '',
      mobilePhone: profile.mobilePhone || '',
      address: getBillingAddressFields(profile.billingAddress)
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
    if (values.fullName.trim().length < 2 || values.fullName.trim().length > 120) {
      setError('Enter your full name (2–120 characters).')
      return
    }
    if (values.mobilePhone.trim() &&
        !/^\+[1-9]\d{7,14}$/.test(values.mobilePhone.trim())) {
      setError('Enter a mobile number with country code, such as +919876543210.')
      return
    }

    setSaving(true)
    try {
      const { error: rpcError } = await rpcCustomer('update_customer_profile', {
        p_full_name: values.fullName.trim(),
        p_mobile_phone: values.mobilePhone.trim() || null,
        p_billing_address: updateBillingAddress(profile?.billingAddress, values.address),
        p_notification_preferences: preferences
      })
      if (rpcError) {
        setError('Your profile and notification preferences could not be saved. Please try again.')
        return
      }
      const refreshedProfile = await refreshProfile()
      if (!refreshedProfile) {
        setError('Your profile was saved, but the updated profile could not be reloaded. Please refresh and try again.')
        return
      }
      setMessage('Profile and notification preferences updated.')
    } catch {
      setError('Your profile and notification preferences could not be saved. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Link to="/account" className="text-sm text-blue-500">← My Account</Link>
          <h1 className="mt-3 text-3xl font-bold">My Profile</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">Manage your customer information, billing address and notification choices.</p>
        </div>
        <Link to="/account/security" className="rounded-xl border border-[var(--border)] px-4 py-3 text-center text-sm font-semibold">Account &amp; Security</Link>
      </div>

      <section className="mt-6 flex flex-col gap-2 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className="min-w-0 break-all"><span className="font-semibold">Email:</span> {profile?.email || 'Not available'}</p>
        <span className={`w-fit rounded-full px-3 py-1 text-xs font-semibold ${isVerified ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>
          {isVerified ? 'Email verified' : 'Email verification required'}
        </span>
      </section>

      {error && <p role="alert" className="mt-5 rounded-xl bg-red-500/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}
      {message && <p role="status" className="mt-5 rounded-xl bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">{message}</p>}

      <form onSubmit={save} className="mt-5 space-y-6 rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
        <section>
          <h2 className="text-lg font-bold">Personal information</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium">Full name<input required autoComplete="name" className={fieldClass} value={values.fullName} onChange={(event) => setValues((current) => ({ ...current, fullName: event.target.value }))} /></label>
            <label className="block text-sm font-medium">Mobile number<input inputMode="tel" autoComplete="tel" placeholder="+919876543210" className={fieldClass} value={values.mobilePhone} onChange={(event) => setValues((current) => ({ ...current, mobilePhone: event.target.value }))} /></label>
          </div>
        </section>

        <section className="border-t border-[var(--border)] pt-5">
          <h2 className="text-lg font-bold">Optional billing address</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {addressFieldNames.map((name) => {
              const label = {
                addressLine1: 'Address line 1',
                addressLine2: 'Address line 2',
                city: 'City',
                state: 'State / Province',
                postalCode: 'Postal code',
                country: 'Country'
              }[name]
              const autocomplete = {
                addressLine1: 'address-line1',
                addressLine2: 'address-line2',
                city: 'address-level2',
                state: 'address-level1',
                postalCode: 'postal-code',
                country: 'country-name'
              }[name]
              return (
                <label key={name} className="block text-sm font-medium">
                  {label}
                  <input
                    autoComplete={autocomplete}
                    className={fieldClass}
                    value={values.address[name]}
                    onChange={(event) => setValues((current) => ({
                      ...current,
                      address: { ...current.address, [name]: event.target.value }
                    }))}
                  />
                </label>
              )
            })}
          </div>
        </section>

        <section className="border-t border-[var(--border)] pt-5">
          <h2 className="text-lg font-bold">Notification preferences</h2>
          <div className="mt-4 space-y-3">
            <label className="flex items-start gap-3 text-sm"><input className="mt-1" type="checkbox" checked={preferences.emailTransactional} onChange={(event) => setPreferences((current) => ({ ...current, emailTransactional: event.target.checked }))} /><span>Email order and account notifications</span></label>
            <label className="flex items-start gap-3 text-sm"><input className="mt-1" type="checkbox" checked={preferences.marketing} onChange={(event) => setPreferences((current) => ({ ...current, marketing: event.target.checked }))} /><span>Optional marketing email</span></label>
          </div>
        </section>
        <button type="submit" disabled={saving} className="primary-button disabled:cursor-not-allowed disabled:opacity-60">{saving ? 'Saving profile…' : 'Save profile'}</button>
      </form>
    </div>
  )
}
