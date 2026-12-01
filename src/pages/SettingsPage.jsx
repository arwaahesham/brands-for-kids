import { useCallback, useEffect, useState } from 'react'
import { Loader2, Save, Shield, Store, User, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { DEFAULT_MODERATOR_PERMISSIONS } from '../lib/constants'
import { getErrorMessage, supabase } from '../lib/supabase'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'

const PERMISSION_LABELS = [
  { key: 'manage_products', label: 'Manage Products' },
  { key: 'manage_inventory', label: 'Adjust Inventory' },
  { key: 'manage_orders', label: 'Manage Orders' },
  { key: 'manage_customers', label: 'Manage Customers' },
  { key: 'view_reports', label: 'View Reports' },
  { key: 'delete_records', label: 'Delete Products / Customers' },
]

export function SettingsPage() {
  const { profile, settings, isAdmin, refreshProfileAndSettings } = useAuth()
  const toast = useToast()

  const [fullName, setFullName] = useState(profile?.full_name || '')
  const [savingProfile, setSavingProfile] = useState(false)

  const [storeForm, setStoreForm] = useState({
    brand_name: settings?.brand_name || 'Brands for Kids',
    currency: settings?.currency || 'EGP',
    default_low_stock_threshold: settings?.default_low_stock_threshold ?? 3,
    default_shipping_fee: settings?.default_shipping_fee ?? 60,
    store_phone: settings?.store_phone || '',
    store_address: settings?.store_address || '',
  })
  const [savingStore, setSavingStore] = useState(false)

  const [team, setTeam] = useState([])
  const [loadingTeam, setLoadingTeam] = useState(false)
  const [updatingUserId, setUpdatingUserId] = useState(null)

  useEffect(() => {
    if (profile?.full_name) setFullName(profile.full_name)
  }, [profile])

  useEffect(() => {
    if (settings) {
      setStoreForm({
        brand_name: settings.brand_name || 'Brands for Kids',
        currency: settings.currency || 'EGP',
        default_low_stock_threshold: settings.default_low_stock_threshold ?? 3,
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
      toast.error('Failed to load staff accounts', getErrorMessage(err))
    } finally {
      setLoadingTeam(false)
    }
  }, [isAdmin, toast])

  useEffect(() => {
    loadTeam()
  }, [loadTeam])

  const handleSaveProfile = async (e) => {
    e.preventDefault()
    if (!fullName.trim()) {
      toast.error('Invalid name', 'Full name cannot be empty.')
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
      toast.success('Profile updated', 'Your display name has been saved.')
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err))
    } finally {
      setSavingProfile(false)
    }
  }

  const handleSaveStore = async (e) => {
    e.preventDefault()
    setSavingStore(true)
    try {
      const { error } = await supabase
        .from('store_settings')
        .update({
          brand_name: storeForm.brand_name.trim() || 'Brands for Kids',
          currency: storeForm.currency.trim() || 'EGP',
          default_low_stock_threshold: Number(storeForm.default_low_stock_threshold || 0),
          default_shipping_fee: Number(storeForm.default_shipping_fee || 0),
          store_phone: storeForm.store_phone.trim(),
          store_address: storeForm.store_address.trim(),
        })
        .eq('id', 1)
      if (error) throw error
      await refreshProfileAndSettings()
      toast.success('Store settings saved', 'Configuration updated across all devices.')
    } catch (err) {
      toast.error('Could not save store settings', getErrorMessage(err))
    } finally {
      setSavingStore(false)
    }
  }

  const updateStaffMember = async (memberId, patch) => {
    setUpdatingUserId(memberId)
    try {
      const { error } = await supabase.from('profiles').update(patch).eq('id', memberId)
      if (error) throw error
      setTeam((prev) => prev.map((m) => (m.id === memberId ? { ...m, ...patch } : m)))
      toast.success('Staff updated', 'Permissions and role saved.')
      if (memberId === profile?.id) {
        await refreshProfileAndSettings()
      }
    } catch (err) {
      toast.error('Update failed', getErrorMessage(err))
    } finally {
      setUpdatingUserId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-white">Settings</h1>
        <p className="mt-1 text-sm text-neutral-400">
          Manage your profile, store defaults, and moderator role permissions.
        </p>
      </div>

      {/* Personal Profile */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6">
        <div className="mb-4 flex items-center gap-2">
          <User className="h-4 w-4 text-[#FFD600]" />
          <h2 className="text-base font-semibold text-white">My Staff Profile</h2>
        </div>

        <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-300">Full Name</label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-300">Email</label>
            <input
              type="email"
              value={profile?.email || ''}
              disabled
              className="w-full rounded-xl border border-neutral-800 bg-[#111111]/60 px-3.5 py-2.5 text-sm text-neutral-400"
            />
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5">
              <span className="text-xs text-neutral-400">Role: </span>
              <span className="text-xs font-bold uppercase text-[#FFD600]">{profile?.role}</span>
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
              Save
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
              <h2 className="text-base font-semibold text-white">Store Configuration</h2>
            </div>

            <form onSubmit={handleSaveStore} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Brand Name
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
                  Currency Code
                </label>
                <input
                  type="text"
                  value={storeForm.currency}
                  onChange={(e) => setStoreForm((p) => ({ ...p, currency: e.target.value }))}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Default Low Stock Threshold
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
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Default Shipping Fee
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
                  Store Contact Phone
                </label>
                <input
                  type="text"
                  value={storeForm.store_phone}
                  onChange={(e) => setStoreForm((p) => ({ ...p, store_phone: e.target.value }))}
                  placeholder="Shown on printed slips"
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  Store Address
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
                  Save Store Settings
                </button>
              </div>
            </form>
          </div>

          {/* Team & Moderator Permissions */}
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#FFD600]" />
                <h2 className="text-base font-semibold text-white">
                  Team &amp; Moderator Permissions
                </h2>
              </div>
              <p className="text-xs text-neutral-400">
                New moderators can sign up on the Login page and be configured here.
              </p>
            </div>

            {loadingTeam ? (
              <LoadingSpinner label="Loading team members..." />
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
                                You
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-neutral-400">{member.email}</p>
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
                            <option value="admin">Admin (Full Access)</option>
                            <option value="moderator">Moderator</option>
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
                            {member.is_active ? 'Active' : 'Deactivated'}
                          </button>
                        </div>
                      </div>

                      {!isMemberAdmin ? (
                        <div className="mt-4 grid gap-2 border-t border-neutral-800 pt-3 sm:grid-cols-3 lg:grid-cols-6">
                          {PERMISSION_LABELS.map((perm) => (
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
                              <span>{perm.label}</span>
                            </label>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-3 flex items-center gap-1.5 text-xs text-[#FFD600]">
                          <Shield className="h-3.5 w-3.5" />
                          Administrators automatically have full access to all features.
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
          Store settings and moderator permissions can only be modified by an Administrator.
        </div>
      )}
    </div>
  )
}

