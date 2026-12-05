import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AlertCircle, Eye, EyeOff, Loader2, Lock, User } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { getErrorMessage } from '../lib/supabase'
import { BrandLogo } from '../components/ui/BrandLogo'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'

export function SetPasswordPage() {
  const {
    user,
    profile,
    loading,
    authFlowMode,
    needsPasswordSetup,
    authUrlError,
    clearAuthUrlError,
    completePasswordSetup,
  } = useAuth()
  const toast = useToast()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const [fullName, setFullName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')

  useEffect(() => {
    if (profile?.full_name) {
      setFullName(profile.full_name)
    } else if (user?.user_metadata?.full_name) {
      setFullName(user.user_metadata.full_name)
    }
  }, [profile?.full_name, user?.user_metadata?.full_name])

  useEffect(() => {
    if (authUrlError) {
      setErrorMsg(
        getErrorMessage(authUrlError.errorDescription || authUrlError.errorCode, t) ||
        t('auth.invalidLinkDesc')
      )
      clearAuthUrlError()
    }
  }, [authUrlError, clearAuthUrlError, t])

  if (loading) {
    return <LoadingSpinner fullScreen label={t('auth.verifyingSession')} />
  }

  if (user && !needsPasswordSetup && !authUrlError) {
    return <Navigate to="/dashboard" replace />
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setErrorMsg('')

    if (password.length < 6) {
      setErrorMsg(t('auth.passwordMinLength'))
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg(t('auth.passwordsMismatch'))
      return
    }

    setSubmitting(true)
    try {
      await completePasswordSetup(password, fullName)
      toast.success(t('auth.passwordUpdatedTitle'), t('auth.passwordUpdatedDesc'))
      navigate('/dashboard', { replace: true })
    } catch (err) {
      const msg = getErrorMessage(err, t)
      setErrorMsg(msg)
      toast.error(t('auth.updateFailedTitle') || t('auth.authFailedTitle'), msg)
    } finally {
      setSubmitting(false)
    }
  }

  const isInvite = authFlowMode === 'invite' || user?.user_metadata?.needs_password_setup === true

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#111111] px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <BrandLogo size="lg" className="mx-auto mb-4" />
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('brand.name')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('auth.setPasswordTitle')}</p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6 sm:p-8 shadow-2xl shadow-black/50">
          {!user ? (
            <div className="space-y-4 text-center">
              <div className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-start text-xs text-red-300">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{errorMsg || t('auth.noActiveRecoverySession')}</span>
              </div>
              <Link
                to="/login"
                className="inline-flex w-full items-center justify-center rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
              >
                {t('auth.backToSignIn')}
              </Link>
            </div>
          ) : (
            <>
              <p className="mb-5 text-xs text-neutral-300 leading-relaxed">
                {isInvite ? t('auth.setPasswordInviteDesc') : t('auth.setPasswordRecoveryDesc')}
              </p>

              {errorMsg && (
                <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {isInvite && (
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                      {t('auth.fullNameLabel')}
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={t('auth.fullNamePlaceholder')}
                        className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                      />
                    </div>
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
                  className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {t('auth.savePasswordButton')}
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
