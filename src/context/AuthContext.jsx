import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import { DEFAULT_CURRENCY, DEFAULT_LOW_STOCK_THRESHOLD } from '../lib/constants'

const AuthContext = createContext(null)

function readAuthFlowFromUrl() {
  try {
    const search = new URLSearchParams(window.location.search)
    const hashRaw = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash
    const hash = new URLSearchParams(hashRaw)

    const type = search.get('type') || hash.get('type') || ''
    const error = search.get('error') || hash.get('error') || ''
    const errorCode = search.get('error_code') || hash.get('error_code') || ''
    const errorDescription =
      search.get('error_description') || hash.get('error_description') || ''

    return {
      flowType: type === 'invite' || type === 'recovery' ? type : null,
      urlError: error || errorCode || errorDescription ? { error, errorCode, errorDescription } : null,
    }
  } catch {
    return { flowType: null, urlError: null }
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [settings, setSettings] = useState({
    brand_name: 'Brands for Kids',
    currency: DEFAULT_CURRENCY,
    default_low_stock_threshold: DEFAULT_LOW_STOCK_THRESHOLD,
    default_shipping_fee: 60,
    store_phone: '',
    store_address: '',
  })
  const [loading, setLoading] = useState(true)
  const [authFlowMode, setAuthFlowMode] = useState(() => readAuthFlowFromUrl().flowType)
  const [authUrlError, setAuthUrlError] = useState(() => readAuthFlowFromUrl().urlError)

  const loadUserProfileAndSettings = useCallback(async (authUser) => {
    if (!supabase || !authUser) {
      setProfile(null)
      return
    }

    const [{ data: prof, error: profError }, { data: storeCfg }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', authUser.id).maybeSingle(),
      supabase.from('store_settings').select('*').eq('id', 1).maybeSingle(),
    ])

    if (!profError && prof) {
      setProfile(prof)
    } else {
      setProfile({
        id: authUser.id,
        full_name: authUser.user_metadata?.full_name || authUser.email?.split('@')[0] || 'User',
        email: authUser.email,
        role: authUser.app_metadata?.role === 'admin' ? 'admin' : 'moderator',
        permissions: {
          manage_products: true,
          manage_inventory: true,
          manage_orders: true,
          manage_customers: true,
          view_reports: true,
          delete_records: false,
        },
        is_active: true,
      })
    }

    if (storeCfg) {
      setSettings(storeCfg)
    }
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false)
      return
    }

    let mounted = true

    supabase.auth
      .getSession()
      .then(async ({ data: { session: currentSession } }) => {
        if (!mounted) return
        setSession(currentSession)
        setUser(currentSession?.user ?? null)
        if (currentSession?.user) {
          await loadUserProfileAndSettings(currentSession.user)
        }
        if (mounted) setLoading(false)
      })
      .catch(() => {
        if (mounted) setLoading(false)
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!mounted) return
      if (event === 'PASSWORD_RECOVERY') {
        setAuthFlowMode('recovery')
      }
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      if (nextSession?.user) {
        await loadUserProfileAndSettings(nextSession.user)
      } else {
        setProfile(null)
      }
      setLoading(false)
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [loadUserProfileAndSettings])

  const signIn = async (email, password) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    return data
  }

  const resetPasswordForEmail = async (email) => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/set-password?type=recovery`,
    })
    if (error) throw error
    return data
  }

  const completePasswordSetup = async (newPassword, fullName = '') => {
    if (!supabase) throw new Error('Supabase is not configured.')
    const trimmedName = fullName.trim()
    const updatePayload = {
      password: newPassword,
      data: {
        needs_password_setup: false,
        ...(trimmedName ? { full_name: trimmedName } : {}),
      },
    }
    const { data, error } = await supabase.auth.updateUser(updatePayload)
    if (error) throw error

    if (trimmedName && data?.user?.id) {
      await supabase
        .from('profiles')
        .update({ full_name: trimmedName })
        .eq('id', data.user.id)
    }

    setAuthFlowMode(null)
    if (data?.user) {
      setUser(data.user)
      await loadUserProfileAndSettings(data.user)
    }
    return data
  }

  const clearAuthUrlError = useCallback(() => {
    setAuthUrlError(null)
  }, [])

  const signOut = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    setSession(null)
    setUser(null)
    setProfile(null)
    setAuthFlowMode(null)
  }

  const refreshProfileAndSettings = async () => {
    if (user) {
      await loadUserProfileAndSettings(user)
    }
  }

  const isAdmin = profile?.role === 'admin'
  const isActive = profile?.is_active !== false
  const needsPasswordSetup = Boolean(
    user && (authFlowMode === 'invite' || authFlowMode === 'recovery' || user.user_metadata?.needs_password_setup === true)
  )

  const hasPermission = useCallback(
    (permKey) => {
      if (!profile || !isActive) return false
      if (profile.role === 'admin') return true
      if (!permKey) return true
      return Boolean(profile.permissions?.[permKey])
    },
    [profile, isActive]
  )

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        settings,
        loading,
        isAdmin,
        isActive,
        authFlowMode,
        needsPasswordSetup,
        authUrlError,
        clearAuthUrlError,
        hasPermission,
        signIn,
        resetPasswordForEmail,
        completePasswordSetup,
        signOut,
        refreshProfileAndSettings,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider')
  return ctx
}
