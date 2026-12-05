import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Sparkles } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useToast } from '../context/ToastContext'
import { getErrorMessage } from '../lib/supabase'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'

export function ResetPasswordPage() {
  const { user, loading, updatePassword, refreshProfileAndSettings } = useAuth()
  const { t } = useLanguage()
  const toast = useToast()
  const navigate = useNavigate()

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [linkError, setLinkError] = useState('')

  useEffect(() => {
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const queryParams = new URLSearchParams(window.location.search)
    const err = hashParams.get('error') || queryParams.get('error')
    const errCode = hashParams.get('error_code') || queryParams.get('error_code')
    if (err || errCode) {
      setLinkError(t('auth.inviteExpiredError'))
    }
  }, [t])

  if (loading) {
    return <LoadingSpinner fullScreen label={t('auth.verifyingLink')} />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (password.length < 6) {
      setErrorMsg(t('auth.shortPassword'))
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg(t('auth.passwordMismatch'))
      return
    }

    setSubmitting(true)
    try {
      await updatePassword(password)
      await refreshProfileAndSettings()
      toast.success(t('auth.passwordUpdatedTitle'), t('auth.passwordUpdatedMsg'))
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const msg = getErrorMessage(err, undefined, t)
      setErrorMsg(msg)
      toast.error(t('auth.authFailed'), msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#111111] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFD600] text-[#111111]">
            <Sparkles className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('common.brandName')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('auth.resetPageDesc')}</p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6 sm:p-8 shadow-2xl shadow-black/50">
          <h2 className="mb-5 text-lg font-semibold text-white">{t('auth.resetPageTitle')}</h2>

          {linkError || !user ? (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{linkError || t('auth.inviteExpiredError')}</span>
              </div>
              <Link
                to="/login"
                className="flex w-full items-center justify-center rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111]"
              >
                {t('auth.backToSignIn')}
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('auth.newPasswordLabel')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 ps-10 pe-10 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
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

              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('auth.confirmPasswordLabel')}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    dir="ltr"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="new-password"
                    className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] hover:bg-[#e6c000] disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {t('auth.savePasswordBtn')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  )
}
