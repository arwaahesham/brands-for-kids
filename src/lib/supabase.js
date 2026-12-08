import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('your-project-id') &&
    !supabaseAnonKey.includes('your-supabase-anon-key')
)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storage: typeof window !== 'undefined' ? window.localStorage : undefined,
        storageKey: 'bfk-auth-token',
      },
    })
  : null

/**
 * Helper to parse Supabase / PostgreSQL errors into clear bilingual user-facing messages
 */
export function getErrorMessage(error, fallbackOrT = 'An unexpected error occurred.', maybeT = null) {
  const t = typeof fallbackOrT === 'function' ? fallbackOrT : maybeT
  const fallback =
    typeof fallbackOrT === 'string'
      ? fallbackOrT
      : t
        ? t('errors.unexpected')
        : 'An unexpected error occurred.'

  if (!error) return fallback
  const msg = typeof error === 'string' ? error : error.message || error.error_description || ''
  if (!msg) return fallback

  if (msg.includes('duplicate key') && msg.includes('sku')) {
    return t ? t('errors.duplicateSku') : 'This SKU already exists. Please use a unique product code.'
  }
  if (msg.includes('duplicate key') && msg.includes('phone')) {
    return t ? t('errors.duplicatePhone') : 'A customer with this phone number already exists.'
  }
  if (msg.includes('Invalid login credentials')) {
    return t ? t('errors.invalidCredentials') : 'Invalid email or password. Please check your credentials.'
  }
  if (msg.includes('Email not confirmed')) {
    return t ? t('errors.emailNotConfirmed') : 'Please verify your email or complete your invitation before signing in.'
  }
  if (msg.toLowerCase().includes('already been registered') || msg.toLowerCase().includes('already exists')) {
    return t ? t('errors.userAlreadyExists') : 'A user with this email address already exists.'
  }
  if (msg.toLowerCase().includes('signups not allowed')) {
    return t ? t('errors.signupDisabled') : 'Public registration is disabled. Please ask an Admin for an invitation.'
  }
  if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('otp_expired')) {
    return t ? t('errors.expiredLink') : 'This invitation or reset link has expired. Please request a new one.'
  }
  if (msg.includes('Permission denied')) {
    return t ? t('errors.permissionDenied') : msg
  }
  if (msg.includes('Insufficient stock')) {
    return t ? `${t('errors.insufficientStock')} (${msg})` : msg
  }
  if (msg.includes('missing inventory') || msg.includes('no longer linked to an inventory record') || msg.includes('Inventory record')) {
    return t ? `${t('errors.missingInventory')} (${msg})` : msg
  }
  return msg
}
