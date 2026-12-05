import { isSupabaseConfigured, supabase } from './supabase'
import { getAuthRedirectUrl } from './authRedirects.mjs'

function unavailable() {
  const error = new Error('Customer accounts are not configured.')
  error.code = 'CUSTOMER_SUPABASE_NOT_CONFIGURED'
  return { data: null, error }
}

function logRpcFailure(name, error) {
  const rpc = typeof name === 'string' && /^[a-z_]{1,64}$/.test(name)
    ? name
    : 'unknown'
  const code = typeof error?.code === 'string' && /^[A-Z0-9_]{1,32}$/.test(error.code)
    ? error.code
    : 'unknown'
  console.error(JSON.stringify({ event: 'customer_rpc_failed', rpc, code }))
}

export async function rpcCustomer(name, args = {}) {
  if (!isSupabaseConfigured || !supabase) {
    const result = unavailable()
    logRpcFailure(name, result.error)
    return result
  }
  const result = await supabase.rpc(name, args)
  if (result.error) logRpcFailure(name, result.error)
  return result
}

export async function signInWithPassword(email, password) {
  if (!supabase) return unavailable()
  return supabase.auth.signInWithPassword({ email: email.trim(), password })
}

export async function signUpCustomer({
  fullName,
  email,
  phone,
  password,
  whatsappConsent = false
}) {
  if (!supabase) return unavailable()
  return supabase.auth.signUp({
    email: email.trim(),
    password,
    options: {
      data: {
        full_name: fullName.trim(),
        mobile_phone: phone.trim(),
        whatsapp_notification_consent: whatsappConsent
      },
      emailRedirectTo: getAuthRedirectUrl('/verify-email', window.location.origin)
    }
  })
}

export async function resendVerification(email) {
  if (!supabase) return unavailable()
  return supabase.auth.resend({
    type: 'signup',
    email: email.trim(),
    options: { emailRedirectTo: getAuthRedirectUrl('/verify-email', window.location.origin) }
  })
}

export async function requestPasswordReset(email) {
  if (!supabase) return unavailable()
  return supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: getAuthRedirectUrl('/reset-password', window.location.origin)
  })
}

export async function updatePassword(password) {
  if (!supabase) return unavailable()
  return supabase.auth.updateUser({ password })
}

export async function updateEmail(email) {
  if (!supabase) return unavailable()
  return supabase.auth.updateUser({
    email: email.trim(),
    options: { emailRedirectTo: getAuthRedirectUrl('/verify-email', window.location.origin) }
  })
}

export async function completeCustomerRegistration({
  fullName,
  phone,
  termsAccepted,
  privacyAccepted
}) {
  return rpcCustomer('complete_customer_registration', {
    p_full_name: fullName.trim(),
    p_mobile_phone: phone.trim(),
    p_terms_accepted: termsAccepted === true,
    p_privacy_accepted: privacyAccepted === true
  })
}

export async function completeCustomerProfileSetup({
  fullName,
  phone,
  termsAccepted,
  privacyAccepted
}) {
  return rpcCustomer('complete_customer_profile_setup', {
    p_full_name: fullName.trim(),
    p_mobile_phone: phone.trim(),
    p_terms_accepted: termsAccepted === true,
    p_privacy_accepted: privacyAccepted === true
  })
}

export async function signInWithGoogle({ registration = false } = {}) {
  if (!supabase) return unavailable()
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: getAuthRedirectUrl(
        registration ? '/create-account?oauth=registration' : '/account',
        window.location.origin
      )
    }
  })
}
