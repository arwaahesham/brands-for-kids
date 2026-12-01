import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, MapPin, MessageCircle, Phone, Plus, ShoppingBag } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency, formatDate, formatDateTime } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { fetchCustomerById } from '../services/customersService'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { OrderStatusBadge } from '../components/ui/StatusBadge'

export function CustomerDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { settings, hasPermission } = useAuth()
  const toast = useToast()
  const currency = settings?.currency || 'EGP'

  const [customer, setCustomer] = useState(null)
  const [loading, setLoading] = useState(true)

  const loadCustomer = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchCustomerById(id)
      setCustomer(data)
    } catch (err) {
      toast.error('Customer not found', getErrorMessage(err))
      navigate('/customers')
    } finally {
      setLoading(false)
    }
  }, [id, navigate, toast])

  useEffect(() => {
    loadCustomer()
  }, [loadCustomer])

  if (loading) return <LoadingSpinner label="Loading customer profile..." />
  if (!customer) return null

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/customers"
            className="rounded-xl border border-neutral-800 bg-[#1C1C1C] p-2 text-neutral-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">{customer.name}</h1>
            <p className="mt-0.5 text-sm text-neutral-400">
              Customer since {formatDate(customer.created_at)}
            </p>
          </div>
        </div>

        {hasPermission('manage_orders') && (
          <Link
            to={`/orders/create?customerId=${customer.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
          >
            <Plus className="h-4 w-4" />
            Create Order for Customer
          </Link>
        )}
      </div>

      {/* Metrics + Contact Info */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-white">Contact Details</h3>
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
              <p>{customer.address || 'No address saved'}</p>
              {customer.city && <p className="text-xs text-neutral-400">{customer.city}</p>}
            </div>
          </div>
          {customer.notes && (
            <div className="rounded-xl border border-neutral-800 bg-[#111111] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                Notes
              </p>
              <p className="mt-1 text-xs text-neutral-200">{customer.notes}</p>
            </div>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3 lg:col-span-2">
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
            <p className="text-xs text-neutral-400">Total Orders</p>
            <p className="mt-2 text-3xl font-bold text-white tabular-nums">
              {customer.total_orders}
            </p>
          </div>
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
            <p className="text-xs text-neutral-400">Total Spending</p>
            <p className="mt-2 text-3xl font-bold text-[#FFD600] tabular-nums">
              {formatCurrency(customer.total_spending, currency)}
            </p>
            <p className="mt-1 text-[11px] text-neutral-500">Excludes cancelled orders</p>
          </div>
          <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
            <p className="text-xs text-neutral-400">Last Order Date</p>
            <p className="mt-2 text-xl font-bold text-white">
              {formatDate(customer.last_order_date)}
            </p>
          </div>
        </div>
      </div>

      {/* Order History */}
      <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
        <div className="border-b border-neutral-800 px-5 py-4">
          <h3 className="text-sm font-semibold text-white">Order History</h3>
        </div>
        {customer.orders.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ShoppingBag}
              title="No orders yet"
              description="This customer hasn't placed any orders yet."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-5 py-3">Order #</th>
                  <th className="px-5 py-3">Items</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Final Total</th>
                  <th className="px-5 py-3">Date</th>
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
                    <td className="px-5 py-3 text-right font-semibold text-white tabular-nums">
                      {formatCurrency(order.final_total, currency)}
                    </td>
                    <td className="px-5 py-3 text-xs text-neutral-400">
                      {formatDateTime(order.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

