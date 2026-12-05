import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  CheckCircle2,
  Clock,
  Package,
  Plus,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import {
  formatCurrency,
  formatDateTime,
  getLowStockThreshold,
  getStockStatus,
} from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { fetchProductsWithSizes } from '../services/productsService'
import { fetchOrders } from '../services/ordersService'
import { SalesBarChart } from '../components/charts/SalesBarChart'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { OrderStatusBadge, StockLevelBadge } from '../components/ui/StatusBadge'

export function DashboardPage() {
  const { settings, hasPermission } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'
  const threshold = getLowStockThreshold(settings)

  const [products, setProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    try {
      const [prods, ords] = await Promise.all([
        fetchProductsWithSizes(threshold),
        fetchOrders(),
      ])
      setProducts(prods)
      setOrders(ords)
    } catch (err) {
      toast.error(t('dashboard.loadError'), getErrorMessage(err, t))
    } finally {
      setLoading(false)
    }
  }, [toast, threshold, t])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const stats = useMemo(() => {
    const totalProducts = products.length
    const totalAvailablePieces = products.reduce((s, p) => s + p.total_available, 0)
    const totalSoldPieces = products.reduce((s, p) => s + p.total_sold, 0)
    const lowStockProducts = products.filter((p) =>
      (p.product_sizes || []).some((sz) => getStockStatus(sz.quantity, threshold) !== 'in_stock')
    ).length

    const totalOrders = orders.length
    const pendingOrders = orders.filter((o) =>
      ['new', 'confirmed', 'preparing', 'shipped'].includes(o.status)
    ).length

    return {
      totalProducts,
      totalAvailablePieces,
      totalSoldPieces,
      totalOrders,
      pendingOrders,
      lowStockProducts,
    }
  }, [products, orders, threshold])

  const lowStockAlerts = useMemo(() => {
    const alerts = []
    for (const p of products) {
      for (const sz of p.product_sizes || []) {
        if (getStockStatus(sz.quantity, threshold) !== 'in_stock') {
          alerts.push({
            id: sz.id,
            product_id: p.id,
            product_name: p.name,
            sku: p.sku,
            size_label: sz.size_label,
            quantity: sz.quantity,
            threshold,
          })
        }
      }
    }
    return alerts.sort((a, b) => a.quantity - b.quantity).slice(0, 8)
  }, [products, threshold])

  const bestSellingProducts = useMemo(() => {
    return [...products]
      .filter((p) => p.total_sold > 0)
      .sort((a, b) => b.total_sold - a.total_sold)
      .slice(0, 5)
  }, [products])

  const recentOrders = useMemo(() => orders.slice(0, 7), [orders])

  const salesChartData = useMemo(() => {
    const days = []
    const now = new Date()
    const bucketMap = new Map()
    const locale = language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US'

    for (let i = 13; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(now.getDate() - i)
      const key = d.toISOString().slice(0, 10)
      const label = d.toLocaleDateString(locale, { month: 'short', day: 'numeric' })
      const entry = { key, label, fullLabel: key, revenue: 0, orders: 0 }
      days.push(entry)
      bucketMap.set(key, entry)
    }

    for (const o of orders) {
      if (o.status === 'cancelled') continue
      const key = new Date(o.created_at).toISOString().slice(0, 10)
      const bucket = bucketMap.get(key)
      if (bucket) {
        bucket.revenue += Number(o.final_total || 0)
        bucket.orders += 1
      }
    }

    return days
  }, [orders, language])

  if (loading) return <LoadingSpinner label={t('dashboard.loading')} />

  const summaryCards = [
    {
      label: t('dashboard.totalProducts'),
      value: stats.totalProducts,
      icon: Package,
      accent: 'text-[#FFD600]',
      bg: 'bg-[#FFD600]/10',
      to: '/products',
    },
    {
      label: t('dashboard.availablePieces'),
      value: stats.totalAvailablePieces,
      icon: Boxes,
      accent: 'text-white',
      bg: 'bg-neutral-800',
      to: '/inventory',
    },
    {
      label: t('dashboard.totalSoldPieces'),
      value: stats.totalSoldPieces,
      icon: CheckCircle2,
      accent: 'text-emerald-400',
      bg: 'bg-emerald-500/10',
      to: '/reports',
    },
    {
      label: t('dashboard.totalOrders'),
      value: stats.totalOrders,
      icon: ShoppingBag,
      accent: 'text-[#FFD600]',
      bg: 'bg-[#FFD600]/10',
      to: '/orders',
    },
    {
      label: t('dashboard.pendingOrders'),
      value: stats.pendingOrders,
      icon: Clock,
      accent: 'text-orange-400',
      bg: 'bg-orange-500/10',
      to: '/orders',
    },
    {
      label: t('dashboard.lowStockProducts'),
      value: stats.lowStockProducts,
      icon: AlertTriangle,
      accent: stats.lowStockProducts > 0 ? 'text-red-400' : 'text-emerald-400',
      bg: stats.lowStockProducts > 0 ? 'bg-red-500/10' : 'bg-emerald-500/10',
      to: '/inventory',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Header + Quick Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('dashboard.title')}</h1>
          <p className="mt-1 text-sm text-neutral-400">
            {t('dashboard.subtitlePrefix')}{' '}
            <span className="text-[#FFD600] font-medium">
              {settings?.brand_name || t('brand.name')}
            </span>
            .
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {hasPermission('manage_products') && (
            <Link
              to="/products/add"
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-[#1C1C1C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#FFD600] hover:text-[#FFD600]"
            >
              <Plus className="h-4 w-4" />
              {t('products.addNew')}
            </Link>
          )}
          <Link
            to="/inventory"
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-[#1C1C1C] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-neutral-500"
          >
            <Boxes className="h-4 w-4" />
            {t('dashboard.viewInventory')}
          </Link>
          {hasPermission('manage_orders') && (
            <Link
              to="/orders/create"
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2 text-xs font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
            >
              <Plus className="h-4 w-4" />
              {t('orders.createOrder')}
            </Link>
          )}
        </div>
      </div>

      {/* 6 Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {summaryCards.map((card) => {
          const Icon = card.icon
          return (
            <Link
              key={card.label}
              to={card.to}
              className="group rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4 transition-all hover:border-neutral-700"
            >
              <div className="flex items-center justify-between">
                <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.bg}`}>
                  <Icon className={`h-4.5 w-4.5 ${card.accent}`} />
                </div>
                <ArrowRight className="h-4 w-4 text-neutral-600 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5 group-hover:text-[#FFD600]" />
              </div>
              <p className="mt-3 text-2xl font-bold text-white tabular-nums">{card.value}</p>
              <p className="mt-0.5 text-xs font-medium text-neutral-400">{card.label}</p>
            </Link>
          )
        })}
      </div>

      {/* Sales Overview Chart + Best Selling Products */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
                <TrendingUp className="h-4 w-4 text-[#FFD600]" />
                {t('dashboard.salesOverviewTitle')}
              </h2>
              <p className="mt-0.5 text-xs text-neutral-400">
                {t('dashboard.salesOverviewSubtitle')}
              </p>
            </div>
            <Link to="/reports" className="text-xs font-medium text-[#FFD600] hover:underline">
              {t('dashboard.fullReports')}
            </Link>
          </div>
          <SalesBarChart data={salesChartData} currency={currency} height={220} />
        </div>

        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">{t('dashboard.bestSellingTitle')}</h2>
            <Link to="/products" className="text-xs font-medium text-[#FFD600] hover:underline">
              {t('dashboard.allProducts')}
            </Link>
          </div>
          {bestSellingProducts.length === 0 ? (
            <p className="py-12 text-center text-xs text-neutral-500">
              {t('dashboard.bestSellingEmpty')}
            </p>
          ) : (
            <div className="space-y-3">
              {bestSellingProducts.map((p, idx) => (
                <Link
                  key={p.id}
                  to={`/products/${p.id}`}
                  className="flex items-center justify-between gap-3 rounded-xl border border-neutral-800/80 bg-[#111111] p-3 transition-colors hover:border-neutral-700"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#FFD600]/15 text-xs font-bold text-[#FFD600]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-white">{p.name}</p>
                      <p className="font-mono-code text-[11px] text-neutral-400">{p.sku}</p>
                    </div>
                  </div>
                  <div className="text-end shrink-0">
                    <p className="text-sm font-bold text-emerald-400 tabular-nums">
                      {p.total_sold} {t('common.sold')}
                    </p>
                    <p className="text-[11px] text-neutral-500 tabular-nums">
                      {p.total_available} {t('common.left')}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders + Low Stock Alerts */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recent Orders */}
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C] lg:col-span-2">
          <div className="flex items-center justify-between border-b border-neutral-800 px-5 py-4">
            <h2 className="text-sm font-semibold text-white">{t('dashboard.recentOrdersTitle')}</h2>
            <Link to="/orders" className="text-xs font-medium text-[#FFD600] hover:underline">
              {t('dashboard.viewAllOrders')}
            </Link>
          </div>
          {recentOrders.length === 0 ? (
            <p className="px-5 py-12 text-center text-xs text-neutral-500">
              {t('dashboard.recentOrdersEmpty')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                  <tr>
                    <th className="px-4 py-3">{t('dashboard.orderNumber')}</th>
                    <th className="px-4 py-3">{t('dashboard.customer')}</th>
                    <th className="px-4 py-3">{t('dashboard.total')}</th>
                    <th className="px-4 py-3">{t('dashboard.status')}</th>
                    <th className="px-4 py-3">{t('dashboard.date')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-800/80">
                  {recentOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-neutral-800/35">
                      <td className="px-4 py-3">
                        <Link
                          to={`/orders/${order.id}`}
                          className="font-mono-code font-semibold text-[#FFD600] hover:underline"
                        >
                          {order.order_number}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-white">{order.customer_name}</p>
                        <p className="text-xs text-neutral-500">{order.customer_phone}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold text-white tabular-nums">
                        {formatCurrency(order.final_total, currency, language)}
                      </td>
                      <td className="px-4 py-3">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-400">
                        {formatDateTime(order.created_at, language)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
          <div className="flex items-center justify-between border-b border-neutral-800 px-5 py-4">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-white">
              <AlertTriangle className="h-4 w-4 text-orange-400" />
              {t('dashboard.lowStockAlertsTitle')}
            </h2>
            <Link to="/inventory" className="text-xs font-medium text-[#FFD600] hover:underline">
              {t('common.restock')}
            </Link>
          </div>
          {lowStockAlerts.length === 0 ? (
            <p className="px-5 py-12 text-center text-xs text-emerald-400">
              {t('dashboard.allHealthy')}
            </p>
          ) : (
            <div className="divide-y divide-neutral-800/80">
              {lowStockAlerts.map((item) => (
                <Link
                  key={item.id}
                  to={`/products/${item.product_id}`}
                  className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-neutral-800/35"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{item.product_name}</p>
                    <p className="text-xs text-neutral-400">
                      <span className="font-mono-code text-[#FFD600]">{item.sku}</span> •{' '}
                      {item.size_label}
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
