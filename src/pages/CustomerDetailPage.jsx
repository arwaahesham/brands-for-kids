import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, MapPin, MessageCircle, Phone, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { formatCurrency, formatDate, formatDateTime } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { deleteCustomer, fetchCustomerById } from '../services/customersService'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { OrderStatusBadge } from '../components/ui/StatusBadge'

export function CustomerDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { settings, hasPermission, isAdmin } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'

  const [customer, setCustomer] = useState(null)
  const [loading, setLoading] = useState(true)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadCustomer = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchCustomerById(id)
      setCustomer(data)
    } catch (err) {
      toast.error(t('customers.notFoundTitle'), getErrorMessage(err, t))
      navigate('/customers')
    } finally {
      setLoading(false)
    }
  }, [id, navigate, toast, t])

  useEffect(() => {
    loadCustomer()
  }, [loadCustomer])

  const handleDeleteCustomer = async () => {
    if (!customer) return
    setDeleting(true)
    try {
      await deleteCustomer(customer.id)
      toast.success(t('customers.deletedTitle'), t('customers.deletedDesc', { name: customer.name }))
      navigate('/customers')
    } catch (err) {
      toast.error(t('customers.deleteErrorTitle'), getErrorMessage(err, t))
      setDeleting(false)
    }
  }

  if (loading) return <LoadingSpinner label={t('customers.detailLoading')} />
  if (!customer) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/customers"
            className="rounded-xl border border-neutral-800 bg-[#1C1C1C] p-2 text-neutral-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">{customer.name}</h1>
            <p className="mt-0.5 text-sm text-neutral-400">
              {t('customers.customerSince')} {formatDate(customer.created_at, language)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasPermission('manage_orders') && (
            <Link
              to={`/orders/create?customerId=${customer.id}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
            >
              <Plus className="h-4 w-4" />
              {t('customers.createOrderForCustomer')}
            </Link>
          )}
          {(isAdmin || hasPermission('delete_records')) && (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20"
            >
              <Trash2 className="h-4 w-4" />
              {t('common.delete')}
            </button>
          )}
        </div>
      </div>

      {/* Metrics + Contact Info */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">{t('customers.contactDetails')}</h3>
          {customer.account_name && (
            <p className="text-xs font-medium text-[#FFD600]">
              {t('orders.accountPrefix')} {customer.account_name}
            </p>
          )}
          <div className="flex items-center gap-2.5 text-sm text-neutral-200">
            <Phone className="h-4 w-4 text-neutral-500" />
            <span className="font-mono-code">{customer.phone}</span>
          </div>
          {customer.whatsapp && (
            <div className="flex items-center gap-2.5 text-sm text-neutral-200">
              <MessageCircle className="h-4 w-4 text-emerald-400" />
              <span className="font-mono-code">{customer.whatsapp}</span>
            </div>
          )}
          <div className="flex items-start gap-2.5 text-sm text-neutral-300">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
            <div>
              <p>{customer.address || t('customers.noAddress')}</p>
              {customer.city && <p className="text-xs text-neutral-400">{customer.city}</p>}
            </div>
          </div>
          {customer.notes && (
            <div className="rounded-xl border border-neutral-800 bg-[#111111] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                {t('common.notes')}
              </p>
              <p className="mt-1 text-xs text-neutral-200">{customer.notes}</p>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-2">
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
            <p className="text-xs text-neutral-400">{t('customers.totalOrders')}</p>
            <p className="mt-2 text-3xl font-bold text-white tabular-nums">
              {customer.total_orders}
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
            <p className="text-xs text-neutral-400">{t('customers.totalSpending')}</p>
            <p className="mt-2 text-3xl font-bold text-[#FFD600] tabular-nums">
              {formatCurrency(customer.total_spending, currency, language)}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500">{t('customers.excludesCancelled')}</p>
          </div>
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
            <p className="text-xs text-neutral-400">{t('customers.lastOrderDate')}</p>
            <p className="mt-2 text-xl font-bold text-white">
              {formatDate(customer.last_order_date, language)}
            </p>
          </div>
        </div>
      </div>

      {/* Order History */}
      <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
        <div className="border-b border-neutral-800 px-5 py-4">
          <h3 className="text-sm font-semibold text-white">{t('customers.orderHistory')}</h3>
        </div>
        {customer.orders.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ShoppingBag}
              title={t('customers.noOrdersTitle')}
              description={t('customers.noOrdersDesc')}
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-5 py-3">{t('customers.colOrderNum')}</th>
                  <th className="px-5 py-3">{t('customers.colItems')}</th>
                  <th className="px-5 py-3">{t('customers.colStatus')}</th>
                  <th className="px-5 py-3 text-end">{t('customers.colFinalTotal')}</th>
                  <th className="px-5 py-3">{t('customers.colDate')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {customer.orders.map((order) => (
                  <tr key={order.id} className="transition-colors hover:bg-neutral-800/35">
                    <td className="px-5 py-3">
                      <Link
                        to={`/orders/${order.id}`}
                        className="font-mono-code font-semibold text-[#FFD600] hover:underline"
                      >
                        {order.order_number}
                      </Link>
                    </td>
                    <td className="px-5 py-3 text-xs text-neutral-300">
                      {(order.order_items || [])
                        .map((i) => `${i.product_name} (${i.size_label}) ×${i.quantity}`)
                        .join(', ')}
                    </td>
                    <td className="px-5 py-3">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="px-5 py-3 text-end font-semibold text-white tabular-nums">
                      {formatCurrency(order.final_total, currency, language)}
                    </td>
                    <td className="px-5 py-3 text-xs text-neutral-400">
                      {formatDateTime(order.created_at, language)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteCustomer}
        loading={deleting}
        title={t('customers.deleteTitle')}
        message={t('customers.deleteMessage', {
          name: customer.name,
          phone: customer.phone,
        })}
        confirmLabel={t('customers.deleteConfirm')}
      />
    </div>
  )
}
