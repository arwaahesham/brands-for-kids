import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Eye,
  Filter,
  Layers,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { formatCurrency } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { deleteProduct, fetchProductsWithSizes } from '../services/productsService'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { Pagination } from '../components/ui/Pagination'
import { StockLevelBadge } from '../components/ui/StatusBadge'

const PAGE_SIZE = 12

export function ProductsPage() {
  const { settings, hasPermission, isAdmin } = useAuth()
  const toast = useToast()
  const currency = settings?.currency || 'EGP'

  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [colorFilter, setColorFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [page, setPage] = useState(1)

  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const loadProducts = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchProductsWithSizes()
      setProducts(data)
    } catch (err) {
      toast.error('Failed to load products', getErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [toast])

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
      if (typeFilter !== 'all' && p.product_type !== typeFilter) return false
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
  }, [products, search, categoryFilter, colorFilter, typeFilter, sortBy])

  const pagedProducts = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE
    return filteredProducts.slice(start, start + PAGE_SIZE)
  }, [filteredProducts, page])

  useEffect(() => {
    setPage(1)
  }, [search, categoryFilter, colorFilter, typeFilter, sortBy])

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteProduct(deleteTarget.id)
      toast.success('Product deleted', `${deleteTarget.name} was removed.`)
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      toast.error('Cannot delete product', getErrorMessage(err))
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
          <h1 className="text-2xl font-bold tracking-tight text-white">Products Catalog</h1>
          <p className="mt-1 text-sm text-neutral-400">
            Manage multi-size clothing lines and unique one-of-a-kind items.
          </p>
        </div>
        {hasPermission('manage_products') && (
          <Link
            to="/products/add"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000]"
          >
            <Plus className="h-4 w-4" />
            Add New Product
          </Link>
        )}
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name, SKU, or brand..."
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2 pl-10 pr-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={colorFilter}
            onChange={(e) => setColorFilter(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
          >
            <option value="all">All Colors</option>
            {colors.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
          >
            <option value="all">All Types</option>
            <option value="multi_size">Multiple Sizes</option>
            <option value="unique_item">Unique Items</option>
          </select>

          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 shrink-0 text-neutral-500" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white outline-none focus:border-[#FFD600]"
            >
              <option value="newest">Newest First</option>
              <option value="name_asc">Name (A-Z)</option>
              <option value="price_asc">Price (Low-High)</option>
              <option value="price_desc">Price (High-Low)</option>
              <option value="stock_asc">Stock (Low-High)</option>
              <option value="stock_desc">Stock (High-Low)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Products Table */}
      {loading ? (
        <LoadingSpinner label="Loading products..." />
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No products found"
          description={
            products.length === 0
              ? 'Start by adding your first multi-size clothing line or unique item.'
              : 'No products match your current search or filters.'
          }
          action={
            products.length === 0 && hasPermission('manage_products') ? (
              <Link
                to="/products/add"
                className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-4 py-2.5 text-sm font-bold text-[#111111]"
              >
                <Plus className="h-4 w-4" />
                Add First Product
              </Link>
            ) : null
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                <tr>
                  <th className="px-4 py-3.5">Product</th>
                  <th className="px-4 py-3.5">SKU</th>
                  <th className="px-4 py-3.5">Type &amp; Sizes</th>
                  <th className="px-4 py-3.5">Price</th>
                  <th className="px-4 py-3.5">Available Stock</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800/80">
                {pagedProducts.map((product) => (
                  <tr key={product.id} className="transition-colors hover:bg-neutral-800/35">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-neutral-800 bg-[#111111]">
                          {product.image_url ? (
                            <img
                              src={product.image_url}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-neutral-600">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/products/${product.id}`}
                            className="font-semibold text-white hover:text-[#FFD600] transition-colors line-clamp-1"
                          >
                            {product.name}
                          </Link>
                          <p className="mt-0.5 text-xs text-neutral-400">
                            {product.category}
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
                      {product.product_type === 'multi_size' ? (
                        <div className="space-y-1.5">
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-neutral-300">
                            <Layers className="h-3.5 w-3.5 text-[#FFD600]" />
                            Multi-Size ({product.product_sizes.length})
                          </span>
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {product.product_sizes.map((sz) => (
                              <span
                                key={sz.id}
                                className={`rounded-md px-1.5 py-0.5 text-[11px] tabular-nums border ${
                                  sz.quantity === 0
                                    ? 'border-red-500/30 bg-red-500/10 text-red-400'
                                    : sz.quantity <= product.low_stock_threshold
                                      ? 'border-orange-500/30 bg-orange-500/10 text-orange-300'
                                      : 'border-neutral-700 bg-[#111111] text-neutral-300'
                                }`}
                              >
                                {sz.size_label}: {sz.quantity}
                              </span>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFD600]/30 bg-[#FFD600]/10 px-2.5 py-0.5 text-xs font-medium text-[#FFD600]">
                          <Sparkles className="h-3 w-3" />
                          Unique Item
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 tabular-nums">
                      <p className="font-semibold text-white">
                        {formatCurrency(product.selling_price, currency)}
                      </p>
                      <p className="text-xs text-neutral-500">
                        Cost: {formatCurrency(product.purchase_price, currency)}
                      </p>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <StockLevelBadge
                          quantity={product.total_available}
                          threshold={product.low_stock_threshold}
                        />
                        {product.total_sold > 0 && (
                          <span className="text-[11px] text-neutral-400 tabular-nums">
                            {product.total_sold} sold
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Link
                          to={`/products/${product.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-[#111111] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-colors hover:border-[#FFD600] hover:text-[#FFD600]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          View / Edit
                        </Link>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(product)}
                            className="rounded-lg border border-neutral-800 bg-[#111111] p-1.5 text-neutral-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                            title="Delete product"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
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
        title="Delete Product"
        message={`Are you sure you want to delete "${deleteTarget?.name}" (${deleteTarget?.sku})? Existing orders will retain their item snapshot, but the product and its size records will be permanently removed.`}
        confirmLabel="Delete Product"
      />
    </div>
  )
}

