import { useEffect, useState } from 'react'
import { ImagePlus, Layers, Loader2, Plus, Sparkles, Trash2, Upload } from 'lucide-react'
import { COMMON_KIDS_SIZES, PRODUCT_CATEGORIES } from '../../lib/constants'
import { resolveProductImageUrl, uploadProductImage } from '../../services/productsService'
import { getErrorMessage } from '../../lib/supabase'
import { useToast } from '../../context/ToastContext'

export function ProductForm({
  initialData = null,
  defaultLowStockThreshold = 3,
  currency = 'EGP',
  onSubmit,
  onCancel,
  submitLabel = 'Save Product',
}) {
  const toast = useToast()
  const isEditing = Boolean(initialData?.id)

  const [form, setForm] = useState({
    name: initialData?.name || '',
    sku: initialData?.sku || '',
    image_url: initialData?.image_url || '',
    category: initialData?.category || PRODUCT_CATEGORIES[0],
    brand: initialData?.brand || '',
    color: initialData?.color || '',
    purchase_price: initialData?.purchase_price ?? '',
    selling_price: initialData?.selling_price ?? '',
    description: initialData?.description || '',
    product_type: initialData?.product_type || 'multi_size',
    low_stock_threshold: initialData?.low_stock_threshold ?? defaultLowStockThreshold,
    is_active: initialData?.is_active !== false,
    unique_quantity:
      initialData?.product_type === 'unique_item'
        ? initialData?.product_sizes?.[0]?.quantity ?? 1
        : 1,
  })

  const [sizes, setSizes] = useState(() => {
    if (initialData?.product_type === 'multi_size' && initialData?.product_sizes?.length) {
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
      toast.error('Invalid file', 'Please select an image file (JPG, PNG, WebP).')
      e.target.value = ''
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File too large', 'Please upload an image under 5 MB.')
      e.target.value = ''
      return
    }

    setUploadingImage(true)
    try {
      const publicUrl = await uploadProductImage(file)
      updateField('image_url', publicUrl)
      toast.success(
        'Image uploaded',
        isEditing ? 'Click "Save Changes" to save this photo to the product.' : 'Product photo is ready.'
      )
    } catch (err) {
      toast.error('Image upload failed', getErrorMessage(err))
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
      toast.warning('Duplicate size', `Size "${normalized}" is already in the list.`)
      return
    }
    setSizes((prev) => [...prev, { size_label: normalized, quantity: 0 }])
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
    if (!form.name.trim()) next.name = 'Product name is required.'
    if (!form.sku.trim()) next.sku = 'Unique SKU code is required.'
    if (form.purchase_price === '' || Number(form.purchase_price) < 0) {
      next.purchase_price = 'Enter a valid purchase price (0 or higher).'
    }
    if (form.selling_price === '' || Number(form.selling_price) < 0) {
      next.selling_price = 'Enter a valid selling price (0 or higher).'
    }

    if (form.product_type === 'multi_size') {
      if (sizes.length === 0) {
        next.sizes = 'Add at least one size for multi-size products.'
      } else {
        const labels = new Set()
        for (const row of sizes) {
          const lbl = row.size_label.trim()
          if (!lbl) {
            next.sizes = 'All size rows must have a size label.'
            break
          }
          if (labels.has(lbl.toLowerCase())) {
            next.sizes = `Duplicate size "${lbl}" found.`
            break
          }
          labels.add(lbl.toLowerCase())
          if (Number(row.quantity) < 0 || Number.isNaN(Number(row.quantity))) {
            next.sizes = 'Size quantities must be 0 or greater.'
            break
          }
        }
      }
    } else {
      if (Number(form.unique_quantity) < 0 || Number.isNaN(Number(form.unique_quantity))) {
        next.unique_quantity = 'Quantity must be 0 or greater.'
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
      const preparedSizes =
        form.product_type === 'unique_item'
          ? [
              {
                id: initialData?.product_sizes?.[0]?.id,
                size_label: 'Unique',
                quantity: Number(form.unique_quantity || 0),
              },
            ]
          : sizes
      await onSubmit(form, preparedSizes)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Product Type Selector */}
      <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Product Type</h3>
            <p className="text-xs text-neutral-400">
              Choose whether this item has multiple age/size variations or is a one-of-a-kind piece.
            </p>
          </div>
          {isEditing && (
            <span className="rounded-full bg-neutral-800 px-2.5 py-1 text-[11px] font-medium text-neutral-400">
              Locked on edit
            </span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={isEditing}
            onClick={() => updateField('product_type', 'multi_size')}
            className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
              form.product_type === 'multi_size'
                ? 'border-[#FFD600] bg-[#FFD600]/10'
                : 'border-neutral-800 bg-[#111111] hover:border-neutral-700'
            } disabled:cursor-not-allowed disabled:opacity-75`}
          >
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                form.product_type === 'multi_size'
                  ? 'bg-[#FFD600] text-[#111111]'
                  : 'bg-neutral-800 text-neutral-400'
              }`}
            >
              <Layers className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Type A: Multiple Sizes</p>
              <p className="mt-0.5 text-xs text-neutral-400">
                Track independent stock quantities per size (e.g. 2 Years, 3 Years, 4 Years).
              </p>
            </div>
          </button>

          <button
            type="button"
            disabled={isEditing}
            onClick={() => updateField('product_type', 'unique_item')}
            className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
              form.product_type === 'unique_item'
                ? 'border-[#FFD600] bg-[#FFD600]/10'
                : 'border-neutral-800 bg-[#111111] hover:border-neutral-700'
            } disabled:cursor-not-allowed disabled:opacity-75`}
          >
            <div
              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                form.product_type === 'unique_item'
                  ? 'bg-[#FFD600] text-[#111111]'
                  : 'bg-neutral-800 text-neutral-400'
              }`}
            >
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-white">Type B: Unique Individual Item</p>
              <p className="mt-0.5 text-xs text-neutral-400">
                One-of-a-kind piece with its own SKU, quantity, and availability status.
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Main Information + Image */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Image Upload Card */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Product Photo</h3>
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
                  className="absolute right-2 top-2 rounded-lg bg-black/75 p-1.5 text-red-400 hover:bg-black"
                  title="Remove photo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            ) : (
              <div className="flex flex-col items-center p-4 text-center">
                <ImagePlus className="mb-2 h-8 w-8 text-neutral-500" />
                <p className="text-xs font-medium text-neutral-300">
                  {previewError ? 'Could not load image preview' : 'No photo uploaded'}
                </p>
                <p className="mt-1 text-[11px] text-neutral-500">
                  {previewError
                    ? 'Check bucket visibility or image URL'
                    : 'JPG, PNG or WebP up to 5MB'}
                </p>
              </div>
            )}
          </div>
          {isEditing && form.image_url !== (initialData?.image_url || '') && (
            <p className="mt-2 text-center text-[11px] font-medium text-[#FFD600]">
              Unsaved photo change — click &ldquo;{submitLabel}&rdquo; to persist.
            </p>
          )}

          <label className="mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-neutral-700 bg-[#111111] px-4 py-2 text-xs font-semibold text-white transition-colors hover:border-[#FFD600] hover:text-[#FFD600]">
            {uploadingImage ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            <span>{uploadingImage ? 'Uploading...' : 'Upload Image'}</span>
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
              Or paste image URL
            </label>
            <input
              type="url"
              value={form.image_url}
              onChange={(e) => updateField('image_url', e.target.value)}
              placeholder="https://..."
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-xs text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>
        </div>

        {/* Core Product Fields */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 lg:col-span-2">
          <h3 className="mb-4 text-sm font-semibold text-white">Product Details</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Product Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => updateField('name', e.target.value)}
                placeholder="e.g. Floral Cotton Girls Set"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.name && <p className="mt-1 text-xs text-red-400">{errors.name}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Unique SKU / Product Code <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={form.sku}
                onChange={(e) => updateField('sku', e.target.value.toUpperCase())}
                placeholder="e.g. BF001"
                className="font-mono-code w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm uppercase text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.sku && <p className="mt-1 text-xs text-red-400">{errors.sku}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">Category</label>
              <select
                value={form.category}
                onChange={(e) => updateField('category', e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">Brand</label>
              <input
                type="text"
                value={form.brand}
                onChange={(e) => updateField('brand', e.target.value)}
                placeholder="e.g. Carter's, Zara Kids"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">Color</label>
              <input
                type="text"
                value={form.color}
                onChange={(e) => updateField('color', e.target.value)}
                placeholder="e.g. Yellow, Navy Blue"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Purchase Price ({currency}) <span className="text-red-400">*</span>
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
                Selling Price ({currency}) <span className="text-red-400">*</span>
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
                Low Stock Alert Threshold
              </label>
              <input
                type="number"
                min="0"
                value={form.low_stock_threshold}
                onChange={(e) => updateField('low_stock_threshold', e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              />
            </div>

            <div className="flex items-end">
              <label className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5">
                <span className="text-xs font-medium text-neutral-300">
                  Available / Active Listing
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
                Description
              </label>
              <textarea
                rows={3}
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
                placeholder="Fabric, age fit notes, measurements, or Facebook post details..."
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stock Section: Conditional on Product Type */}
      {form.product_type === 'multi_size' ? (
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Sizes &amp; Stock Quantities</h3>
              <p className="text-xs text-neutral-400">
                Add each available size and its stock quantity. Click quick-add pills below or enter custom sizes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => addSizeRow('')}
              className="inline-flex items-center gap-1.5 rounded-xl border border-neutral-700 bg-[#111111] px-3 py-1.5 text-xs font-semibold text-[#FFD600] hover:border-[#FFD600]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Custom Size
            </button>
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
                  <label className="mb-1 block text-[11px] text-neutral-500 sm:hidden">
                    Size Label
                  </label>
                  <input
                    type="text"
                    value={row.size_label}
                    onChange={(e) => updateSizeRow(index, 'size_label', e.target.value)}
                    placeholder="e.g. 2 Years"
                    className="w-full rounded-lg border border-neutral-800 bg-[#1C1C1C] px-3 py-2 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                  />
                </div>
                <div className="w-full sm:w-40">
                  <label className="mb-1 block text-[11px] text-neutral-500 sm:hidden">
                    Quantity
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={row.quantity}
                    onChange={(e) => updateSizeRow(index, 'quantity', e.target.value)}
                    placeholder="Qty"
                    className="w-full rounded-lg border border-neutral-800 bg-[#1C1C1C] px-3 py-2 text-sm text-white tabular-nums outline-none focus:border-[#FFD600]"
                  />
                </div>
                {!row.id && (
                  <button
                    type="button"
                    onClick={() => removeSizeRow(index)}
                    className="self-end rounded-lg p-2 text-neutral-500 transition-colors hover:bg-red-500/10 hover:text-red-400 sm:self-center"
                    aria-label="Remove size"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <h3 className="text-sm font-semibold text-white">Unique Item Stock &amp; Availability</h3>
          <p className="mt-0.5 text-xs text-neutral-400">
            One-of-a-kind items do not require multiple sizes.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Available Quantity
              </label>
              <input
                type="number"
                min="0"
                value={form.unique_quantity}
                onChange={(e) => updateField('unique_quantity', e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white tabular-nums outline-none focus:border-[#FFD600]"
              />
              {errors.unique_quantity && (
                <p className="mt-1 text-xs text-red-400">{errors.unique_quantity}</p>
              )}
            </div>
            <div className="flex items-end">
              <div className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-4 py-2.5">
                <p className="text-[11px] text-neutral-400">Availability Status</p>
                <p
                  className={`mt-0.5 text-sm font-semibold ${
                    form.is_active && Number(form.unique_quantity) > 0
                      ? 'text-emerald-400'
                      : 'text-red-400'
                  }`}
                >
                  {form.is_active && Number(form.unique_quantity) > 0
                    ? 'Available for Sale'
                    : 'Unavailable / Sold Out'}
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-neutral-700 bg-[#1C1C1C] px-5 py-2.5 text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-800"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={submitting || uploadingImage}
          className="inline-flex items-center gap-2 rounded-xl bg-[#FFD600] px-6 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:opacity-50"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {submitLabel}
        </button>
      </div>
    </form>
  )
}

