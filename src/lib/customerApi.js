import { isSupabaseConfigured, supabase } from './supabase'
import { getAuthRedirectUrl } from './authRedirects.mjs'

function unavailable() {
  return { data: null, error: new Error('Customer accounts are not configured.') }
}

export async function rpcCustomer(name, args = {}) {
  if (!isSupabaseConfigured || !supabase) return unavailable()
  return supabase.rpc(name, args)
}

export async function signInWithPassword(email, password) {
  if (!supabase) return unavailable()
  return supabase.auth.signInWithPassword({ email: email.trim(), password })
}

export async function signUpCustomer({ fullName, email, phone, password, whatsappConsent }) {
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

export async function signInWithGoogle() {
  if (!supabase) return unavailable()
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: getAuthRedirectUrl('/account', window.location.origin) }
  })
}
