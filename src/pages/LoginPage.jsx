import { useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail, Sparkles, User } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getErrorMessage, isSupabaseConfigured } from '../lib/supabase'

export function LoginPage() {
  const { user, signIn, signUp } = useAuth()
  const toast = useToast()
  const location = useLocation()
  const from = location.state?.from?.pathname || '/dashboard'

  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  if (user) {
    return <Navigate to={from} replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.')
      return
    }

    if (mode === 'register' && !fullName.trim()) {
      setErrorMsg('Please enter your full name.')
      return
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'login') {
        await signIn(email.trim(), password)
        toast.success('Welcome back', 'Signed in to Brands for Kids.')
      } else {
        const res = await signUp(email.trim(), password, fullName.trim())
        if (res?.session) {
          toast.success('Account created', 'Your account is ready.')
        } else {
          toast.info(
            'Check your email',
            'Account created. If email confirmation is enabled in Supabase, please verify your email before signing in.'
          )
          setMode('login')
        }
      }
    } catch (err) {
      const msg = getErrorMessage(err)
      setErrorMsg(msg)
      toast.error('Authentication failed', msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#111111] px-4 py-12">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFD600] text-[#111111] shadow-lg shadow-[#FFD600]/10">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Brands for Kids</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Children&apos;s Clothing Inventory &amp; Orders Management
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-6 rounded-2xl border border-orange-500/40 bg-orange-500/10 p-4 text-left">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
              <div className="text-xs text-neutral-200 leading-relaxed">
                <p className="font-semibold text-orange-300">Supabase Configuration Required</p>
                <p className="mt-1 text-neutral-300">
                  Copy <code className="rounded bg-black/50 px-1 py-0.5 text-[#FFD600]">.env.example</code> to{' '}
                  <code className="rounded bg-black/50 px-1 py-0.5 text-[#FFD600]">.env</code> and set{' '}
                  <code className="rounded bg-black/50 px-1 py-0.5">VITE_SUPABASE_URL</code> and{' '}
                  <code className="rounded bg-black/50 px-1 py-0.5">VITE_SUPABASE_ANON_KEY</code>, then run{' '}
                  <code className="rounded bg-black/50 px-1 py-0.5">supabase/schema.sql</code> in Supabase SQL Editor.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Auth Card */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6 sm:p-8 shadow-2xl shadow-black/50">
          <div className="mb-6 flex rounded-xl bg-[#111111] p-1 border border-neutral-800">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setErrorMsg('')
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-[#FFD600] text-[#111111]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Staff Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setErrorMsg('')
              }}
              className={`flex-1 rounded-lg py-2 text-xs font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-[#FFD600] text-[#111111]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {errorMsg && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Full Name
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Sara Ahmed"
                    className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 pl-10 pr-4 text-sm text-white placeholder-neutral-500 outline-none transition-colors focus:border-[#FFD600]"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="moderator@brandsforkids.com"
                  autoComplete="email"
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 pl-10 pr-4 text-sm text-white placeholder-neutral-500 outline-none transition-colors focus:border-[#FFD600]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 pl-10 pr-10 text-sm text-white placeholder-neutral-500 outline-none transition-colors focus:border-[#FFD600]"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !isSupabaseConfigured}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Sign In to Dashboard' : 'Create Staff Account'}
            </button>
          </form>

          {mode === 'register' && (
            <p className="mt-4 text-center text-[11px] text-neutral-400 leading-relaxed">
              The first account registered automatically becomes <span className="text-[#FFD600] font-medium">Admin</span>. Subsequent accounts start as <span className="text-white font-medium">Moderator</span>.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

