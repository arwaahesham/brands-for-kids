import { useCallback, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  CheckCircle2,
  Edit3,
  FileText,
  History,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Trash2,
  Truck,
  User,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { ORDER_STATUSES, formatCurrency, formatDateTime } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import {
  deleteOrderAtomic,
  fetchOrderById,
  updateOrderAtomic,
  updateOrderStatusAtomic,
} from '../services/ordersService'
import { OrderForm } from '../components/orders/OrderForm'
import { OrderPrintSheet } from '../components/orders/OrderPrintSheet'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { OrderStatusBadge } from '../components/ui/StatusBadge'

export function OrderDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { settings, hasPermission, isAdmin } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'

  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [statusLoading, setStatusLoading] = useState(false)
  const [cancelConfirm, setCancelConfirm] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [printType, setPrintType] = useState(null)
  const canDeleteOrder = isAdmin || hasPermission('delete_records')

  const loadOrder = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchOrderById(id)
      setOrder(data)
    } catch (err) {
      toast.error(t('orders.notFoundTitle'), getErrorMessage(err, t))
      navigate('/orders')
    } finally {
      setLoading(false)
    }
  }, [id, navigate, toast, t])

  useEffect(() => {
    loadOrder()
  }, [loadOrder])

  const handleStatusChange = async (nextStatus) => {
    if (!order || order.status === nextStatus) return
    if (nextStatus === 'cancelled' && order.stock_deducted) {
      setCancelConfirm(true)
      return
    }
    await executeStatusUpdate(nextStatus)
  }

  const executeStatusUpdate = async (nextStatus) => {
    setStatusLoading(true)
    try {
      await updateOrderStatusAtomic(id, nextStatus, `Status changed to ${nextStatus}`)
      toast.success(
        t('orders.statusUpdatedTitle'),
        t('orders.statusUpdatedDesc', { status: t(`statuses.${nextStatus}`) })
      )
      setCancelConfirm(false)
      await loadOrder()
    } catch (err) {
      toast.error(t('orders.statusUpdateErrorTitle'), getErrorMessage(err, t))
    } finally {
      setStatusLoading(false)
    }
  }

  const handleEditSave = async (payload) => {
    try {
      await updateOrderAtomic(id, payload)
      toast.success(t('orders.orderUpdatedTitle'), t('orders.orderUpdatedDesc'))
      setEditMode(false)
      await loadOrder()
    } catch (err) {
      toast.error(t('orders.orderUpdateErrorTitle'), getErrorMessage(err, t))
      throw err
    }
  }

  const handleDeleteOrder = async () => {
    if (!order) return
    setDeleting(true)
    try {
      await deleteOrderAtomic(order.id, { stockDeducted: Boolean(order.stock_deducted) })
      toast.success(
        t('orders.deletedTitle'),
        order.stock_deducted
          ? t('orders.deletedDescDeducted', { number: order.order_number })
          : t('orders.deletedDescNormal', { number: order.order_number })
      )
      navigate('/orders')
    } catch (err) {
      toast.error(t('orders.deleteErrorTitle'), getErrorMessage(err, t))
      setDeleting(false)
    }
  }

  const handlePrint = (type) => {
    flushSync(() => setPrintType(type))
    window.print()
  }

  if (loading) return <LoadingSpinner label={t('orders.detailLoading')} />
  if (!order) return null

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between no-print">
        <div className="flex items-center gap-3">
          <Link
            to="/orders"
            className="rounded-xl border border-neutral-800 bg-[#1C1C1C] p-2 text-neutral-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-mono-code text-2xl font-bold text-[#FFD600]">
                {order.order_number}
              </h1>
              <OrderStatusBadge status={order.status} />
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  order.stock_deducted
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                    : 'border-neutral-700 bg-neutral-800 text-neutral-400'
                }`}
              >
                <ShieldCheck className="h-3 w-3" />
                {order.stock_deducted ? t('orders.stockDeducted') : t('orders.stockNotDeducted')}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">
              {t('orders.createdAtPrefix')} {formatDateTime(order.created_at, language)}
              {order.assigned_moderator_name
                ? ` • ${t('orders.moderatorPrefix')} ${order.assigned_moderator_name}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handlePrint('invoice')}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-[#1C1C1C] px-4 py-2 text-sm font-medium text-neutral-200 transition-colors hover:border-neutral-500 hover:text-white"
          >
            <FileText className="h-4 w-4" />
            {t('orderConfig.printInvoice')}
          </button>
          <button
            type="button"
            onClick={() => handlePrint('waybill')}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-[#1C1C1C] px-4 py-2 text-sm font-medium text-neutral-200 transition-colors hover:border-neutral-500 hover:text-white"
          >
            <Truck className="h-4 w-4" />
            {t('orderConfig.printWaybill')}
          </button>
          {hasPermission('manage_orders') && (
            <button
              type="button"
              onClick={() => setEditMode((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
            >
              <Edit3 className="h-4 w-4" />
              {editMode ? t('orders.cancelEdit') : t('orders.editOrder')}
            </button>
          )}
          {canDeleteOrder && (
            <button
              type="button"
              onClick={() => setDeleteConfirm(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20"
            >
              <Trash2 className="h-4 w-4" />
              {t('orders.deleteOrder')}
            </button>
          )}
        </div>
      </div>

      {/* Printable document (invoice / waybill) — shown only when printing */}
      <OrderPrintSheet order={order} type={printType} settings={settings} currency={currency} />

      {editMode ? (
        <OrderForm
          initialOrder={order}
          currency={currency}
          onSubmit={handleEditSave}
          onCancel={() => setEditMode(false)}
          submitLabel={t('orders.form.saveOrderChanges')}
        />
      ) : (
        <>
          {/* Status Workflow Bar */}
          {hasPermission('manage_orders') && (
            <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4 no-print">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-neutral-400">
                {t('orders.updateOrderStatus')}
              </p>
              <div className="flex flex-wrap gap-2">
                {ORDER_STATUSES.map((st) => {
                  const active = order.status === st.value
                  const isCancel = st.value === 'cancelled'
                  return (
                    <button
                      key={st.value}
                      type="button"
                      disabled={statusLoading || active}
                      onClick={() => handleStatusChange(st.value)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all disabled:cursor-default ${
                        active
                          ? 'border-[#FFD600] bg-[#FFD600] text-[#111111]'
                          : isCancel
                            ? 'border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20'
                            : 'border-neutral-800 bg-[#111111] text-neutral-300 hover:border-neutral-600 hover:text-white'
                      }`}
                    >
                      {active && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {t(`statuses.${st.value}`)}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-3">
            {/* Customer Info */}
            <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 no-print">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">{t('orders.customerInfo')}</h3>
                {order.customer_id && (
                  <Link
                    to={`/customers/${order.customer_id}`}
                    className="text-xs font-medium text-[#FFD600] hover:underline no-print"
                  >
                    {t('orders.viewProfile')}
                  </Link>
                )}
              </div>
              <div className="space-y-3 text-sm">
                <div className="flex items-start gap-2.5">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <div>
                    <span className="font-medium text-white">{order.customer_name}</span>
                    {order.account_name && (
                      <p className="mt-0.5 text-xs text-[#FFD600]">
                        {t('orders.accountPrefix')} {order.account_name}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-2.5">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <span className="font-mono-code text-neutral-200">{order.customer_phone}</span>
                </div>
                {order.customer_whatsapp && (
                  <div className="flex items-start gap-2.5">
                    <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    <span className="font-mono-code text-neutral-200">
                      {t('orders.whatsappPrefix')} {order.customer_whatsapp}
                    </span>
                  </div>
                )}
                <div className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <div className="text-neutral-300">
                    <p>{order.customer_address}</p>
                    {order.customer_city && (
                      <p className="text-xs text-neutral-400 mt-0.5">{order.customer_city}</p>
                    )}
                  </div>
                </div>
              </div>

              {order.notes && (
                <div className="mt-4 rounded-xl border border-neutral-800 bg-[#111111] p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                    {t('orders.orderNotes')}
                  </p>
                  <p className="mt-1 text-xs text-neutral-200">{order.notes}</p>
                </div>
              )}
            </div>

            {/* Order Items & Totals */}
            <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C] lg:col-span-2 no-print">
              <div className="border-b border-neutral-800 px-5 py-4">
                <h3 className="text-sm font-semibold text-white">{t('orders.orderItems')}</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                    <tr>
                      <th className="px-5 py-3">{t('orders.colProduct')}</th>
                      <th className="px-5 py-3">{t('orders.colSize')}</th>
                      <th className="px-5 py-3 text-end">{t('orders.colQty')}</th>
                      <th className="px-5 py-3 text-end">{t('orders.colUnitPrice')}</th>
                      <th className="px-5 py-3 text-end">{t('orders.colTotal')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {(order.order_items || []).map((item) => (
                      <tr key={item.id}>
                        <td className="px-5 py-3 font-medium text-white">{item.product_name}</td>
                        <td className="px-5 py-3 text-neutral-300">{item.size_label}</td>
                        <td className="px-5 py-3 text-end font-semibold text-white tabular-nums">
                          {item.quantity}
                        </td>
                        <td className="px-5 py-3 text-end text-neutral-300 tabular-nums">
                          {formatCurrency(item.unit_price, currency, language)}
                        </td>
                        <td className="px-5 py-3 text-end font-semibold text-white tabular-nums">
                          {formatCurrency(item.line_total, currency, language)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="border-t border-neutral-800 bg-[#141414] px-5 py-4">
                <div className="ms-auto max-w-xs space-y-1.5 text-sm">
                  <div className="flex justify-between text-neutral-400">
                    <span>{t('orders.subtotal')}</span>
                    <span className="tabular-nums">
                      {formatCurrency(order.subtotal, currency, language)}
                    </span>
                  </div>
                  <div className="flex justify-between text-neutral-400">
                    <span>{t('orders.shippingFees')}</span>
                    <span className="tabular-nums">
                      {formatCurrency(order.shipping_fee, currency, language)}
                    </span>
                  </div>
                  {Number(order.discount) > 0 && (
                    <div className="flex justify-between text-emerald-400">
                      <span>{t('orders.discount')}</span>
                      <span className="tabular-nums">
                        -{formatCurrency(order.discount, currency, language)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-neutral-800 pt-2 text-base font-bold text-white">
                    <span>{t('orders.finalTotal')}</span>
                    <span className="text-[#FFD600] tabular-nums">
                      {formatCurrency(order.final_total, currency, language)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Order History */}
          <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C] no-print">
            <div className="flex items-center gap-2 border-b border-neutral-800 px-5 py-4">
              <History className="h-4 w-4 text-[#FFD600]" />
              <h3 className="text-sm font-semibold text-white">{t('orders.statusHistory')}</h3>
            </div>
            <div className="divide-y divide-neutral-800/80">
              {(order.history || []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    {entry.previous_status && (
                      <>
                        <OrderStatusBadge status={entry.previous_status} />
                        <span className="text-neutral-500">→</span>
                      </>
                    )}
                    <OrderStatusBadge status={entry.new_status} />
                    {entry.note && <span className="text-xs text-neutral-400">— {entry.note}</span>}
                  </div>
                  <div className="text-xs text-neutral-400">
                    <span className="text-neutral-200">{entry.changed_by_name}</span> •{' '}
                    {formatDateTime(entry.created_at, language)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={cancelConfirm}
        onClose={() => setCancelConfirm(false)}
        onConfirm={() => executeStatusUpdate('cancelled')}
        loading={statusLoading}
        title={t('orders.cancelModalTitle')}
        message={t('orders.cancelModalMsg', { number: order.order_number })}
        confirmLabel={t('orders.cancelModalConfirm')}
      />

      <ConfirmDialog
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={handleDeleteOrder}
        loading={deleting}
        title={t('orders.deleteModalTitle')}
        message={
          order.stock_deducted
            ? t('orders.deleteModalMsgDeducted', { number: order.order_number })
            : t('orders.deleteModalMsgNormal', { number: order.order_number })
        }
        confirmLabel={t('orders.deleteModalConfirm')}
      />
    </div>
  )
}
