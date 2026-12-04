import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { rpcCustomer } from '../lib/customerApi'
import { isAuthenticatedCustomer } from '../lib/customerAuth.mjs'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [profileLoadError, setProfileLoadError] = useState(false)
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

    const { data: existingProfile, error: profileError } =
      await rpcCustomer('get_customer_profile')
    if (requestId !== profileRequestId.current) return null
    if (profileError) {
      setProfile(null)
      setProfileLoadError(true)
      return null
    }

    const metadata = currentUser.user_metadata || {}
    const metadataName = [metadata.full_name, metadata.name]
      .find((name) => typeof name === 'string' && name.trim())
      ?.trim()
    let customerProfile = existingProfile
    if (!customerProfile ||
        (customerProfile.fullName === 'Customer' && metadataName)) {
      const { data: ensuredProfile, error: ensureError } = await rpcCustomer(
        'ensure_customer_profile',
        {
          p_full_name: metadataName || customerProfile?.fullName || 'Customer',
          p_mobile_phone: metadata.mobile_phone || null
        }
      )
      if (requestId !== profileRequestId.current) return null
      if (ensureError) {
        setProfile(null)
        setProfileLoadError(true)
        return null
      }
      customerProfile = ensuredProfile
    }

    if (!customerProfile || customerProfile.id !== currentUser.id) {
      setProfile(null)
      setProfileLoadError(true)
      return null
    }

    setProfileLoadError(false)
    setProfile(customerProfile)
    return customerProfile
  }

  async function refreshProfile() {
    const requestId = ++profileRequestId.current
    setProfileLoadError(false)
    return loadCustomerProfile(session, requestId)
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }

    let active = true
    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return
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
    loading,
    isConfigured: isSupabaseConfigured,
    isVerified: Boolean(session?.user?.email_confirmed_at),
    isCustomer: isAuthenticatedCustomer(session?.user, profile),
    refreshProfile,
    signOut
  }), [session, profile, profileLoadError, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
