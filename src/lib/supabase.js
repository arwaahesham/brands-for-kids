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
      },
    })
  : null

/**
 * Helper to parse Supabase / PostgreSQL errors into clear user-facing messages
 */
export function getErrorMessage(error, fallback = 'An unexpected error occurred.') {
  if (!error) return fallback
  if (typeof error === 'string') return error
  if (error.message) {
    if (error.message.includes('duplicate key') && error.message.includes('sku')) {
      return 'This SKU already exists. Please use a unique product code.'
    }
    if (error.message.includes('duplicate key') && error.message.includes('phone')) {
      return 'A customer with this phone number already exists.'
    }
    if (error.message.includes('Invalid login credentials')) {
      return 'Invalid email or password. Please check your credentials.'
    }
    return error.message
  }
  return fallback
}

