import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { getErrorMessage, isSupabaseConfigured } from '../lib/supabase'
import { BrandLogo } from '../components/ui/BrandLogo'

export function LoginPage() {
  const { user, needsPasswordSetup, authUrlError, clearAuthUrlError, signIn, resetPasswordForEmail } =
    useAuth()
  const toast = useToast()
  const { t } = useLanguage()
  const location = useLocation()
  const from = location.state?.from?.pathname || '/dashboard'

  const [mode, setMode] = useState('login')
  const [email, setEmail] = useState(() => {
    try {
      return window.localStorage.getItem('bfk_remembered_email') || ''
    } catch {
      return ''
    }
  })
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      const saved = window.localStorage.getItem('bfk_remember_me')
      return saved === null ? true : saved === 'true'
    } catch {
      return true
    }
  })
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [resetSent, setResetSent] = useState(false)

  useEffect(() => {
    if (authUrlError) {
      const msg = getErrorMessage(authUrlError.errorDescription || authUrlError.errorCode, t)
      setErrorMsg(msg || t('auth.invalidLinkDesc'))
      clearAuthUrlError()
    }
  }, [authUrlError, clearAuthUrlError, t])

  if (user && needsPasswordSetup) {
    return <Navigate to="/set-password" replace />
  }

  if (user) {
    return <Navigate to={from} replace />
  }

  const handleLoginSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (!email.trim() || !password) {
      setErrorMsg(t('auth.enterEmailAndPassword'))
      return
    }

    if (password.length < 6) {
      setErrorMsg(t('auth.passwordMinLength'))
      return
    }

    setSubmitting(true)
    try {
      const cleanEmail = email.trim()
      try {
        window.localStorage.setItem('bfk_remember_me', String(rememberMe))
        if (rememberMe) {
          window.localStorage.setItem('bfk_remembered_email', cleanEmail)
        } else {
          window.localStorage.removeItem('bfk_remembered_email')
        }
      } catch {
        // Ignore storage restrictions
      }
      await signIn(cleanEmail, password)
      toast.success(t('auth.welcomeToastTitle'), t('auth.welcomeToastDesc'))
    } catch (err) {
      const msg = getErrorMessage(err, t)
      setErrorMsg(msg)
      toast.error(t('auth.authFailedTitle'), msg)
    } finally {
      setSubmitting(false)
    }
  }

  const handleForgotSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')
    setResetSent(false)

    const cleanEmail = email.trim()
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(t('auth.enterValidEmail'))
      return
    }

    setSubmitting(true)
    try {
      await resetPasswordForEmail(cleanEmail)
      setResetSent(true)
      toast.success(t('auth.resetLinkSentTitle'), t('auth.resetLinkSentDesc'))
    } catch (err) {
      const msg = getErrorMessage(err, t)
      setErrorMsg(msg)
      toast.error(t('auth.resetFailedTitle'), msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#111111] px-4 py-12">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-8 text-center">
          <BrandLogo size="xl" className="mx-auto mb-4" />
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('brand.name')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('brand.tagline')}</p>
        </div>

        {!isSupabaseConfigured && (
          <div className="mb-6 rounded-2xl border border-orange-500/40 bg-orange-500/10 p-4 text-start">
            <div className="flex items-start gap-3">
              <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-orange-400" />
              <div className="text-xs text-neutral-200 leading-relaxed">
                <p className="font-semibold text-orange-300">{t('auth.supabaseRequiredTitle')}</p>
                <p className="mt-1 text-neutral-300">{t('auth.supabaseRequiredDesc')}</p>
              </div>
            </div>
          </div>
        )}

        {/* Auth Card */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6 sm:p-8 shadow-2xl shadow-black/50">
          <div className="mb-6 border-b border-neutral-800 pb-4">
            <h2 className="text-base font-bold text-white">
              {mode === 'login' ? t('auth.staffSignIn') : t('auth.forgotPasswordTitle')}
            </h2>
            {mode === 'forgot' && (
              <p className="mt-1 text-xs text-neutral-400 leading-relaxed">
                {t('auth.forgotPasswordDesc')}
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {resetSent && mode === 'forgot' && (
            <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{t('auth.resetLinkSentDesc')}</span>
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('auth.emailLabel')}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    autoComplete="email"
                    className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none transition-colors focus:border-[#FFD600]"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="block text-xs font-medium text-neutral-300">
                    {t('auth.passwordLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot')
                      setErrorMsg('')
                      setResetSent(false)
                    }}
                    className="text-xs font-medium text-[#FFD600] hover:underline"
                  >
                    {t('auth.forgotPassword')}
                  </button>
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 ps-10 pe-10 text-sm text-white placeholder-neutral-500 outline-none transition-colors focus:border-[#FFD600]"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute end-3 top-1/2 -translate-y-1/2 text-neutral-500 hover:text-neutral-300"
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2.5 select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-700 bg-neutral-900 accent-amber-500 focus:ring-amber-500/40"
                />
                <span className="text-xs font-medium text-neutral-300">{t('auth.rememberMe')}</span>
              </label>

              <button
                type="submit"
                disabled={submitting || !isSupabaseConfigured}
                className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('auth.signInButton')}
              </button>
            </form>
          ) : (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('auth.emailLabel')}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                  <input
                    type="email"
                    dir="ltr"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    autoComplete="email"
                    className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none transition-colors focus:border-[#FFD600]"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !isSupabaseConfigured}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('auth.sendResetLink')}
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login')
                  setErrorMsg('')
                  setResetSent(false)
                }}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-4 py-2.5 text-xs font-semibold text-neutral-300 transition-colors hover:text-white"
              >
                {t('auth.backToSignIn')}
              </button>
            </form>
          )}

          <p className="mt-5 text-center text-[11px] text-neutral-400 leading-relaxed">
            {t('auth.privateSystemNote')}
          </p>
        </div>
      </div>
    </div>
  )
}
