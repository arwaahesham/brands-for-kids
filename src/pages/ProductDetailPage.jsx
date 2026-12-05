import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Edit3, History, Layers, Minus, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { formatCurrency, formatDateTime, getLowStockThreshold } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import {
  adjustStockAtomic,
  deleteProduct,
  fetchInventoryMovements,
  fetchProductById,
  updateProductDetails,
} from '../services/productsService'
import { ProductForm } from '../components/products/ProductForm'
import { ProductImage } from '../components/products/ProductImage'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { MovementTypeBadge, StockLevelBadge } from '../components/ui/StatusBadge'

export function ProductDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { profile, settings, hasPermission, isAdmin } = useAuth()
  const toast = useToast()
  const { t, language } = useLanguage()
  const currency = settings?.currency || 'EGP'
  const threshold = getLowStockThreshold(settings)

  const [product, setProduct] = useState(null)
  const [movements, setMovements] = useState([])
  const [loading, setLoading] = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [adjustingSizeId, setAdjustingSizeId] = useState(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const [prod, movs] = await Promise.all([
        fetchProductById(id),
        fetchInventoryMovements({ productId: id, limit: 30 }),
      ])
      setProduct(prod)
      setMovements(movs)
    } catch (err) {
      toast.error(t('products.notFoundTitle'), getErrorMessage(err, t))
      navigate('/products')
    } finally {
      setLoading(false)
    }
  }, [id, navigate, toast, t])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleUpdate = async (form, sizes) => {
    try {
      await updateProductDetails(id, form, sizes, profile)
      toast.success(t('products.updatedToastTitle'), t('products.updatedToastDesc'))
      setEditMode(false)
      await loadData()
    } catch (err) {
      toast.error(t('products.updateErrorTitle'), getErrorMessage(err, t))
      throw err
    }
  }

  const handleQuickAdjust = async (sizeRow, delta) => {
    setAdjustingSizeId(sizeRow.id)
    try {
      await adjustStockAtomic({
        productSizeId: sizeRow.id,
        mode: 'add',
        amount: delta,
        movementType: delta > 0 ? 'restock' : 'manual_adjustment',
        notes: delta > 0 ? 'Quick restock from product details' : 'Quick adjustment from product details',
      })
      toast.success(
        t('products.stockUpdatedTitle'),
        `${sizeRow.size_label}: ${delta > 0 ? '+' : ''}${delta}`
      )
      await loadData()
    } catch (err) {
      toast.error(t('products.stockAdjustErrorTitle'), getErrorMessage(err, t))
    } finally {
      setAdjustingSizeId(null)
    }
  }

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteProduct(id)
      toast.success(
        t('products.deletedToastTitle'),
        t('products.deletedToastDesc', { name: product.name })
      )
      navigate('/products')
    } catch (err) {
      toast.error(t('products.deleteErrorTitle'), getErrorMessage(err, t))
      setDeleting(false)
    }
  }

  if (loading) return <LoadingSpinner label={t('products.detailLoading')} />
  if (!product) return null

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/products"
            className="rounded-xl border border-neutral-800 bg-[#1C1C1C] p-2 text-neutral-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
          </Link>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-white">{product.name}</h1>
              <span className="font-mono-code rounded-lg border border-neutral-800 bg-[#1C1C1C] px-2.5 py-0.5 text-xs font-semibold text-[#FFD600]">
                {product.sku}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-neutral-400">
              {t(`categories.${product.category}`) || product.category}
              {product.brand ? ` • ${product.brand}` : ''}
              {product.color ? ` • ${product.color}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {hasPermission('manage_products') && (
            <button
              type="button"
              onClick={() => setEditMode((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-[#1C1C1C] px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-[#FFD600] hover:text-[#FFD600]"
            >
              <Edit3 className="h-4 w-4" />
              {editMode ? t('products.cancelEdit') : t('products.editProduct')}
            </button>
          )}
          {(isAdmin || hasPermission('delete_records')) && (
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20"
            >
              <Trash2 className="h-4 w-4" />
              {t('common.delete')}
            </button>
          )}
        </div>
      </div>

      {editMode ? (
        <ProductForm
          key={product.id}
          initialData={product}
          defaultLowStockThreshold={threshold}
          currency={currency}
          onSubmit={handleUpdate}
          onCancel={() => setEditMode(false)}
          submitLabel={t('common.saveChanges')}
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-3">
            {/* Image + Status */}
            <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
              <div className="aspect-square w-full overflow-hidden rounded-xl border border-neutral-800 bg-[#111111]">
                <ProductImage
                  src={product.image_url}
                  alt={product.name}
                  iconClassName="h-12 w-12"
                />
              </div>
              <div className="mt-4 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-300">
                  <Layers className="h-4 w-4 text-[#FFD600]" />
                  {t('products.multiSizeLabel')} ({product.product_sizes.length})
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    product.is_active
                      ? 'bg-emerald-500/15 text-emerald-400'
                      : 'bg-neutral-800 text-neutral-400'
                  }`}
                >
                  {product.is_active ? t('common.active') : t('common.inactive')}
                </span>
              </div>
            </div>

            {/* Pricing & Sizes */}
            <div className="space-y-6 lg:col-span-2">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
                  <p className="text-xs text-neutral-400">{t('products.sellingPrice')}</p>
                  <p className="mt-1 text-xl font-bold text-[#FFD600] tabular-nums">
                    {formatCurrency(product.selling_price, currency, language)}
                  </p>
                </div>
                <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
                  <p className="text-xs text-neutral-400">{t('products.purchaseCost')}</p>
                  <p className="mt-1 text-xl font-bold text-white tabular-nums">
                    {formatCurrency(product.purchase_price, currency, language)}
                  </p>
                </div>
                <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-4">
                  <p className="text-xs text-neutral-400">{t('products.availableSold')}</p>
                  <p className="mt-1 text-xl font-bold text-white tabular-nums">
                    {product.total_available}{' '}
                    <span className="text-sm font-normal text-neutral-400">
                      / {product.total_sold} {t('common.sold')}
                    </span>
                  </p>
                </div>
              </div>

              {product.description && (
                <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                    {t('products.description')}
                  </h3>
                  <p className="mt-2 whitespace-pre-line text-sm text-neutral-200 leading-relaxed">
                    {product.description}
                  </p>
                </div>
              )}

              {/* Stock Breakdown */}
              <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
                <div className="border-b border-neutral-800 px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-white">{t('products.sizeInventory')}</h3>
                </div>
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                    <tr>
                      <th className="px-5 py-3">{t('products.colSize')}</th>
                      <th className="px-5 py-3">{t('products.colAvailable')}</th>
                      <th className="px-5 py-3">{t('products.colSold')}</th>
                      <th className="px-5 py-3">{t('products.colStatus')}</th>
                      {hasPermission('manage_inventory') && (
                        <th className="px-5 py-3 text-end">{t('products.colQuickAdjust')}</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {product.product_sizes.map((sz) => (
                      <tr key={sz.id}>
                        <td className="px-5 py-3 font-medium text-white">{sz.size_label}</td>
                        <td className="px-5 py-3 font-semibold text-white tabular-nums">
                          {sz.quantity}
                        </td>
                        <td className="px-5 py-3 text-neutral-400 tabular-nums">
                          {sz.sold_quantity}
                        </td>
                        <td className="px-5 py-3">
                          <StockLevelBadge quantity={sz.quantity} threshold={threshold} />
                        </td>
                        {hasPermission('manage_inventory') && (
                          <td className="px-5 py-3 text-end">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={adjustingSizeId === sz.id || sz.quantity <= 0}
                                onClick={() => handleQuickAdjust(sz, -1)}
                                className="rounded-lg border border-neutral-700 bg-[#111111] p-1.5 text-neutral-300 hover:border-orange-500 hover:text-orange-400 disabled:opacity-40"
                                title={t('products.decreaseOne')}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={adjustingSizeId === sz.id}
                                onClick={() => handleQuickAdjust(sz, 1)}
                                className="rounded-lg border border-neutral-700 bg-[#111111] p-1.5 text-neutral-300 hover:border-[#FFD600] hover:text-[#FFD600] disabled:opacity-40"
                                title={t('products.increaseOne')}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Movement History for this product */}
          <div className="overflow-hidden rounded-2xl border border-neutral-800 bg-[#1C1C1C]">
            <div className="flex items-center gap-2 border-b border-neutral-800 px-5 py-4">
              <History className="h-4 w-4 text-[#FFD600]" />
              <h3 className="text-sm font-semibold text-white">{t('products.recentMovements')}</h3>
            </div>
            {movements.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-neutral-400">
                {t('products.noMovements')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead className="border-b border-neutral-800 bg-[#141414] text-xs font-semibold uppercase tracking-wider text-neutral-400">
                    <tr>
                      <th className="px-4 py-3">{t('products.colDate')}</th>
                      <th className="px-4 py-3">{t('products.colSize')}</th>
                      <th className="px-4 py-3">{t('products.colType')}</th>
                      <th className="px-4 py-3">{t('products.colChange')}</th>
                      <th className="px-4 py-3">{t('products.colUser')}</th>
                      <th className="px-4 py-3">{t('products.colNotes')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800/80">
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 text-xs text-neutral-400">
                          {formatDateTime(m.created_at, language)}
                        </td>
                        <td className="px-4 py-3 font-medium text-white">{m.size_label}</td>
                        <td className="px-4 py-3">
                          <MovementTypeBadge type={m.movement_type} />
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <span className="text-neutral-400">{m.previous_quantity}</span>
                          <span className="mx-1.5 text-neutral-600">→</span>
                          <span className="font-semibold text-white">{m.new_quantity}</span>
                          <span
                            className={`ms-2 text-xs font-semibold ${
                              m.quantity_delta >= 0 ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            ({m.quantity_delta >= 0 ? '+' : ''}
                            {m.quantity_delta})
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-neutral-300">{m.user_name}</td>
                        <td className="px-4 py-3 text-xs text-neutral-400">{m.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title={t('products.deleteTitle')}
        message={t('products.deleteDetailMessage', { name: product.name })}
        confirmLabel={t('products.deleteConfirm')}
      />
    </div>
  )
}
