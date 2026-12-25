import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { ORDER_STATUSES, formatCurrency, formatDateTime, matchesSearch } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { deleteOrderAtomic, fetchOrders } from '../services/ordersService'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { Pagination } from '../components/ui/Pagination'
import { OrderStatusBadge } from '../components/ui/StatusBadge'

const PAGE_SIZE = 15

export function OrdersPage() {
  const { profile, settings, hasPermission, isAdmin } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'

  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(1)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const canDeleteOrder = isAdmin || hasPermission('delete_records')

  const loadOrders = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchOrders()
      setOrders(data)
    } catch (err) {
      toast.error(t('orders.loadError'), getErrorMessage(err, t))
    } finally {
      setLoading(false)
    }
  }, [toast, t])

  useEffect(() => {
    loadOrders()
  }, [loadOrders])

  const statusCounts = useMemo(() => {
    const counts = { all: orders.length }
    for (const s of ORDER_STATUSES) counts[s.value] = 0
    for (const o of orders) {
      counts[o.status] = (counts[o.status] || 0) + 1
    }
    return counts
  }, [orders])

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (search.trim()) {
        const match = matchesSearch(
          search,
          o.order_number,
          o.customer_phone,
          o.customer_whatsapp,
          o.customer_name,
          o.account_name,
          o.customer_city,
          o.customer_address
        )
        if (!match) return false
      }
      if (statusFilter !== 'all' && o.status !== statusFilter) return false
      if (dateFrom) {
        const created = new Date(o.created_at)
        const from = new Date(`${dateFrom}T00:00:00`)
        if (created < from) return false
      }
      if (dateTo) {
        const created = new Date(o.created_at)
        const to = new Date(`${dateTo}T23:59:59`)
        if (created > to) return false
      }
      return true
    })
  }, [orders, search, statusFilter, dateFrom, dateTo])

  const pagedOrders = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredOrders.slice(start, start + PAGE_SIZE)
  }, [filteredOrders, page])

  useEffect(() => {
    setPage(1)
  }, [search, statusFilter, dateFrom, dateTo])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteOrderAtomic(deleteTarget.id, {
        stockDeducted: Boolean(deleteTarget.stock_deducted),
      })
      toast.success(
        t('orders.deletedTitle'),
        deleteTarget.stock_deducted
          ? t('orders.deletedDescDeducted', { number: deleteTarget.order_number })
          : t('orders.deletedDescNormal', { number: deleteTarget.order_number })
      )
      setOrders((prev) => prev.filter((o) => o.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      toast.error(t('orders.deleteErrorTitle'), getErrorMessage(err, t))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('orders.title')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('orders.subtitle')}</p>
        </div>
        {hasPermission('manage_orders') && (
          <Link
            to="/orders/create"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
          >
            <Plus className="h-4 w-4" />
            {t('orders.createOrder')}
          </Link>
        )}
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
            statusFilter === 'all'
              ? 'border-[#FFD600] bg-[#FFD600] text-[#111111]'
              : 'border-neutral-800 bg-[#1C1C1C] text-neutral-300 hover:border-neutral-700'
          }`}
        >
          {t('common.all')} ({statusCounts.all})
        </button>
        {ORDER_STATUSES.map((st) => (
          <button
            key={st.value}
            type="button"
            onClick={() => setStatusFilter(st.value)}
            className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
              statusFilter === st.value
                ? 'border-[#FFD600] bg-[#FFD600]/15 text-[#FFD600]'
                : 'border-neutral-800 bg-[#1C1C1C] text-neutral-300 hover:border-neutral-700'
            }`}
          >
            {t(`statuses.${st.value}`)} ({statusCounts[st.value] || 0})
          </button>
        ))}
      </div>

      {/* Search & Date Filters */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('orders.searchPlaceholder')}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>
          <div>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label={t('orders.fromDate')}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
            />
          </div>
          <div>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label={t('orders.toDate')}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
            />
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingSpinner label={t('orders.loading')} />
      ) : filteredOrders.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={t('orders.emptyTitle')}
          description={orders.length === 0 ? t('orders.emptyNoOrders') : t('orders.emptyFiltered')}
          action={
            orders.length === 0 && hasPermission('manage_orders') ? (
              <Link
                to="/orders/create"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111]"
              >
                <Plus className="h-4 w-4" />
                {t('orders.createFirst')}
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
          <div className="overflow-x-auto">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-3 py-3.5">{t('orders.colOrderNum')}</th>
                  <th className="px-3 py-3.5">{t('orders.colCustomer')}</th>
                  <th className="px-3 py-3.5">{t('orders.colItems')}</th>
                  <th className="px-3 py-3.5">{t('orders.colFinalTotal')}</th>
                  <th className="px-3 py-3.5">{t('orders.colStatus')}</th>
                  <th className="hidden xl:table-cell px-3 py-3.5">{t('orders.colModerator')}</th>
                  <th className="hidden md:table-cell px-3 py-3.5">{t('orders.colDate')}</th>
                  <th className="px-3 py-3.5 text-end">{t('orders.colActions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {pagedOrders.map((order) => {
                  const pieces = (order.order_items || []).reduce(
                    (sum, item) => sum + item.quantity,
                    0
                  )
                  return (
                    <tr key={order.id} className="transition-colors hover:bg-neutral-800/35">
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <Link
                          to={`/orders/${order.id}`}
                          className="font-mono-code font-semibold text-[#FFD600] hover:underline"
                        >
                          {order.order_number}
                        </Link>
                      </td>
                      <td className="px-3 py-3.5">
                        <p className="font-medium text-white">{order.customer_name}</p>
                        {order.account_name && (
                          <p className="text-xs text-[#FFD600]/90">
                            {t('orders.accountPrefix')} {order.account_name}
                          </p>
                        )}
                        <p className="text-xs text-neutral-400">
                          {order.customer_phone}
                          {order.customer_city ? ` • ${order.customer_city}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-3.5 text-neutral-300 tabular-nums whitespace-nowrap">
                        {pieces} {pieces === 1 ? t('common.piece') : t('common.pieces')}
                      </td>
                      <td className="px-3 py-3.5 font-semibold text-white tabular-nums whitespace-nowrap">
                        {formatCurrency(order.final_total, currency, language)}
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="hidden xl:table-cell px-3 py-3.5 text-xs text-neutral-300">
                        {order.assigned_moderator_name || '—'}
                      </td>
                      <td className="hidden md:table-cell px-3 py-3.5 text-xs text-neutral-400 whitespace-nowrap">
                        {formatDateTime(order.created_at, language)}
                      </td>
                      <td className="px-3 py-3.5 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/orders/${order.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:border-[#FFD600] hover:text-[#FFD600]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {t('common.details')}
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              if (!canDeleteOrder) {
                                toast.warning(
                                  t('common.deletePermissionTitle'),
                                  t('common.deletePermissionDesc', {
                                    role: t(`common.${profile?.role || 'moderator'}`),
                                  })
                                )
                                return
                              }
                              setDeleteTarget(order)
                            }}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                              canDeleteOrder
                                ? 'border-red-500/45 bg-red-500/15 text-red-400 hover:border-red-400 hover:bg-red-500/25 hover:text-red-300'
                                : 'border-red-500/20 bg-red-500/5 text-red-400/45 hover:text-red-400'
                            }`}
                            title={t('orders.deleteOrder')}
                            aria-label={t('orders.deleteOrder')}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            totalCount={filteredOrders.length}
            onPageChange={setPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t('orders.deleteModalTitle')}
        message={
          deleteTarget?.stock_deducted
            ? t('orders.deleteModalMsgDeducted', { number: deleteTarget?.order_number || '' })
            : t('orders.deleteModalMsgNormal', { number: deleteTarget?.order_number || '' })
        }
        confirmLabel={t('orders.deleteModalConfirm')}
      />
    </div>
  )
}
