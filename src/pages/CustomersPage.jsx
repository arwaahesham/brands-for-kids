import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Edit2, Eye, Loader2, Phone, Plus, Search, Users } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, formatDate } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { fetchCustomersWithStats, upsertCustomer } from '../services/customersService'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'

const PAGE_SIZE = 15

export function CustomersPage() {
  const { settings, hasPermission } = useAuth()
  const toast = useToast()
  const currency = settings?.currency || 'EGP'

  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const [modalOpen, setModalOpen] = useState(false)
  const [editingCustomer, setEditingCustomer] = useState(null)
  const [form, setForm] = useState({
    name: '',
    phone: '',
    whatsapp: '',
    address: '',
    city: '',
    notes: '',
  })
  const [saving, setSaving] = useState(false)

  const loadCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchCustomersWithStats()
      setCustomers(data)
    } catch (err) {
      toast.error('Failed to load customers', getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    loadCustomers()
  }, [loadCustomers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return customers
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q)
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
      toast.error('Missing fields', 'Customer name and phone number are required.')
      return
    }
    setSaving(true)
    try {
      await upsertCustomer(form, editingCustomer?.id || null)
      toast.success(
        editingCustomer ? 'Customer updated' : 'Customer saved',
        `${form.name} has been saved.`
      )
      setModalOpen(false)
      await loadCustomers()
    } catch (err) {
      toast.error('Could not save customer', getErrorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  const canManage = hasPermission('manage_customers') || hasPermission('manage_orders')

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Customers</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Track returning Facebook shoppers, total spending, and delivery history.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => openModal(null)}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
          >
            <Plus className="h-4 w-4" />
            Add Customer
          </button>
        )}
      </div>

      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by customer name, phone, or city..."
            className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2 pl-10 pr-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
          />
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading customers..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No customers found"
          description="Customers are automatically created when you place an order, or you can add one manually."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Phone / WhatsApp</th>
                  <th className="px-4 py-3.5">City</th>
                  <th className="px-4 py-3.5 text-right">Orders</th>
                  <th className="px-4 py-3.5 text-right">Total Spending</th>
                  <th className="px-4 py-3.5">Last Order</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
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
                    <td className="px-4 py-3.5 text-right font-semibold text-white tabular-nums">
                      {cust.total_orders}
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-[#FFD600] tabular-nums">
                      {formatCurrency(cust.total_spending, currency)}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-neutral-400">
                      {formatDate(cust.last_order_date)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openModal(cust)}
                            className="rounded-lg border border-neutral-800 bg-[#111111] p-1.5 text-neutral-300 hover:border-[#FFD600] hover:text-[#FFD600]"
                            title="Edit customer"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <Link
                          to={`/customers/${cust.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-neutral-200 hover:border-[#FFD600] hover:text-[#FFD600]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          History
                        </Link>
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
        title={editingCustomer ? 'Edit Customer' : 'Add Customer'}
        subtitle="Customers with an existing phone number are automatically merged."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Full Name <span className="text-red-400">*</span>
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
                Phone Number <span className="text-red-400">*</span>
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                WhatsApp Number
              </label>
              <input
                type="tel"
                value={form.whatsapp}
                onChange={(e) => setForm((p) => ({ ...p, whatsapp: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Customer Notes
              </label>
              <textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="VIP customer, preferred delivery hours, kids' ages..."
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
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-5 py-2 text-sm font-bold text-[#111111] hover:bg-[#e6c000]"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Customer
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

