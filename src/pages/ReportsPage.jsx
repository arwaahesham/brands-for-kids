import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { BarChart3, Boxes, Calendar, DollarSign, Package, ShoppingBag } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import {
  ORDER_STATUSES,
  formatCurrency,
  getLowStockThreshold,
  getStockStatus,
} from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { fetchProductsWithSizes } from '../services/productsService'
import { fetchOrders } from '../services/ordersService'
import { SalesBarChart } from '../components/charts/SalesBarChart'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { OrderStatusBadge, StockLevelBadge } from '../components/ui/StatusBadge'

function getDateBounds(preset, customFrom, customTo) {
  const now = new Date()
  if (preset === 'today') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0)
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
    return { start, end }
  }
  if (preset === 'week') {
    const start = new Date(now)
    start.setDate(now.getDate() - 6)
    start.setHours(0, 0, 0, 0)
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
    return { start, end }
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0)
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
    return { start, end }
  }
  const start = customFrom ? new Date(`${customFrom}T00:00:00`) : new Date(0)
  const end = customTo ? new Date(`${customTo}T23:59:59`) : new Date()
  return { start, end }
}

export function ReportsPage() {
  const { settings } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'
  const threshold = getLowStockThreshold(settings)

  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  const [preset, setPreset] = useState('month') // 'today' | 'week' | 'month' | 'custom'
  const [customFrom, setCustomFrom] = useState('')
  const [customTo, setCustomTo] = useState('')

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [prods, ords] = await Promise.all([
        fetchProductsWithSizes(threshold),
        fetchOrders(),
      ])
      setProducts(prods)
      setOrders(ords)
    } catch (err) {
      toast.error(t('reports.loadError'), getErrorMessage(err, t))
    } finally {
      setLoading(false)
    }
  }, [toast, threshold, t])

  useEffect(() => {
    loadData()
  }, [loadData])

  const { start, end } = useMemo(
    () => getDateBounds(preset, customFrom, customTo),
    [preset, customFrom, customTo]
  )

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const d = new Date(o.created_at)
      return d >= start && d <= end
    })
  }, [orders, start, end])

  const analytics = useMemo(() => {
    const activeOrders = filteredOrders.filter((o) => o.status !== 'cancelled')
    const totalSales = activeOrders.reduce((s, o) => s + Number(o.final_total || 0), 0)
    const totalOrders = filteredOrders.length

    let totalSoldPieces = 0
    const productMap = new Map()
    const sizeMap = new Map()

    for (const o of activeOrders) {
      for (const item of o.order_items || []) {
        totalSoldPieces += item.quantity

        const pKey = item.sku || item.product_name
        const prevP = productMap.get(pKey) || {
          product_id: item.product_id,
          name: item.product_name,
          sku: item.sku,
          units: 0,
          revenue: 0,
        }
        prevP.units += item.quantity
        prevP.revenue += Number(item.line_total || 0)
        productMap.set(pKey, prevP)

        const sKey = item.size_label || '—'
        const prevS = sizeMap.get(sKey) || { size_label: sKey, units: 0, revenue: 0 }
        prevS.units += item.quantity
        prevS.revenue += Number(item.line_total || 0)
        sizeMap.set(sKey, prevS)
      }
    }

    const bestProducts = Array.from(productMap.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 8)

    const bestSizes = Array.from(sizeMap.values())
      .sort((a, b) => b.units - a.units)
      .slice(0, 8)

    const statusBreakdown = ORDER_STATUSES.map((st) => {
      const count = filteredOrders.filter((o) => o.status === st.value).length
      const pct = totalOrders > 0 ? Math.round((count / totalOrders) * 100) : 0
      return { ...st, count, pct }
    })

    const dayMap = new Map()
    const cursor = new Date(start)
    cursor.setHours(0, 0, 0, 0)
    const endDay = new Date(end)
    endDay.setHours(23, 59, 59, 999)
    const locale = language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US'

    let guard = 0
    while (cursor <= endDay && guard < 90) {
      const key = cursor.toISOString().slice(0, 10)
      dayMap.set(key, {
        key,
        label: cursor.toLocaleDateString(locale, { month: 'short', day: 'numeric' }),
        fullLabel: key,
        revenue: 0,
        orders: 0,
      })
      cursor.setDate(cursor.getDate() + 1)
      guard += 1
    }

    for (const o of activeOrders) {
      const key = new Date(o.created_at).toISOString().slice(0, 10)
      if (dayMap.has(key)) {
        const b = dayMap.get(key)
        b.revenue += Number(o.final_total || 0)
        b.orders += 1
      }
    }

    const availableInventory = products.reduce((s, p) => s + p.total_available, 0)
    const inventoryCostValue = products.reduce(
      (s, p) => s + p.total_available * Number(p.purchase_price || 0),
      0
    )

    const lowStockList = []
    for (const p of products) {
      for (const sz of p.product_sizes || []) {
        if (getStockStatus(sz.quantity, threshold) !== 'in_stock') {
          lowStockList.push({
            id: sz.id,
            product_id: p.id,
            name: p.name,
            sku: p.sku,
            size_label: sz.size_label,
            quantity: sz.quantity,
            threshold,
          })
        }
      }
    }
    lowStockList.sort((a, b) => a.quantity - b.quantity)

    return {
      totalSales,
      totalOrders,
      totalSoldPieces,
      availableInventory,
      inventoryCostValue,
      bestProducts,
      bestSizes,
      statusBreakdown,
      revenueSeries: Array.from(dayMap.values()),
      lowStockList,
    }
  }, [filteredOrders, products, start, end, threshold, language])

  if (loading) return <LoadingSpinner label={t('reports.loading')} />

  return (
    <div className="space-y-6">
      {/* Header + Date Filter */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('reports.title')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('reports.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'today', label: t('reports.today') },
            { id: 'week', label: t('reports.thisWeek') },
            { id: 'month', label: t('reports.thisMonth') },
            { id: 'custom', label: t('reports.customRange') },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setPreset(btn.id)}
              className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                preset === btn.id
                  ? 'border-[#FFD600] bg-[#FFD600] text-[#111111]'
                  : 'border-neutral-800 bg-[#1C1C1C] text-neutral-300 hover:border-neutral-700'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </div>

      {preset === 'custom' && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
          <Calendar className="h-4 w-4 text-[#FFD600]" />
          <input
            type="date"
            value={customFrom}
            onChange={(e) => setCustomFrom(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-1.5 text-sm text-white outline-none focus:border-[#FFD600]"
          />
          <span className="text-xs text-neutral-400">{t('common.to')}</span>
          <input
            type="date"
            value={customTo}
            onChange={(e) => setCustomTo(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-1.5 text-sm text-white outline-none focus:border-[#FFD600]"
          />
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-neutral-400">{t('reports.totalSales')}</span>
            <DollarSign className="h-4 w-4 text-[#FFD600]" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#FFD600] tabular-nums">
            {formatCurrency(analytics.totalSales, currency, language)}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">{t('reports.excludesCancelled')}</p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-neutral-400">{t('reports.totalOrders')}</span>
            <ShoppingBag className="h-4 w-4 text-white" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {analytics.totalOrders}
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-neutral-400">{t('reports.totalSoldPieces')}</span>
            <Package className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-400 tabular-nums">
            {analytics.totalSoldPieces}
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-neutral-400">{t('reports.availableInventory')}</span>
            <Boxes className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-white tabular-nums">
            {analytics.availableInventory} {t('common.pcs')}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500 tabular-nums">
            {t('reports.stockCost')}{' '}
            {formatCurrency(analytics.inventoryCostValue, currency, language)}
          </p>
        </div>
      </div>

      {/* Revenue Over Time + Orders by Status */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 lg:col-span-2">
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#FFD600]" />
            <h2 className="text-sm font-semibold text-white">{t('reports.revenueOverTime')}</h2>
          </div>
          <SalesBarChart data={analytics.revenueSeries} currency={currency} height={240} />
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">{t('reports.ordersByStatus')}</h2>
          <div className="space-y-3">
            {analytics.statusBreakdown.map((st) => (
              <div key={st.value} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <OrderStatusBadge status={st.value} />
                  <span className="font-semibold text-white tabular-nums">
                    {st.count} ({st.pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#111111]">
                  <div
                    style={{ width: `${st.pct}%` }}
                    className="h-full rounded-full bg-[#FFD600]"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Best-Selling Products & Best-Selling Sizes & Low Stock */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">
            {t('reports.bestSellingProducts')}
          </h2>
          {analytics.bestProducts.length === 0 ? (
            <p className="py-8 text-center text-xs text-neutral-500">
              {t('reports.noSalesInRange')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.bestProducts.map((p) => (
                <div
                  key={p.sku}
                  className="flex items-center justify-between rounded-xl border border-neutral-800 bg-[#111111] p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{p.name}</p>
                    <p className="font-mono-code text-[11px] text-[#FFD600]">{p.sku}</p>
                  </div>
                  <div className="text-end shrink-0 tabular-nums">
                    <p className="text-sm font-bold text-white">
                      {p.units} {t('common.pcs')}
                    </p>
                    <p className="text-[11px] text-emerald-400">
                      {formatCurrency(p.revenue, currency, language)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <h2 className="mb-4 text-sm font-semibold text-white">
            {t('reports.bestSellingSizes')}
          </h2>
          {analytics.bestSizes.length === 0 ? (
            <p className="py-8 text-center text-xs text-neutral-500">
              {t('reports.noSizeSalesInRange')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {analytics.bestSizes.map((sz) => (
                <div
                  key={sz.size_label}
                  className="flex items-center justify-between rounded-xl border border-neutral-800 bg-[#111111] px-4 py-3"
                >
                  <span className="text-sm font-semibold text-white">{sz.size_label}</span>
                  <div className="text-end tabular-nums">
                    <span className="text-sm font-bold text-[#FFD600]">
                      {sz.units} {t('common.pcs')}
                    </span>
                    <span className="ms-2 text-xs text-neutral-400">
                      ({formatCurrency(sz.revenue, currency, language)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">{t('reports.lowStockProducts')}</h2>
            <Link to="/inventory" className="text-xs font-medium text-[#FFD600] hover:underline">
              {t('common.manage')}
            </Link>
          </div>
          {analytics.lowStockList.length === 0 ? (
            <p className="py-8 text-center text-xs text-emerald-400">{t('reports.noLowStock')}</p>
          ) : (
            <div className="space-y-2.5 max-h-96 overflow-y-auto pe-1">
              {analytics.lowStockList.map((item) => (
                <Link
                  key={item.id}
                  to={`/products/${item.product_id}`}
                  className="flex items-center justify-between gap-2 rounded-xl border border-neutral-800 bg-[#111111] p-3 hover:border-neutral-700"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{item.name}</p>
                    <p className="text-xs text-neutral-400">
                      {item.sku} • {item.size_label}
                    </p>
                  </div>
                  <StockLevelBadge quantity={item.quantity} threshold={item.threshold} />
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
