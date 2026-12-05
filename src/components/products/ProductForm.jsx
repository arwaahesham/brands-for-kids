import { useEffect, useState } from 'react'
import { ImagePlus, Loader2, Plus, Trash2, Upload } from 'lucide-react'
import {
  COMMON_KIDS_SIZES,
  DEFAULT_LOW_STOCK_THRESHOLD,
  PRODUCT_CATEGORIES,
} from '../../lib/constants'
import { resolveProductImageUrl, uploadProductImage } from '../../services/productsService'
import { getErrorMessage } from '../../lib/supabase'
import { useToast } from '../../context/ToastContext'
import { useLanguage } from '../../context/LanguageContext'

export function ProductForm({
  initialData = null,
  defaultLowStockThreshold = DEFAULT_LOW_STOCK_THRESHOLD,
  currency = 'EGP',
  onSubmit,
  onCancel,
  submitLabel,
}) {
  const toast = useToast()
  const { t } = useLanguage()
  const isEditing = Boolean(initialData?.id)
  const resolvedSubmitLabel = submitLabel || t('common.save')

  const [form, setForm] = useState({
    name: initialData?.name || '',
    sku: initialData?.sku || '',
    image_url: initialData?.image_url || '',
    category:
      initialData?.category && PRODUCT_CATEGORIES.includes(initialData.category)
        ? initialData.category
        : PRODUCT_CATEGORIES[0],
    brand: initialData?.brand || '',
    color: initialData?.color || '',
    purchase_price: initialData?.purchase_price ?? '',
    selling_price: initialData?.selling_price ?? '',
    description: initialData?.description || '',
    low_stock_threshold: initialData?.low_stock_threshold ?? defaultLowStockThreshold,
    is_active: initialData?.is_active !== false,
  })

  const [sizes, setSizes] = useState(() => {
    if (initialData?.product_sizes?.length) {
      return initialData.product_sizes.map((s) => ({
        id: s.id,
        size_label: s.size_label,
        quantity: s.quantity,
      }))
    }
    return [
      { size_label: '2 Years', quantity: 0 },
      { size_label: '3 Years', quantity: 0 },
      { size_label: '4 Years', quantity: 0 },
    ]
  })

  const [errors, setErrors] = useState({})
  const [uploadingImage, setUploadingImage] = useState(false)
  const [previewError, setPreviewError] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [bulkStock, setBulkStock] = useState('')
  const [initialStock, setInitialStock] = useState('')

  const totalStock = sizes.reduce((sum, r) => sum + Math.max(0, Number(r.quantity || 0)), 0)

  const handleInitialStockChange = (val) => {
    setInitialStock(val)
    if (val === '' || Number.isNaN(Number(val))) return
    const qty = Math.max(0, Math.trunc(Number(val)))
    setSizes((prev) => prev.map((row) => ({ ...row, quantity: qty })))
    if (errors.sizes) setErrors((prev) => ({ ...prev, sizes: '' }))
  }

  const applyBulkStock = () => {
    if (bulkStock === '' || Number.isNaN(Number(bulkStock))) return
    const qty = Math.max(0, Math.trunc(Number(bulkStock)))
    setSizes((prev) => prev.map((row) => ({ ...row, quantity: qty })))
    if (errors.sizes) setErrors((prev) => ({ ...prev, sizes: '' }))
  }

  useEffect(() => {
    if (!initialData) return
    setForm((prev) => ({
      ...prev,
      image_url: initialData.image_url || '',
    }))
    setPreviewError(false)
  }, [initialData?.id, initialData?.image_url])

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (key === 'image_url') setPreviewError(false)
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: '' }))
  }

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast.error(t('products.form.invalidImageTypeTitle'), t('products.form.invalidImageTypeDesc'))
      e.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(t('products.form.fileTooLargeTitle'), t('products.form.fileTooLargeDesc'))
      e.target.value = ''
      return
    }

    setUploadingImage(true)
    try {
      const publicUrl = await uploadProductImage(file)
      updateField('image_url', publicUrl)
      toast.success(
        t('products.form.imageUploadedTitle'),
        isEditing ? t('products.form.imageUploadedEditDesc') : t('products.form.imageUploadedNewDesc')
      )
    } catch (err) {
      toast.error(t('products.form.imageUploadFailedTitle'), getErrorMessage(err, t))
    } finally {
      setUploadingImage(false)
      e.target.value = ''
    }
  }

  const addSizeRow = (label = '') => {
    const normalized = label.trim()
    if (
      normalized &&
      sizes.some((s) => s.size_label.trim().toLowerCase() === normalized.toLowerCase())
    ) {
      toast.warning(
        t('products.form.duplicateSizeTitle'),
        t('products.form.duplicateSizeDesc', { size: normalized })
      )
      return
    }
    const defaultQty =
      !isEditing && initialStock !== '' && !Number.isNaN(Number(initialStock))
        ? Math.max(0, Math.trunc(Number(initialStock)))
        : 0
    setSizes((prev) => [...prev, { size_label: normalized, quantity: defaultQty }])
    if (errors.sizes) setErrors((prev) => ({ ...prev, sizes: '' }))
  }

  const updateSizeRow = (index, field, value) => {
    setSizes((prev) => prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)))
    if (errors.sizes) setErrors((prev) => ({ ...prev, sizes: '' }))
  }

  const removeSizeRow = (index) => {
    setSizes((prev) => prev.filter((_, idx) => idx !== index))
  }

  const validate = () => {
    const next = {}
    if (!form.name.trim()) next.name = t('products.form.errNameRequired')
    if (!form.sku.trim()) next.sku = t('products.form.errSkuRequired')
    if (form.purchase_price === '' || Number(form.purchase_price) < 0) {
      next.purchase_price = t('products.form.errPurchasePrice')
    }
    if (form.selling_price === '' || Number(form.selling_price) < 0) {
      next.selling_price = t('products.form.errSellingPrice')
    }

    if (sizes.length === 0) {
      next.sizes = t('products.form.errNoSizes')
    } else {
      const labels = new Set()
      for (const row of sizes) {
        const lbl = row.size_label.trim()
        if (!lbl) {
          next.sizes = t('products.form.errSizeLabelRequired')
          break
        }
        if (labels.has(lbl.toLowerCase())) {
          next.sizes = t('products.form.errDuplicateSize', { size: lbl })
          break
        }
        labels.add(lbl.toLowerCase())
        if (Number(row.quantity) < 0 || Number.isNaN(Number(row.quantity))) {
          next.sizes = t('products.form.errSizeQty')
          break
        }
      }
    }

    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!validate()) return

    setSubmitting(true)
    try {
      await onSubmit(form, sizes)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Main Information + Image */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Image Upload Card */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">{t('products.form.photoTitle')}</h3>
          <div className="relative flex aspect-square w-full flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed border-neutral-700 bg-[#111111]">
            {form.image_url && !previewError ? (
              <>
                <img
                  src={resolveProductImageUrl(form.image_url)}
                  alt={form.name || 'Product preview'}
                  onError={() => setPreviewError(true)}
                  className="h-full w-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => updateField('image_url', '')}
                  className="absolute end-2 top-2 rounded-lg bg-black/75 p-1.5 text-red-400 hover:bg-black"
                  title={t('products.form.removePhoto')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center p-4 text-center">
                <ImagePlus className="mb-2 h-8 w-8 text-neutral-500" />
                <p className="text-xs font-medium text-neutral-300">
                  {previewError ? t('products.form.previewFailed') : t('products.form.noPhoto')}
                </p>
                <p className="mt-1 text-[11px] text-neutral-500">
                  {previewError ? t('products.form.photoHintUrl') : t('products.form.photoHintSize')}
                </p>
              </div>
            )}
          </div>
          {isEditing && form.image_url !== (initialData?.image_url || '') && (
            <p className="mt-2 text-center text-[11px] font-medium text-[#FFD600]">
              {t('products.form.unsavedPhoto', { label: resolvedSubmitLabel })}
            </p>
          )}

          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-neutral-700 bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#FFD600] hover:text-[#FFD600]">
            {uploadingImage ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            <span>{uploadingImage ? t('products.form.uploading') : t('products.form.uploadImage')}</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleImageFileChange}
              disabled={uploadingImage}
              className="hidden"
            />
          </label>

          <div className="mt-3">
            <label className="mb-1 block text-[11px] font-medium text-neutral-400">
              {t('products.form.orPasteUrl')}
            </label>
            <input
              type="url"
              dir="ltr"
              value={form.image_url}
              onChange={(e) => updateField('image_url', e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>
        </div>

        {/* Core Product Fields */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 lg:col-span-2">
          <h3 className="mb-4 text-sm font-semibold text-white">{t('products.form.detailsTitle')}</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.productName')} <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder={t('products.form.productNamePlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.name && <p className="mt-1 text-xs text-red-400">{errors.name}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.skuLabel')} <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                dir="ltr"
                value={form.sku}
                onChange={(e) => updateField('sku', e.target.value.toUpperCase())}
                placeholder={t('products.form.skuPlaceholder')}
                className="font-mono-code w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm uppercase text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.sku && <p className="mt-1 text-xs text-red-400">{errors.sku}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.categoryLabel')}
              </label>
              <select
                value={form.category}
                onChange={(e) => updateField('category', e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {t(`categories.${cat}`) || cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.brandLabel')}
              </label>
              <input
                type="text"
                value={form.brand}
                onChange={(e) => updateField('brand', e.target.value)}
                placeholder={t('products.form.brandPlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.colorLabel')}
              </label>
              <input
                type="text"
                value={form.color}
                onChange={(e) => updateField('color', e.target.value)}
                placeholder={t('products.form.colorPlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.purchasePriceLabel', { currency })} <span className="text-red-400">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.purchase_price}
                onChange={(e) => updateField('purchase_price', e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.purchase_price && (
                <p className="mt-1 text-xs text-red-400">{errors.purchase_price}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.sellingPriceLabel', { currency })} <span className="text-red-400">*</span>
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.selling_price}
                onChange={(e) => updateField('selling_price', e.target.value)}
                placeholder="0.00"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.selling_price && (
                <p className="mt-1 text-xs text-red-400">{errors.selling_price}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.lowStockThresholdLabel')}
              </label>
              <input
                type="number"
                min="0"
                value={form.low_stock_threshold}
                onChange={(e) => updateField('low_stock_threshold', e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
              <p className="mt-1 text-[11px] text-neutral-500">
                {t('products.form.lowStockThresholdHint', { threshold: defaultLowStockThreshold })}
              </p>
            </div>

            {!isEditing && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('products.form.initialStockLabel')}
                </label>
                <input
                  type="number"
                  min="0"
                  value={initialStock}
                  onChange={(e) => handleInitialStockChange(e.target.value)}
                  placeholder={t('products.form.initialStockPlaceholder')}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 tabular-nums outline-none focus:border-[#FFD600]"
                />
                <p className="mt-1 text-[11px] text-neutral-500">
                  {t('products.form.initialStockHint', { total: totalStock })}
                </p>
              </div>
            )}

            <div className={`flex items-start ${isEditing ? 'pt-5' : 'sm:col-span-2'}`}>
              <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5">
                <span className="text-xs font-medium text-neutral-300">
                  {t('products.form.activeListingLabel')}
                </span>
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => updateField('is_active', e.target.checked)}
                  className="h-4 w-4 accent-[#FFD600]"
                />
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('products.form.descriptionLabel')}
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder={t('products.form.descriptionPlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Multi-Size Stock Section */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-sm font-semibold text-white">{t('products.form.sizesTitle')}</h3>
              <span className="rounded-full border border-[#FFD600]/30 bg-[#FFD600]/10 px-2.5 py-0.5 text-xs font-semibold text-[#FFD600] tabular-nums">
                {t('products.form.totalStockLabel')} {totalStock} {t('common.pcs')}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-neutral-400">{t('products.form.sizesSubtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                value={bulkStock}
                onChange={(e) => setBulkStock(e.target.value)}
                placeholder={t('products.form.applyAllStockPlaceholder')}
                className="w-24 rounded-xl border border-neutral-800 bg-[#111111] px-2.5 py-1.5 text-xs text-white placeholder-neutral-500 tabular-nums outline-none focus:border-[#FFD600]"
              />
              <button
                type="button"
                onClick={applyBulkStock}
                className="rounded-xl border border-neutral-700 bg-[#111111] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition-colors hover:border-[#FFD600] hover:text-[#FFD600]"
              >
                {t('products.form.applyAllStockBtn')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => addSizeRow('')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-[#111111] px-3 py-1.5 text-xs font-semibold text-[#FFD600] hover:border-[#FFD600]"
            >
              <Plus className="h-3.5 w-3.5" />
              {t('products.form.addCustomSize')}
            </button>
          </div>
        </div>

        {/* Quick-add Size Chips */}
        <div className="mb-4 flex flex-wrap gap-1.5">
          {COMMON_KIDS_SIZES.map((sz) => {
            const exists = sizes.some(
              (r) => r.size_label.trim().toLowerCase() === sz.toLowerCase()
            )
            return (
              <button
                key={sz}
                type="button"
                disabled={exists}
                onClick={() => addSizeRow(sz)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  exists
                    ? 'border-[#FFD600]/30 bg-[#FFD600]/10 text-[#FFD600] opacity-55 cursor-default'
                    : 'border-neutral-800 bg-[#111111] text-neutral-300 hover:border-neutral-600 hover:text-white'
                }`}
              >
                + {sz}
              </button>
            )
          })}
        </div>

        {errors.sizes && <p className="mb-3 text-xs font-medium text-red-400">{errors.sizes}</p>}

        <div className="space-y-2.5">
          {sizes.map((row, index) => (
            <div
              key={row.id || `new-${index}`}
              className="flex flex-col gap-2 rounded-xl border border-neutral-800 bg-[#111111] p-3 sm:flex-row sm:items-center"
            >
              <div className="flex-1">
                <label className="mb-1 block text-[11px] font-medium text-neutral-400">
                  {t('products.colSize')}
                </label>
                <input
                  type="text"
                  value={row.size_label}
                  onChange={(e) => updateSizeRow(index, 'size_label', e.target.value)}
                  placeholder={t('products.form.sizeLabelPlaceholder')}
                  className="w-full rounded-lg border border-neutral-800 bg-[#1C1C1C] px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
              </div>
              <div className="w-full sm:w-44">
                <label className="mb-1 block text-[11px] font-medium text-neutral-400">
                  {t('products.form.stockQtyLabel')}
                </label>
                <input
                  type="number"
                  min="0"
                  value={row.quantity}
                  onChange={(e) => updateSizeRow(index, 'quantity', e.target.value)}
                  placeholder={t('products.form.qtyPlaceholder')}
                  className="w-full rounded-lg border border-neutral-800 bg-[#1C1C1C] px-3 py-2 text-sm text-white tabular-nums outline-none focus:border-[#FFD600]"
                />
              </div>
              {!row.id && (
                <button
                  type="button"
                  onClick={() => removeSizeRow(index)}
                  className="self-end rounded-lg p-2 text-red-400/70 transition-colors hover:bg-red-500/15 hover:text-red-400 sm:mt-5"
                  aria-label={t('products.form.removeSize')}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-neutral-700 bg-[#1C1C1C] px-5 py-2.5 text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-800"
          >
            {t('common.cancel')}
          </button>
        )}
        <button
          type="submit"
          disabled={submitting || uploadingImage}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-6 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {resolvedSubmitLabel}
        </button>
      </div>
    </form>
  )
}
