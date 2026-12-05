import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Eye, Filter, Layers, Package, Plus, Search, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import {
  formatCurrency,
  getLowStockThreshold,
  getStockStatus,
} from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { deleteProduct, fetchProductsWithSizes } from '../services/productsService'
import { ProductImage } from '../components/products/ProductImage'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { Pagination } from '../components/ui/Pagination'
import { StockLevelBadge } from '../components/ui/StatusBadge'

const PAGE_SIZE = 12

export function ProductsPage() {
  const { profile, settings, hasPermission, isAdmin } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'
  const threshold = getLowStockThreshold(settings)

  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [colorFilter, setColorFilter] = useState('all')
  const [stockFilter, setStockFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [page, setPage] = useState(1)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchProductsWithSizes(threshold)
      setProducts(data)
    } catch (err) {
      toast.error(t('products.loadError'), getErrorMessage(err, t))
    } finally {
      setLoading(false)
    }
  }, [toast, threshold, t])

  useEffect(() => {
    loadProducts()
  }, [loadProducts])

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean))
    return Array.from(set).sort()
  }, [products])

  const colors = useMemo(() => {
    const set = new Set(products.map((p) => p.color).filter(Boolean))
    return Array.from(set).sort()
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = products.filter((p) => {
      if (q) {
        const matchName = p.name.toLowerCase().includes(q)
        const matchSku = p.sku.toLowerCase().includes(q)
        const matchBrand = (p.brand || '').toLowerCase().includes(q)
        if (!matchName && !matchSku && !matchBrand) return false
      }
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false
      if (colorFilter !== 'all' && (p.color || '').toLowerCase() !== colorFilter.toLowerCase()) {
        return false
      }
      if (stockFilter === 'out' && !p.has_out_of_stock_size && !p.is_out_of_stock) return false
      if (stockFilter === 'low' && !p.has_low_stock) return false
      if (stockFilter === 'in') {
        const allInStock =
          (p.product_sizes || []).length > 0 &&
          p.product_sizes.every((sz) => getStockStatus(sz.quantity, threshold) === 'in_stock')
        if (!allInStock) return false
      }
      return true
    })

    list.sort((a, b) => {
      if (sortBy === 'name_asc') return a.name.localeCompare(b.name)
      if (sortBy === 'price_asc') return Number(a.selling_price) - Number(b.selling_price)
      if (sortBy === 'price_desc') return Number(b.selling_price) - Number(a.selling_price)
      if (sortBy === 'stock_asc') return a.total_available - b.total_available
      if (sortBy === 'stock_desc') return b.total_available - a.total_available
      return new Date(b.created_at) - new Date(a.created_at)
    })

    return list
  }, [products, search, categoryFilter, colorFilter, stockFilter, sortBy, threshold])

  const pagedProducts = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredProducts.slice(start, start + PAGE_SIZE)
  }, [filteredProducts, page])

  useEffect(() => {
    setPage(1)
  }, [search, categoryFilter, colorFilter, stockFilter, sortBy])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteProduct(deleteTarget.id)
      toast.success(
        t('products.deletedToastTitle'),
        t('products.deletedToastDesc', { name: deleteTarget.name })
      )
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      toast.error(t('products.deleteErrorTitle'), getErrorMessage(err, t))
    } finally {
      setDeleting(false)
    }
  }

  const canDelete = isAdmin || hasPermission('delete_records')

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('products.title')}</h1>
          <p className="mt-1 text-sm text-neutral-400">{t('products.subtitle')}</p>
        </div>
        {hasPermission('manage_products') && (
          <Link
            to="/products/add"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
          >
            <Plus className="h-4 w-4" />
            {t('products.addNew')}
          </Link>
        )}
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('products.searchPlaceholder')}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
          >
            <option value="all">{t('products.allCategories')}</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {t(`categories.${cat}`) || cat}
              </option>
            ))}
          </select>

          <select
            value={colorFilter}
            onChange={(e) => setColorFilter(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
          >
            <option value="all">{t('products.allColors')}</option>
            {colors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
          >
            <option value="all">{t('inventory.allStockLevels')}</option>
            <option value="in">{t('stock.inStock')}</option>
            <option value="low">{t('stock.lowStock')}</option>
            <option value="out">{t('stock.outOfStock')}</option>
          </select>

          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 shrink-0 text-neutral-500" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
            >
              <option value="newest">{t('products.sortNewest')}</option>
              <option value="name_asc">{t('products.sortNameAsc')}</option>
              <option value="price_asc">{t('products.sortPriceAsc')}</option>
              <option value="price_desc">{t('products.sortPriceDesc')}</option>
              <option value="stock_asc">{t('products.sortStockAsc')}</option>
              <option value="stock_desc">{t('products.sortStockDesc')}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Products Table */}
      {loading ? (
        <LoadingSpinner label={t('products.loading')} />
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          icon={Package}
          title={t('products.emptyTitle')}
          description={
            products.length === 0 ? t('products.emptyNoProducts') : t('products.emptyFiltered')
          }
          action={
            products.length === 0 && hasPermission('manage_products') ? (
              <Link
                to="/products/add"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111]"
              >
                <Plus className="h-4 w-4" />
                {t('products.addFirst')}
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
                  <th className="px-4 py-3.5">{t('products.colProduct')}</th>
                  <th className="px-4 py-3.5">{t('products.colSku')}</th>
                  <th className="px-4 py-3.5">{t('products.colSizes')}</th>
                  <th className="px-4 py-3.5">{t('products.colPrice')}</th>
                  <th className="px-4 py-3.5">{t('products.colStock')}</th>
                  <th className="px-4 py-3.5 text-end">{t('common.actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {pagedProducts.map((product) => {
                  const lowOrOutSizes = product.product_sizes.filter(
                    (sz) => getStockStatus(sz.quantity, threshold) !== 'in_stock'
                  ).length
                  return (
                    <tr key={product.id} className="transition-colors hover:bg-neutral-800/35">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-neutral-800 bg-[#111111]">
                            <ProductImage
                              src={product.image_url}
                              alt={product.name}
                              iconClassName="h-5 w-5"
                            />
                          </div>
                          <div className="min-w-0">
                            <Link
                              to={`/products/${product.id}`}
                              className="font-semibold text-white hover:text-[#FFD600] transition-colors line-clamp-1"
                            >
                              {product.name}
                            </Link>
                            <p className="mt-0.5 text-xs text-neutral-400">
                              {t(`categories.${product.category}`) || product.category}
                              {product.brand ? ` • ${product.brand}` : ''}
                              {product.color ? ` • ${product.color}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-mono-code rounded-lg bg-[#111111] px-2.5 py-1 text-xs font-medium text-[#FFD600] border border-neutral-800">
                          {product.sku}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="space-y-1.5">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-300">
                            <Layers className="h-3.5 w-3.5 text-[#FFD600]" />
                            {t('products.multiSizeLabel')} ({product.product_sizes.length})
                          </span>
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {product.product_sizes.map((sz) => {
                              const szStatus = getStockStatus(sz.quantity, threshold)
                              return (
                                <span
                                  key={sz.id}
                                  className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums border ${
                                    szStatus === 'out_of_stock'
                                      ? 'border-red-500/30 bg-red-500/10 text-red-400'
                                      : szStatus === 'low_stock'
                                        ? 'border-orange-500/30 bg-orange-500/10 text-orange-300'
                                        : 'border-neutral-700 bg-[#111111] text-neutral-300'
                                  }`}
                                >
                                  {sz.size_label}: {sz.quantity}
                                </span>
                              )
                            })}
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 tabular-nums">
                        <p className="font-semibold text-white">
                          {formatCurrency(product.selling_price, currency, language)}
                        </p>
                        <p className="text-xs text-neutral-500">
                          {t('products.costPrefix')}{' '}
                          {formatCurrency(product.purchase_price, currency, language)}
                        </p>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col items-start gap-1">
                          <StockLevelBadge
                            quantity={product.total_available}
                            threshold={threshold}
                          />
                          {lowOrOutSizes > 0 && (
                            <span className="text-[11px] text-orange-400 tabular-nums">
                              {lowOrOutSizes} {t('products.lowAlertCount')}
                            </span>
                          )}
                          {product.total_sold > 0 && (
                            <span className="text-[11px] text-neutral-400 tabular-nums">
                              {product.total_sold} {t('common.sold')}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-end">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Link
                            to={`/products/${product.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:border-[#FFD600] hover:text-[#FFD600]"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {t('common.viewEdit')}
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
                              setDeleteTarget(product)
                            }}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
                              canDelete
                                ? 'border-red-500/45 bg-red-500/15 text-red-400 hover:border-red-400 hover:bg-red-500/25 hover:text-red-300'
                                : 'border-red-500/20 bg-red-500/5 text-red-400/45 hover:text-red-400'
                            }`}
                            title={t('products.deleteTitle')}
                            aria-label={t('products.deleteTitle')}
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
            totalCount={filteredProducts.length}
            onPageChange={setPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title={t('products.deleteTitle')}
        message={t('products.deleteMessage', {
          name: deleteTarget?.name || '',
          sku: deleteTarget?.sku || '',
        })}
        confirmLabel={t('products.deleteConfirm')}
      />
    </div>
  )
}
