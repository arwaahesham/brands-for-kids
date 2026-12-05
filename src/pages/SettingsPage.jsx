import { useCallback, useEffect, useState } from 'react'
import { Globe, Loader2, Mail, Save, Send, Shield, Store, Trash2, User, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_MODERATOR_PERMISSIONS,
  getLowStockThreshold,
} from '../lib/constants'
import { getErrorMessage, supabase } from '../lib/supabase'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { OrderTemplateSettings } from '../components/settings/OrderTemplateSettings'

const PERMISSION_KEYS = [
  { key: 'manage_products', tKey: 'settings.permManageProducts' },
  { key: 'manage_inventory', tKey: 'settings.permManageInventory' },
  { key: 'manage_orders', tKey: 'settings.permManageOrders' },
  { key: 'manage_customers', tKey: 'settings.permManageCustomers' },
  { key: 'view_reports', tKey: 'settings.permViewReports' },
  { key: 'delete_records', tKey: 'settings.permDeleteRecords' },
]

function isValidGmail(email) {
  return /^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(String(email || '').trim())
}

export function SettingsPage() {
  const { profile, settings, isAdmin, refreshProfileAndSettings } = useAuth()
  const toast = useToast()
  const { language, setLanguage, t } = useLanguage()

  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  const [storeForm, setStoreForm] = useState({
    brand_name: settings?.brand_name || 'Brands for Kids',
    currency: settings?.currency || 'EGP',
    default_low_stock_threshold: getLowStockThreshold(settings),
    default_shipping_fee: settings?.default_shipping_fee ?? 60,
    store_phone: settings?.store_phone || '',
    store_address: settings?.store_address || '',
  })
  const [savingStore, setSavingStore] = useState(false)

  const [team, setTeam] = useState([])
  const [loadingTeam, setLoadingTeam] = useState(false)
  const [updatingUserId, setUpdatingUserId] = useState(null)

  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState('moderator')
  const [inviting, setInviting] = useState(false)

  const [deleteUserTarget, setDeleteUserTarget] = useState(null)
  const [deletingUser, setDeletingUser] = useState(false)

  useEffect(() => {
    if (profile?.full_name) setFullName(profile.full_name)
  }, [profile])

  useEffect(() => {
    if (settings) {
      setStoreForm({
        brand_name: settings.brand_name || 'Brands for Kids',
        currency: settings.currency || 'EGP',
        default_low_stock_threshold: getLowStockThreshold(settings),
        default_shipping_fee: settings.default_shipping_fee ?? 60,
        store_phone: settings.store_phone || '',
        store_address: settings.store_address || '',
      })
    }
  }, [settings])

  const loadTeam = useCallback(async () => {
    if (!isAdmin) return
    setLoadingTeam(true)
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: true })
      if (error) throw error
      setTeam(data || [])
    } catch (err) {
      toast.error(t('settings.loadTeamError'), getErrorMessage(err, t))
    } finally {
      setLoadingTeam(false)
    }
  }, [isAdmin, toast, t])

  useEffect(() => {
    loadTeam()
  }, [loadTeam])

  const handleLanguageChange = (nextLang) => {
    if (nextLang === language) return
    setLanguage(nextLang)
    const msg =
      nextLang === 'ar'
        ? 'تم تغيير لغة الواجهة إلى العربية.'
        : 'Interface language switched to English.'
    const title = nextLang === 'ar' ? 'تم تحديث اللغة' : 'Language updated'
    toast.success(title, msg)
  }

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!fullName.trim()) {
      toast.error(t('settings.invalidNameTitle'), t('settings.invalidNameDesc'))
      return
    }
    setSavingProfile(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ full_name: fullName.trim() })
        .eq('id', profile.id)
      if (error) throw error
      await refreshProfileAndSettings()
      toast.success(t('settings.profileUpdatedTitle'), t('settings.profileUpdatedDesc'))
    } catch (err) {
      toast.error(t('settings.updateFailedTitle'), getErrorMessage(err, t))
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSaveStore = async (e) => {
    e.preventDefault()
    setSavingStore(true)
    try {
      const thresholdVal = Number(storeForm.default_low_stock_threshold)
      const safeThreshold =
        Number.isFinite(thresholdVal) && thresholdVal >= 0
          ? Math.trunc(thresholdVal)
          : DEFAULT_LOW_STOCK_THRESHOLD

      const { error } = await supabase
        .from('store_settings')
        .update({
          brand_name: storeForm.brand_name.trim() || 'Brands for Kids',
          currency: storeForm.currency.trim() || 'EGP',
          default_low_stock_threshold: safeThreshold,
          default_shipping_fee: Number(storeForm.default_shipping_fee || 0),
          store_phone: storeForm.store_phone.trim(),
          store_address: storeForm.store_address.trim(),
        })
        .eq('id', 1)
      if (error) throw error
      await refreshProfileAndSettings()
      toast.success(t('settings.storeSavedTitle'), t('settings.storeSavedDesc'))
    } catch (err) {
      toast.error(t('settings.storeSaveErrorTitle'), getErrorMessage(err, t))
    } finally {
      setSavingStore(false)
    }
  }

  const handleInviteMember = async (e) => {
    e.preventDefault()
    if (!isAdmin) return

    const cleanEmail = inviteEmail.trim().toLowerCase()
    if (!isValidGmail(cleanEmail)) {
      toast.error(t('settings.inviteInvalidEmailTitle'), t('settings.inviteInvalidEmailDesc'))
      return
    }

    if (team.some((m) => (m.email || '').toLowerCase() === cleanEmail)) {
      toast.error(t('settings.inviteFailedTitle'), t('settings.inviteDuplicateDesc'))
      return
    }

    setInviting(true)
    try {
      const { data, error } = await supabase.functions.invoke('invite-team-member', {
        body: {
          email: cleanEmail,
          full_name: inviteName.trim(),
          role: inviteRole,
          redirect_to: `${window.location.origin}/set-password?type=invite`,
        },
      })

      if (error) {
        let parsedMsg = ''
        const status = error.context?.status
        try {
          const errCtx = await error.context?.json?.()
          if (errCtx?.code === 'DUPLICATE_EMAIL') {
            parsedMsg = t('settings.inviteDuplicateDesc')
          } else if (errCtx?.code === 'INVALID_EMAIL') {
            parsedMsg = t('settings.inviteInvalidEmailDesc')
          } else if (errCtx?.error) {
            parsedMsg = errCtx.error
          }
        } catch {
          // ignore json parse error
        }
        if (!parsedMsg && (status === 404 || error.name === 'FunctionsFetchError')) {
          parsedMsg = t('settings.deleteFunctionMissing')
        }
        throw new Error(parsedMsg || getErrorMessage(error, t))
      }

      if (data?.error) {
        if (data.code === 'DUPLICATE_EMAIL') {
          throw new Error(t('settings.inviteDuplicateDesc'))
        }
        if (data.code === 'INVALID_EMAIL') {
          throw new Error(t('settings.inviteInvalidEmailDesc'))
        }
        throw new Error(data.error)
      }

      toast.success(
        t('settings.inviteSuccessTitle'),
        t('settings.inviteSuccessDesc', { email: cleanEmail })
      )
      setInviteEmail('')
      setInviteName('')
      setInviteRole('moderator')
      await loadTeam()
    } catch (err) {
      toast.error(t('settings.inviteFailedTitle'), getErrorMessage(err, t))
    } finally {
      setInviting(false)
    }
  }

  const updateStaffMember = async (memberId, patch) => {
    if (!isAdmin) return
    setUpdatingUserId(memberId)
    try {
      const { error } = await supabase.from('profiles').update(patch).eq('id', memberId)
      if (error) throw error
      setTeam((prev) => prev.map((m) => (m.id === memberId ? { ...m, ...patch } : m)))
      toast.success(t('settings.staffUpdatedTitle'), t('settings.staffUpdatedDesc'))
      if (memberId === profile?.id) {
        await refreshProfileAndSettings()
      }
    } catch (err) {
      toast.error(t('settings.updateFailedTitle'), getErrorMessage(err, t))
    } finally {
      setUpdatingUserId(null)
    }
  }

  const handleDeleteUser = async () => {
    if (!isAdmin || !deleteUserTarget) return
    if (deleteUserTarget.id === profile?.id) {
      toast.error(t('settings.userDeleteFailedTitle'), t('settings.cannotDeleteSelf'))
      setDeleteUserTarget(null)
      return
    }

    setDeletingUser(true)
    try {
      const { data, error } = await supabase.functions.invoke('delete-team-member', {
        body: { user_id: deleteUserTarget.id },
      })

      if (error) {
        let parsedMsg = ''
        try {
          const errCtx = await error.context?.json?.()
          if (errCtx?.error) parsedMsg = errCtx.error
        } catch {
          // ignore
        }
        throw new Error(parsedMsg || getErrorMessage(error, t))
      }

      if (data?.error) {
        throw new Error(data.error)
      }

      if (data?.deactivated_only) {
        // The account could not be removed completely: it is locked out instead.
        setTeam((prev) =>
          prev.map((m) => (m.id === deleteUserTarget.id ? { ...m, is_active: false } : m))
        )
        toast.warning(
          t('settings.userDeactivatedOnlyTitle'),
          `${t('settings.userDeactivatedOnlyDesc')}${data.warning ? ` (${data.warning})` : ''}`
        )
        setDeleteUserTarget(null)
        return
      }

      toast.success(
        t('settings.userDeletedTitle'),
        t('settings.userDeletedDesc', { name: deleteUserTarget.full_name || deleteUserTarget.email })
      )
      setTeam((prev) => prev.filter((m) => m.id !== deleteUserTarget.id))
      setDeleteUserTarget(null)
    } catch (err) {
      toast.error(t('settings.userDeleteFailedTitle'), getErrorMessage(err, t))
    } finally {
      setDeletingUser(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">{t('settings.title')}</h1>
        <p className="mt-1 text-sm text-neutral-400">{t('settings.subtitle')}</p>
      </div>

      {/* Language & Direction (ONLY inside Settings) */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FFD600]/10 text-[#FFD600]">
              <Globe className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">{t('settings.languageTitle')}</h2>
              <p className="mt-0.5 text-xs text-neutral-400">{t('settings.languageSubtitle')}</p>
            </div>
          </div>

          <div className="flex rounded-xl border border-neutral-800 bg-[#111111] p-1">
            <button
              type="button"
              onClick={() => handleLanguageChange('en')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                language === 'en'
                  ? 'bg-[#FFD600] text-[#111111]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {t('settings.englishOption')}
            </button>
            <button
              type="button"
              onClick={() => handleLanguageChange('ar')}
              className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                language === 'ar'
                  ? 'bg-[#FFD600] text-[#111111]'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              {t('settings.arabicOption')}
            </button>
          </div>
        </div>
      </div>

      {/* Personal Profile */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-[#FFD600]" />
          <h2 className="text-base font-semibold text-white">{t('settings.profileTitle')}</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-300">
              {t('settings.fullName')}
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-300">
              {t('settings.email')}
            </label>
            <input
              type="email"
              dir="ltr"
              value={profile?.email || ''}
              disabled
              className="w-full rounded-xl border border-neutral-800 bg-[#111111]/60 px-3.5 py-2.5 text-sm text-neutral-400"
            />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5">
              <span className="text-xs text-neutral-400">{t('settings.role')} </span>
              <span className="text-xs font-bold uppercase text-[#FFD600]">
                {profile?.role ? t(`common.${profile.role}`) : ''}
              </span>
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] hover:bg-[#e6c000] disabled:opacity-50"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {t('common.save')}
            </button>
          </div>
        </form>
      </div>

      {/* Admin Only Sections */}
      {isAdmin ? (
        <>
          {/* Store Configuration */}
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6">
            <div className="mb-4 flex items-center gap-2">
              <Store className="h-4 w-4 text-[#FFD600]" />
              <h2 className="text-base font-semibold text-white">{t('settings.storeTitle')}</h2>
            </div>

            <form onSubmit={handleSaveStore} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('settings.brandName')}
                </label>
                <input
                  type="text"
                  value={storeForm.brand_name}
                  onChange={(e) => setStoreForm((p) => ({ ...p, brand_name: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('settings.currencyCode')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={storeForm.currency}
                  onChange={(e) => setStoreForm((p) => ({ ...p, currency: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('settings.lowStockThreshold')}
                </label>
                <input
                  type="number"
                  min="0"
                  value={storeForm.default_low_stock_threshold}
                  onChange={(e) =>
                    setStoreForm((p) => ({ ...p, default_low_stock_threshold: e.target.value }))
                  }
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                />
                <p className="mt-1 text-[11px] text-neutral-500">
                  {t('settings.lowStockThresholdHint')}
                </p>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('settings.shippingFee')}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={storeForm.default_shipping_fee}
                  onChange={(e) =>
                    setStoreForm((p) => ({ ...p, default_shipping_fee: e.target.value }))
                  }
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('settings.storePhone')}
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={storeForm.store_phone}
                  onChange={(e) => setStoreForm((p) => ({ ...p, store_phone: e.target.value }))}
                  placeholder={t('settings.storePhonePlaceholder')}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('settings.storeAddress')}
                </label>
                <input
                  type="text"
                  value={storeForm.store_address}
                  onChange={(e) => setStoreForm((p) => ({ ...p, store_address: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={savingStore}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-5 py-2.5 text-sm font-bold text-[#111111] hover:bg-[#e6c000] disabled:opacity-50"
                >
                  {savingStore ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4" />
                  )}
                  {t('settings.saveStoreSettings')}
                </button>
              </div>
            </form>
          </div>

          {/* Order form fields + invoice / waybill templates */}
          <OrderTemplateSettings />

          {/* Team Management & Invitations */}
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#FFD600]" />
                <div>
                  <h2 className="text-base font-semibold text-white">{t('settings.teamTitle')}</h2>
                  <p className="text-xs text-neutral-400">{t('settings.teamSubtitle')}</p>
                </div>
              </div>
            </div>

            {/* Invite Team Member Form */}
            <form
              onSubmit={handleInviteMember}
              className="rounded-xl border border-neutral-800 bg-[#111111] p-4"
            >
              <h3 className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#FFD600]">
                <Mail className="h-3.5 w-3.5" />
                {t('settings.inviteTitle')}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-neutral-300">
                    {t('settings.inviteGmailLabel')} <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder={t('settings.inviteGmailPlaceholder')}
                    className="w-full rounded-xl border border-neutral-800 bg-[#1C1C1C] px-3.5 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-neutral-300">
                    {t('settings.inviteNameLabel')}
                  </label>
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder={t('settings.inviteNamePlaceholder')}
                    className="w-full rounded-xl border border-neutral-800 bg-[#1C1C1C] px-3.5 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-neutral-300">
                    {t('settings.inviteRoleLabel')}
                  </label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                    className="w-full rounded-xl border border-neutral-800 bg-[#1C1C1C] px-3.5 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
                  >
                    <option value="moderator">{t('settings.roleModerator')}</option>
                    <option value="admin">{t('settings.roleAdminFull')}</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={inviting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:opacity-50"
                  >
                    {inviting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    {inviting ? t('settings.sendingInvite') : t('settings.sendInvite')}
                  </button>
                </div>
              </div>
            </form>

            {/* Existing Team Members */}
            {loadingTeam ? (
              <LoadingSpinner label={t('settings.loadingTeam')} />
            ) : (
              <div className="space-y-4">
                {team.map((member) => {
                  const perms = {
                    ...DEFAULT_MODERATOR_PERMISSIONS,
                    ...(member.permissions || {}),
                  }
                  const isSelf = member.id === profile?.id
                  const isMemberAdmin = member.role === 'admin'

                  return (
                    <div
                      key={member.id}
                      className="rounded-xl border border-neutral-800 bg-[#111111] p-4"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-white">{member.full_name}</p>
                            {isSelf && (
                              <span className="rounded bg-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-400">
                                {t('common.you')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-400" dir="ltr">
                            {member.email}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <select
                            disabled={isSelf || updatingUserId === member.id}
                            value={member.role}
                            onChange={(e) =>
                              updateStaffMember(member.id, { role: e.target.value })
                            }
                            className="rounded-lg border border-neutral-700 bg-[#1C1C1C] px-3 py-1.5 text-xs font-semibold text-white outline-none focus:border-[#FFD600] disabled:opacity-50"
                          >
                            <option value="admin">{t('settings.roleAdminFull')}</option>
                            <option value="moderator">{t('settings.roleModerator')}</option>
                          </select>

                          <button
                            type="button"
                            disabled={isSelf || updatingUserId === member.id}
                            onClick={() =>
                              updateStaffMember(member.id, { is_active: !member.is_active })
                            }
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                              member.is_active
                                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                                : 'border-red-500/30 bg-red-500/10 text-red-400'
                            }`}
                          >
                            {member.is_active ? t('common.active') : t('common.deactivated')}
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={updatingUserId === member.id || deletingUser}
                              onClick={() => setDeleteUserTarget(member)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-500/45 bg-red-500/15 text-red-400 transition-colors hover:border-red-400 hover:bg-red-500/25 hover:text-red-300 disabled:opacity-50"
                              title={t('settings.deleteUserTitle')}
                              aria-label={t('settings.deleteUserTitle')}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      {!isMemberAdmin ? (
                        <div className="mt-4 grid gap-2 border-t border-neutral-800 pt-3 sm:grid-cols-3 lg:grid-cols-6">
                          {PERMISSION_KEYS.map((perm) => (
                            <label
                              key={perm.key}
                              className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-800/80 bg-[#1C1C1C] px-2.5 py-2 text-xs text-neutral-300"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(perms[perm.key])}
                                disabled={updatingUserId === member.id}
                                onChange={(e) =>
                                  updateStaffMember(member.id, {
                                    permissions: { ...perms, [perm.key]: e.target.checked },
                                  })
                                }
                                className="h-3.5 w-3.5 accent-[#FFD600]"
                              />
                              <span>{t(perm.tKey)}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-3 flex items-center gap-1.5 text-xs text-[#FFD600]">
                          <Shield className="h-3.5 w-3.5" />
                          {t('settings.adminFullAccessNote')}
                        </p>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6 text-sm text-neutral-400">
          {t('settings.adminOnlyNote')}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteUserTarget)}
        onClose={() => setDeleteUserTarget(null)}
        onConfirm={handleDeleteUser}
        loading={deletingUser}
        title={t('settings.deleteUserTitle')}
        message={t('settings.deleteUserMessage', {
          name: deleteUserTarget?.full_name || '',
          email: deleteUserTarget?.email || '',
        })}
        confirmLabel={t('settings.deleteUserConfirm')}
      />
    </div>
  )
}
