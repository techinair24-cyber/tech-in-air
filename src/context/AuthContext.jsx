import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)

  async function loadProfile(currentSession = session) {
    if (!supabase || !currentSession?.user) {
      setProfile(null)
      return null
    }
    const { data, error } = await supabase.rpc('get_customer_profile')
    if (!error && data) {
      setProfile(data)
      return data
    }
    if (!error && !data) {
      const metadata = currentSession.user.user_metadata || {}
      const { data: ensured } = await supabase.rpc('ensure_customer_profile', {
        p_full_name: metadata.full_name || 'Customer',
        p_mobile_phone: metadata.mobile_phone || null
      })
      if (ensured) {
        setProfile(ensured)
        return ensured
      }
    }
    setProfile(null)
    return null
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return undefined
    }

    let active = true
    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) setSession(null)
      else setSession(data.session)
      setLoading(false)
    })

    const { data: subscription } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return
        setSession(nextSession)
        setProfile(null)
        if (nextSession?.user) {
          window.setTimeout(() => {
            if (active) void loadProfile(nextSession)
          }, 0)
        }
      }
    )

    return () => {
      active = false
      subscription.subscription.unsubscribe()
    }
  }, [])

  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    setProfile(null)
  }

  const value = useMemo(() => ({
    session,
    user: session?.user || null,
    profile,
    loading,
    isConfigured: isSupabaseConfigured,
    isVerified: Boolean(session?.user?.email_confirmed_at),
    refreshProfile: loadProfile,
    signOut
  }), [session, profile, loading])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside AuthProvider')
  return value
}
