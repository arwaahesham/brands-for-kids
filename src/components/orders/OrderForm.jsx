import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Loader2,
  Minus,
  Package,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { ORDER_STATUSES, formatCurrency } from '../../lib/constants'
import { fetchProductsWithSizes } from '../../services/productsService'
import { fetchStaffProfiles } from '../../services/ordersService'
import { findCustomerByPhone } from '../../services/customersService'
import { useToast } from '../../context/ToastContext'
import { getErrorMessage } from '../../lib/supabase'

export function OrderForm({
  initialOrder = null,
  prefillCustomer = null,
  currentUserId = null,
  defaultShippingFee = 60,
  currency = 'EGP',
  onSubmit,
  onCancel,
  submitLabel = 'Create Order',
}) {
  const toast = useToast()
  const isEditing = Boolean(initialOrder?.id)

  const [products, setProducts] = useState([])
  const [staff, setStaff] = useState([])
  const [loadingCatalog, setLoadingCatalog] = useState(true)

  const [customerName, setCustomerName] = useState(
    initialOrder?.customer_name || prefillCustomer?.name || ''
  )
  const [customerPhone, setCustomerPhone] = useState(
    initialOrder?.customer_phone || prefillCustomer?.phone || ''
  )
  const [customerWhatsapp, setCustomerWhatsapp] = useState(
    initialOrder?.customer_whatsapp || prefillCustomer?.whatsapp || ''
  )
  const [customerAddress, setCustomerAddress] = useState(
    initialOrder?.customer_address || prefillCustomer?.address || ''
  )
  const [customerCity, setCustomerCity] = useState(
    initialOrder?.customer_city || prefillCustomer?.city || ''
  )
  const [matchedCustomer, setMatchedCustomer] = useState(prefillCustomer || null)

  const [status, setStatus] = useState(initialOrder?.status || 'new')
  const [shippingFee, setShippingFee] = useState(
    initialOrder?.shipping_fee ?? defaultShippingFee
  )
  const [discount, setDiscount] = useState(initialOrder?.discount ?? 0)
  const [notes, setNotes] = useState(initialOrder?.notes || '')
  const [assignedModeratorId, setAssignedModeratorId] = useState(
    initialOrder?.assigned_moderator_id || currentUserId || ''
  )

  const [items, setItems] = useState(() => {
    if (initialOrder?.order_items?.length) {
      return initialOrder.order_items.map((oi) => ({
        product_id: oi.product_id,
        product_size_id: oi.product_size_id,
        product_name: oi.product_name,
        sku: oi.sku,
        size_label: oi.size_label,
        quantity: oi.quantity,
        unit_price: Number(oi.unit_price),
      }))
    }
    return []
  })

  const [productSearch, setProductSearch] = useState('')
  const [selectedSizeByProduct, setSelectedSizeByProduct] = useState({})
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([fetchProductsWithSizes(), fetchStaffProfiles()])
      .then(([prods, staffList]) => {
        if (!active) return
        setProducts(prods.filter((p) => p.is_active !== false))
        setStaff(staffList)
      })
      .catch((err) => {
        toast.error('Failed to load catalog', getErrorMessage(err))
      })
      .finally(() => {
        if (active) setLoadingCatalog(false)
      })
    return () => {
      active = false
    }
  }, [toast])

  // Map product_size_id -> available stock (including current order's deducted quantity when editing!)
  const availableStockMap = useMemo(() => {
    const map = new Map()
    for (const p of products) {
      for (const sz of p.product_sizes || []) {
        map.set(sz.id, sz.quantity)
      }
    }
    if (isEditing && initialOrder?.stock_deducted) {
      for (const oi of initialOrder.order_items || []) {
        if (oi.product_size_id && map.has(oi.product_size_id)) {
          map.set(oi.product_size_id, map.get(oi.product_size_id) + oi.quantity)
        }
      }
    }
    return map
  }, [products, isEditing, initialOrder])

  const handlePhoneBlur = async () => {
    const phone = customerPhone.trim()
    if (!phone || isEditing) return
    try {
      const existing = await findCustomerByPhone(phone)
      if (existing) {
        setMatchedCustomer(existing)
        if (!customerName.trim()) setCustomerName(existing.name || '')
        if (!customerWhatsapp.trim()) setCustomerWhatsapp(existing.whatsapp || '')
        if (!customerAddress.trim()) setCustomerAddress(existing.address || '')
        if (!customerCity.trim()) setCustomerCity(existing.city || '')
      } else {
        setMatchedCustomer(null)
      }
    } catch {
      // silent lookup
    }
  }

  const applyMatchedCustomer = (cust) => {
    setCustomerName(cust.name || '')
    setCustomerWhatsapp(cust.whatsapp || '')
    setCustomerAddress(cust.address || '')
    setCustomerCity(cust.city || '')
    toast.info('Customer details applied', `Loaded profile for ${cust.name}`)
  }

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    const list = q
      ? products.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            (p.category || '').toLowerCase().includes(q)
        )
      : products
    return list.slice(0, 12)
  }, [products, productSearch])

  const addProductItem = (product) => {
    const sizes = product.product_sizes || []
    if (sizes.length === 0) return

    const chosenSizeId =
      product.product_type === 'unique_item'
        ? sizes[0].id
        : selectedSizeByProduct[product.id] || sizes.find((s) => (availableStockMap.get(s.id) ?? 0) > 0)?.id || sizes[0].id

    const sizeObj = sizes.find((s) => s.id === chosenSizeId)
    if (!sizeObj) return

    const maxAvail = availableStockMap.get(sizeObj.id) ?? 0
    const existingIdx = items.findIndex((i) => i.product_size_id === sizeObj.id)
    const currentInCart = existingIdx >= 0 ? items[existingIdx].quantity : 0

    if (currentInCart + 1 > maxAvail) {
      toast.warning(
        'Insufficient stock',
        `Only ${maxAvail} piece(s) available for ${product.name} (${sizeObj.size_label}).`
      )
      return
    }

    if (existingIdx >= 0) {
      setItems((prev) =>
        prev.map((row, idx) =>
          idx === existingIdx ? { ...row, quantity: row.quantity + 1 } : row
        )
      )
    } else {
      setItems((prev) => [
        ...prev,
        {
          product_id: product.id,
          product_size_id: sizeObj.id,
          product_name: product.name,
          sku: product.sku,
          size_label: sizeObj.size_label,
          quantity: 1,
          unit_price: Number(product.selling_price || 0),
        },
      ])
    }
    if (errors.items) setErrors((prev) => ({ ...prev, items: '' }))
  }

  const updateItemQuantity = (idx, nextQty) => {
    const row = items[idx]
    const maxAvail = availableStockMap.get(row.product_size_id) ?? 9999
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((_, i) => i !== idx))
      return
    }
    if (nextQty > maxAvail && status !== 'cancelled') {
      toast.warning(
        'Stock limit reached',
        `Only ${maxAvail} available for ${row.product_name} (${row.size_label}).`
      )
      return
    }
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: nextQty } : r)))
  }

  const updateItemPrice = (idx, nextPrice) => {
    const val = Math.max(0, Number(nextPrice || 0))
    setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_price: val } : r)))
  }

  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + Number(i.quantity) * Number(i.unit_price), 0),
    [items]
  )
  const finalTotal = Math.max(0, subtotal + Number(shippingFee || 0) - Number(discount || 0))

  const validate = () => {
    const next = {}
    if (!customerName.trim()) next.customer_name = 'Customer name is required.'
    if (!customerPhone.trim()) next.customer_phone = 'Phone number is required.'
    if (!customerAddress.trim()) next.customer_address = 'Delivery address is required.'
    if (items.length === 0) next.items = 'Add at least one product to the order.'
    for (const item of items) {
      const avail = availableStockMap.get(item.product_size_id)
      if (avail !== undefined && status !== 'cancelled' && item.quantity > avail) {
        next.items = `Quantity for ${item.product_name} (${item.size_label}) exceeds available stock (${avail}).`
        break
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
      await onSubmit({
        customer_name: customerName.trim(),
        customer_phone: customerPhone.trim(),
        customer_whatsapp: customerWhatsapp.trim(),
        customer_address: customerAddress.trim(),
        customer_city: customerCity.trim(),
        status,
        shipping_fee: Number(shippingFee || 0),
        discount: Number(discount || 0),
        notes: notes.trim(),
        assigned_moderator_id: assignedModeratorId || null,
        items,
      })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-12">
      {/* Left 7 cols: Customer Info + Product Picker */}
      <div className="space-y-6 lg:col-span-7">
        {/* Customer Details */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Customer Information</h3>
            {matchedCustomer && (
              <button
                type="button"
                onClick={() => applyMatchedCustomer(matchedCustomer)}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Matched: {matchedCustomer.name} (Click to fill)
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Phone Number <span className="text-red-400">*</span>
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => {
                  setCustomerPhone(e.target.value)
                  if (errors.customer_phone) setErrors((p) => ({ ...p, customer_phone: '' }))
                }}
                onBlur={handlePhoneBlur}
                placeholder="e.g. 01012345678"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.customer_phone && (
                <p className="mt-1 text-xs text-red-400">{errors.customer_phone}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Customer Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value)
                  if (errors.customer_name) setErrors((p) => ({ ...p, customer_name: '' }))
                }}
                placeholder="Facebook customer full name"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.customer_name && (
                <p className="mt-1 text-xs text-red-400">{errors.customer_name}</p>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                WhatsApp Number (Optional)
              </label>
              <input
                type="tel"
                value={customerWhatsapp}
                onChange={(e) => setCustomerWhatsapp(e.target.value)}
                placeholder="Same as phone or alternate"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                City / Governorate
              </label>
              <input
                type="text"
                value={customerCity}
                onChange={(e) => setCustomerCity(e.target.value)}
                placeholder="e.g. Cairo, Giza, Alexandria"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Full Delivery Address <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => {
                  setCustomerAddress(e.target.value)
                  if (errors.customer_address) setErrors((p) => ({ ...p, customer_address: '' }))
                }}
                placeholder="Street, building, floor, apartment, landmark"
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.customer_address && (
                <p className="mt-1 text-xs text-red-400">{errors.customer_address}</p>
              )}
            </div>
          </div>
        </div>

        {/* Product & Size Picker */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">Add Products to Order</h3>
            <span className="text-xs text-neutral-400">Search by name or SKU</span>
          </div>

          <div className="relative mb-4">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder="Type product name or SKU (e.g. BF001)..."
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 pl-10 pr-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>

          {loadingCatalog ? (
            <div className="flex items-center justify-center py-8 text-xs text-neutral-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#FFD600]" />
              Loading available products...
            </div>
          ) : filteredProducts.length === 0 ? (
            <p className="py-6 text-center text-xs text-neutral-400">No matching active products.</p>
          ) : (
            <div className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
              {filteredProducts.map((product) => {
                const sizes = product.product_sizes || []
                const selectedSizeId =
                  product.product_type === 'unique_item'
                    ? sizes[0]?.id
                    : selectedSizeByProduct[product.id] ||
                      sizes.find((s) => (availableStockMap.get(s.id) ?? 0) > 0)?.id ||
                      sizes[0]?.id

                const currentAvail = selectedSizeId ? availableStockMap.get(selectedSizeId) ?? 0 : 0

                return (
                  <div
                    key={product.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-neutral-800 bg-[#111111] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg border border-neutral-800 bg-[#1C1C1C]">
                        {product.image_url ? (
                          <img
                            src={product.image_url}
                            alt={product.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-neutral-600">
                            <Package className="h-4 w-4" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{product.name}</p>
                        <div className="flex items-center gap-2 text-xs text-neutral-400">
                          <span className="font-mono-code text-[#FFD600]">{product.sku}</span>
                          <span>•</span>
                          <span className="tabular-nums">
                            {formatCurrency(product.selling_price, currency)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {product.product_type === 'multi_size' ? (
                        <select
                          value={selectedSizeId || ''}
                          onChange={(e) =>
                            setSelectedSizeByProduct((prev) => ({
                              ...prev,
                              [product.id]: e.target.value,
                            }))
                          }
                          className="rounded-lg border border-neutral-700 bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#FFD600]"
                        >
                          {sizes.map((sz) => {
                            const avail = availableStockMap.get(sz.id) ?? 0
                            return (
                              <option key={sz.id} value={sz.id}>
                                {sz.size_label} ({avail} avail)
                              </option>
                            )
                          })}
                        </select>
                      ) : (
                        <span className="rounded-lg border border-neutral-800 bg-[#1C1C1C] px-2.5 py-1.5 text-xs text-neutral-300 tabular-nums">
                          Qty: {currentAvail}
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={currentAvail <= 0}
                        onClick={() => addProductItem(product)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FFD600] px-3 py-1.5 text-xs font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right 5 cols: Order Items Cart + Totals + Status */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <h3 className="mb-3 text-sm font-semibold text-white">Order Items ({items.length})</h3>
          {errors.items && <p className="mb-3 text-xs font-medium text-red-400">{errors.items}</p>}

          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-800 bg-[#111111] py-10 text-center text-xs text-neutral-500">
              Select products from the left panel to add them to this order.
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const maxAvail = availableStockMap.get(item.product_size_id) ?? 9999
                return (
                  <div
                    key={item.product_size_id || idx}
                    className="rounded-xl border border-neutral-800 bg-[#111111] p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {item.product_name}
                        </p>
                        <p className="text-xs text-neutral-400">
                          <span className="font-mono-code text-[#FFD600]">{item.sku}</span> • Size:{' '}
                          <span className="text-white">{item.size_label}</span> • Stock:{' '}
                          <span className="tabular-nums">{maxAvail}</span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateItemQuantity(idx, 0)}
                        className="rounded-lg p-1 text-neutral-500 hover:bg-red-500/10 hover:text-red-400"
                        title="Remove item"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateItemQuantity(idx, item.quantity - 1)}
                          className="rounded-lg border border-neutral-700 bg-[#1C1C1C] p-1 text-neutral-300 hover:text-white"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-8 text-center text-sm font-semibold text-white tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateItemQuantity(idx, item.quantity + 1)}
                          className="rounded-lg border border-neutral-700 bg-[#1C1C1C] p-1 text-neutral-300 hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-neutral-500">@</span>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={item.unit_price}
                          onChange={(e) => updateItemPrice(idx, e.target.value)}
                          className="w-24 rounded-lg border border-neutral-700 bg-[#1C1C1C] px-2.5 py-1 text-right text-xs text-white tabular-nums outline-none focus:border-[#FFD600]"
                        />
                        <span className="w-20 text-right text-xs font-semibold text-[#FFD600] tabular-nums">
                          {formatCurrency(item.quantity * item.unit_price, currency)}
                        </span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {/* Fees, Discount & Total */}
          <div className="mt-5 space-y-3 border-t border-neutral-800 pt-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-neutral-400">
                  Shipping Fee ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={shippingFee}
                  onChange={(e) => setShippingFee(e.target.value)}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white tabular-nums outline-none focus:border-[#FFD600]"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-neutral-400">
                  Discount ({currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3 py-2 text-sm text-white tabular-nums outline-none focus:border-[#FFD600]"
                />
              </div>
            </div>

            <div className="space-y-1.5 rounded-xl bg-[#111111] p-3.5 text-sm border border-neutral-800">
              <div className="flex justify-between text-neutral-400">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-neutral-400">
                <span>Shipping</span>
                <span className="tabular-nums">{formatCurrency(shippingFee, currency)}</span>
              </div>
              {Number(discount) > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatCurrency(discount, currency)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-800 pt-2 text-base font-bold text-white">
                <span>Final Total</span>
                <span className="text-[#FFD600] tabular-nums">
                  {formatCurrency(finalTotal, currency)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Status, Moderator & Notes */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5 space-y-4">
          {!isEditing && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                Initial Order Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                {ORDER_STATUSES.filter((s) => s.value !== 'cancelled').map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-neutral-400">
                {status === 'new'
                  ? 'Stock will be reserved/deducted once the order is Confirmed.'
                  : 'Stock will be deducted immediately upon creating this order.'}
              </p>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-300">
              Assigned Moderator
            </label>
            <select
              value={assignedModeratorId}
              onChange={(e) => setAssignedModeratorId(e.target.value)}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
            >
              <option value="">Assign to me</option>
              {staff.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.full_name} ({m.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-neutral-300">Order Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery time instructions, Facebook message reference..."
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-neutral-700 bg-[#111111] px-4 py-2.5 text-sm font-medium text-neutral-200 hover:bg-neutral-800"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FFD600] px-5 py-2.5 text-sm font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {submitLabel}
            </button>
          </div>
        </div>
      </div>
    </form>
  )
}

