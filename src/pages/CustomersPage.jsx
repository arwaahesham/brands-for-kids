import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Edit2, Eye, Loader2, Phone, Plus, Search, Trash2, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { formatCurrency, formatDate, matchesSearch } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { deleteCustomer, fetchCustomersWithStats, upsertCustomer } from '../services/customersService'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'

const PAGE_SIZE = 15

export function CustomersPage() {
  const { profile, settings, hasPermission, isAdmin } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'

  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [form, setForm] = useState({
    name: '',
    account_name: '',
    phone: '',
    whatsapp: '',
    address: '',
    city: '',
    notes: '',
  })
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchCustomersWithStats()
      setCustomers(data)
    } catch (err) {
      toast.error(t('customers.loadError'), getErrorMessage(err, t))
    } finally {
      setLoading(false)
    }
  }, [toast, t])

  useEffect(() => {
    loadCustomers()
  }, [loadCustomers])

  const filtered = useMemo(() => {
    if (!search.trim()) return customers
    return customers.filter((c) =>
      matchesSearch(search, c.name, c.account_name, c.phone, c.whatsapp, c.city, c.address)
    )
  }, [customers, search])

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filtered.slice(start, start + PAGE_SIZE)
  }, [filtered, page])

  useEffect(() => {
    setPage(1)
  }, [search])

  const openModal = (customer = null) => {
    setEditingCustomer(customer)
    setForm({
      name: customer?.name || '',
      account_name: customer?.account_name || '',
      phone: customer?.phone || '',
      whatsapp: customer?.whatsapp || '',
      address: customer?.address || '',
      city: customer?.city || '',
      notes: customer?.notes || '',
    })
    setModalOpen(true)
  }

  const handleSave = async (e) => {
    e.preventDefault()
    if (!form.name.trim() || !form.phone.trim()) {
      toast.error(t('customers.missingFieldsTitle'), t('customers.missingFieldsDesc'))
      return
    }
    setSaving(true)
    try {
      await upsertCustomer(form, editingCustomer?.id || null)
      toast.success(
        editingCustomer ? t('customers.updatedTitle') : t('customers.savedTitle'),
        t('customers.savedDesc', { name: form.name })
      )
      setModalOpen(false)
      await loadCustomers()
    } catch (err) {
      toast.error(t('customers.saveErrorTitle'), getErrorMessage(err, t))
    } finally {
      setSaving(false)
    }
  }

  const canManage = hasPermission('manage_customers') || hasPermission('manage_orders')
  const canDelete = isAdmin || hasPermission('delete_records')

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteCustomer(deleteTarget.id)
      toast.success(
        t('customers.deletedTitle'),
        t('customers.deletedDesc', { name: deleteTarget.name })
      )
      setCustomers((prev) => prev.filter((c) => c.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      toast.error(t('customers.deleteErrorTitle'), getErrorMessage(err, t))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('customers.title')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('customers.subtitle')}</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
          >
            <Plus className="h-4 w-4" />
            {t('customers.addCustomer')}
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('customers.searchPlaceholder')}
            className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label={t('customers.loading')} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('customers.emptyTitle')}
          description={t('customers.emptyDesc')}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-4 py-3.5">{t('customers.colCustomer')}</th>
                  <th className="px-4 py-3.5">{t('customers.colPhone')}</th>
                  <th className="px-4 py-3.5">{t('customers.colCity')}</th>
                  <th className="px-4 py-3.5 text-end">{t('customers.colOrders')}</th>
                  <th className="px-4 py-3.5 text-end">{t('customers.colSpending')}</th>
                  <th className="px-4 py-3.5">{t('customers.colLastOrder')}</th>
                  <th className="px-4 py-3.5 text-end">{t('customers.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {paged.map((cust) => (
                  <tr key={cust.id} className="transition-colors hover:bg-neutral-800/35">
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/customers/${cust.id}`}
                        className="font-semibold text-white hover:text-[#FFD600]"
                      >
                        {cust.name}
                      </Link>
                      {cust.account_name && (
                        <p className="mt-0.5 text-xs text-[#FFD600]/90">
                          {t('orders.accountPrefix')} {cust.account_name}
                        </p>
                      )}
                      {cust.notes && (
                        <p className="mt-0.5 text-xs text-neutral-500 line-clamp-1">
                          {cust.notes}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono-code flex items-center gap-1.5 text-xs text-neutral-200">
                        <Phone className="h-3 w-3 text-neutral-500" />
                        {cust.phone}
                      </p>
                      {cust.whatsapp && (
                        <p className="font-mono-code text-[11px] text-emerald-400">
                          WA: {cust.whatsapp}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-neutral-300">{cust.city || '—'}</td>
                    <td className="px-4 py-3.5 text-end font-semibold text-white tabular-nums">
                      {cust.total_orders}
                    </td>
                    <td className="px-4 py-3.5 text-end font-semibold text-[#FFD600] tabular-nums">
                      {formatCurrency(cust.total_spending, currency, language)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-neutral-400">
                      {formatDate(cust.last_order_date, language)}
                    </td>
                    <td className="px-4 py-3.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openModal(cust)}
                            className="rounded-lg border border-neutral-800 bg-[#111111] p-1.5 text-neutral-300 hover:border-[#FFD600] hover:text-[#FFD600]"
                            title={t('customers.editCustomer')}
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <Link
                          to={`/customers/${cust.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-neutral-200 hover:border-[#FFD600] hover:text-[#FFD600]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {t('common.history')}
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            if (!canDelete) {
                              toast.warning(
                                t('common.deletePermissionTitle'),
                                t('common.deletePermissionDesc', {
                                  role: t(`common.${profile?.role || 'moderator'}`),
                                })
                              )
                              return
                            }
                            setDeleteTarget(cust)
                          }}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                            canDelete
                              ? 'border-red-500/45 bg-red-500/15 text-red-400 hover:border-red-400 hover:bg-red-500/25 hover:text-red-300'
                              : 'border-red-500/20 bg-red-500/5 text-red-400/45 hover:text-red-400'
                          }`}
                          title={t('customers.deleteTitle')}
                          aria-label={t('customers.deleteTitle')}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={filtered.length}
            onPageChange={setPage}
          />
        </div>
      )}

      {/* Add/Edit Customer Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingCustomer ? t('customers.editCustomer') : t('customers.addCustomer')}
        subtitle={t('customers.modalSubtitle')}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('customers.fullName')} <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('customers.accountName')}
              </label>
              <input
                type="text"
                value={form.account_name}
                onChange={(e) => setForm((p) => ({ ...p, account_name: e.target.value }))}
                placeholder={t('customers.accountNamePlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('customers.phone')} <span className="text-red-400">*</span>
              </label>
              <input
                type="tel"
                dir="ltr"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('customers.whatsapp')}
              </label>
              <input
                type="tel"
                dir="ltr"
                value={form.whatsapp}
                onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('customers.city')}
              </label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('customers.address')}
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('customers.notes')}
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder={t('customers.notesPlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-neutral-700 bg-neutral-800 px-4 py-2 text-sm font-medium text-neutral-200"
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-5 py-2 text-sm font-bold text-[#111111] hover:bg-[#e6c000]"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {t('customers.saveCustomer')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t('customers.deleteTitle')}
        message={t('customers.deleteMessage', {
          name: deleteTarget?.name || '',
          phone: deleteTarget?.phone || '',
        })}
        confirmLabel={t('customers.deleteConfirm')}
      />
    </div>
  )
}
