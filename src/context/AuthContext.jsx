import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { rpcCustomer } from '../lib/customerApi'
import {
  isAuthCallbackUrl,
  shouldCleanAuthCallback,
  cleanAuthCallbackUrl
} from '../lib/authUrlFragment.mjs'
import {
  isAuthenticatedCustomer,
  requiresCustomerProfileSetup
} from '../lib/customerAuth.mjs'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [profileLoadError, setProfileLoadError] = useState(false)
  const [authError, setAuthError] = useState('')
  const [loading, setLoading] = useState(true)
  const profileRequestId = useRef(0)

  async function loadCustomerProfile(currentSession, requestId) {
    const currentUser = currentSession?.user
    if (!supabase || !currentUser ||
        currentUser.app_metadata?.role === 'admin' ||
        !currentUser.email_confirmed_at) {
      setProfile(null)
      return null
    }

    try {
      const { data: existingProfile, error: profileError } =
        await rpcCustomer('get_customer_profile')
      if (requestId !== profileRequestId.current) return null
      if (profileError) {
        setProfile(null)
        setProfileLoadError(true)
        return null
      }

      if (!existingProfile) {
        setProfile(null)
        setProfileLoadError(false)
        return null
      }

      const metadata = currentUser.user_metadata || {}
      const metadataName = [metadata.full_name, metadata.name]
        .find((name) => typeof name === 'string' && name.trim())
        ?.trim()
      let customerProfile = existingProfile
      const savedPhone = customerProfile.mobilePhone || null
      const savedPhoneIsValid = !savedPhone || /^\+[1-9]\d{7,14}$/.test(savedPhone)
      if (customerProfile.accountStatus !== 'deleted' &&
          customerProfile.fullName === 'Customer' &&
          metadataName &&
          savedPhoneIsValid) {
        const { data: updatedProfile, error: updateError } = await rpcCustomer(
          'update_customer_profile',
          {
            p_full_name: metadataName || customerProfile?.fullName || 'Customer',
            p_mobile_phone: savedPhone,
            p_billing_address: customerProfile.billingAddress || {},
            p_notification_preferences: customerProfile.notificationPreferences || {}
          }
        )
        if (requestId !== profileRequestId.current) return null
        if (updateError) {
          setProfile(null)
          setProfileLoadError(true)
          return null
        }
        customerProfile = updatedProfile
      }

      if (!customerProfile || customerProfile.id !== currentUser.id) {
        setProfile(null)
        setProfileLoadError(true)
        return null
      }

      setProfileLoadError(false)
      setProfile(customerProfile)
      return customerProfile
    } catch {
      if (requestId !== profileRequestId.current) return null
      setProfile(null)
      setProfileLoadError(true)
      return null
    }
  }

  async function refreshProfile() {
    const requestId = ++profileRequestId.current
    const recoveringProfileError = profileLoadError
    if (recoveringProfileError) setLoading(true)
    try {
      return await loadCustomerProfile(session, requestId)
    } finally {
      if (recoveringProfileError && requestId === profileRequestId.current) {
        setLoading(false)
      }
    }
  }

  async function refreshSession() {
    if (!supabase) {
      return { data: null, error: new Error('Customer accounts are not configured.') }
    }
    const { data, error } = await supabase.auth.getSession()
    if (error) return { data: null, error }
    setSession(data.session)
    return { data: data.session, error: null }
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }

    let active = true
    const { data: subscription } = supabase.auth.onAuthStateChange(
      (event, nextSession) => {
        if (!active) return
        const callbackUrl = window.location.href
        if (shouldCleanAuthCallback(event, nextSession, callbackUrl)) {
          const cleanedUrl = cleanAuthCallbackUrl(callbackUrl)
          if (cleanedUrl) {
            window.history.replaceState(window.history.state, '', cleanedUrl)
          }
        }
        if (nextSession?.user) {
          setAuthError('')
        } else if (event === 'INITIAL_SESSION' && isAuthCallbackUrl(callbackUrl)) {
          setAuthError('Sign-in could not be completed. Please try again.')
        }
        const requestId = ++profileRequestId.current
        setSession(nextSession)
        setProfile(null)
        setProfileLoadError(false)
        if (!nextSession?.user) {
          setLoading(false)
          return
        }
        setLoading(true)
        window.setTimeout(() => {
          if (!active || requestId !== profileRequestId.current) return
          void loadCustomerProfile(nextSession, requestId).finally(() => {
            if (active && requestId === profileRequestId.current) setLoading(false)
          })
        }, 0)
      }
    )

    return () => {
      active = false
      profileRequestId.current += 1
      subscription.subscription.unsubscribe()
    }
  }, [])

  async function signOut() {
    if (!supabase) return null
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) return error
    setSession(null)
    setProfile(null)
    setProfileLoadError(false)
    return null
  }

  const value = useMemo(() => ({
    session,
    user: session?.user || null,
    profile,
    profileLoadError,
    authError,
    loading,
    isConfigured: isSupabaseConfigured,
    isVerified: Boolean(session?.user?.email_confirmed_at),
    isCustomer: isAuthenticatedCustomer(session?.user, profile),
    requiresCustomerSetup: requiresCustomerProfileSetup(session?.user, profile),
    refreshProfile,
    refreshSession,
    clearAuthError: () => setAuthError(''),
    signOut
  }), [session, profile, profileLoadError, authError, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
