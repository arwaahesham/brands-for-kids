import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  Search,
  Trash2,
  UserCheck,
} from 'lucide-react'
import { ORDER_STATUSES, formatCurrency, matchesSearch } from '../../lib/constants'
import { fetchProductsWithSizes } from '../../services/productsService'
import { fetchStaffProfiles } from '../../services/ordersService'
import { fetchSavedCustomers, findCustomerByPhone } from '../../services/customersService'
import { ProductImage } from '../products/ProductImage'
import { useToast } from '../../context/ToastContext'
import { useLanguage } from '../../context/LanguageContext'
import { getErrorMessage } from '../../lib/supabase'
import { useAuth } from '../../context/AuthContext'
import { buildCustomFieldValues, resolveOrderConfig } from '../../lib/orderConfig'

export function OrderForm({
  initialOrder = null,
  prefillCustomer = null,
  currentUserId = null,
  defaultShippingFee = 60,
  currency = 'EGP',
  onSubmit,
  onCancel,
  submitLabel,
}) {
  const toast = useToast()
  const { t, language } = useLanguage()
  const { settings } = useAuth()
  const config = useMemo(() => resolveOrderConfig(settings), [settings])
  const formCfg = config.form
  const customFields = config.custom_fields
  const isEditing = Boolean(initialOrder?.id)
  const resolvedSubmitLabel = submitLabel || t('orders.createOrder')

  const [allProducts, setAllProducts] = useState([])
  const [staff, setStaff] = useState([])
  const [savedCustomers, setSavedCustomers] = useState([])
  const [activeCustomerField, setActiveCustomerField] = useState(null)
  const [loadingCatalog, setLoadingCatalog] = useState(true)

  const [customerName, setCustomerName] = useState(
    initialOrder?.customer_name || prefillCustomer?.name || ''
  )
  const [accountName, setAccountName] = useState(
    initialOrder?.account_name || prefillCustomer?.account_name || ''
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
    initialOrder?.shipping_fee ?? (formCfg.shipping_fee ? defaultShippingFee : 0)
  )
  const [customValues, setCustomValues] = useState(() => {
    const map = {}
    for (const cf of Array.isArray(initialOrder?.custom_fields) ? initialOrder.custom_fields : []) {
      if (cf?.id) map[cf.id] = cf.value ?? ''
    }
    return map
  })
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
    Promise.all([
      fetchProductsWithSizes(),
      fetchStaffProfiles(),
      fetchSavedCustomers().catch(() => []),
    ])
      .then(([prods, staffList, customersList]) => {
        if (!active) return
        setAllProducts(prods)
        setStaff(staffList)
        setSavedCustomers(customersList)
      })
      .catch((err) => {
        toast.error(t('orders.form.catalogLoadError'), getErrorMessage(err, t))
      })
      .finally(() => {
        if (active) setLoadingCatalog(false)
      })
    return () => {
      active = false
    }
  }, [toast, t])

  const activeProducts = useMemo(
    () => allProducts.filter((p) => p.is_active !== false),
    [allProducts]
  )

  // Map product_size_id -> available stock (including current order's deducted quantity when editing)
  const availableStockMap = useMemo(() => {
    const map = new Map()
    for (const p of allProducts) {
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
  }, [allProducts, isEditing, initialOrder])

  const handlePhoneBlur = async () => {
    setActiveCustomerField((cur) => (cur === 'phone' ? null : cur))
    const phone = customerPhone.trim()
    if (!phone || isEditing) return
    try {
      const existing = await findCustomerByPhone(phone)
      if (existing) {
        setMatchedCustomer(existing)
        if (!customerName.trim()) setCustomerName(existing.name || '')
        if (!accountName.trim() && existing.account_name) setAccountName(existing.account_name)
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
    setAccountName(cust.account_name || '')
    if (cust.phone) setCustomerPhone(cust.phone)
    setCustomerWhatsapp(cust.whatsapp || '')
    setCustomerAddress(cust.address || '')
    setCustomerCity(cust.city || '')
    setMatchedCustomer(cust)
    setActiveCustomerField(null)
    setErrors((p) => ({
      ...p,
      customer_name: '',
      customer_phone: '',
      customer_address: '',
    }))
    toast.info(
      t('orders.form.customerAppliedTitle'),
      t('orders.form.customerAppliedDesc', { name: cust.name })
    )
  }

  const customerSuggestions = useMemo(() => {
    if (!activeCustomerField) return []
    const query =
      activeCustomerField === 'name'
        ? customerName.trim()
        : activeCustomerField === 'account'
          ? accountName.trim()
          : customerPhone.trim()

    if (!query || (activeCustomerField === 'phone' && query.length < 2)) return []

    return savedCustomers
      .filter((cust) => {
        if (activeCustomerField === 'name') {
          return matchesSearch(query, cust.name, cust.account_name, cust.phone)
        }
        if (activeCustomerField === 'account') {
          return matchesSearch(query, cust.account_name, cust.name, cust.phone)
        }
        return matchesSearch(query, cust.phone, cust.whatsapp, cust.name, cust.account_name)
      })
      .slice(0, 8)
  }, [activeCustomerField, customerName, accountName, customerPhone, savedCustomers])

  const renderCustomerSuggestions = (fieldKey) => {
    if (activeCustomerField !== fieldKey || customerSuggestions.length === 0) return null
    return (
      <div className="absolute z-30 mt-1.5 max-h-56 w-full overflow-y-auto rounded-xl border border-neutral-700 bg-[#181818] p-1 shadow-xl">
        <p className="px-2.5 py-1 text-[11px] font-medium text-neutral-400">
          {t('orders.form.savedCustomerTitle')}
        </p>
        {customerSuggestions.map((cust) => (
          <button
            key={cust.id}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault()
              applyMatchedCustomer(cust)
            }}
            className="flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition-colors hover:bg-neutral-800"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-white">{cust.name}</p>
              {cust.account_name && (
                <p className="truncate text-[11px] text-[#FFD600]">{cust.account_name}</p>
              )}
              {cust.address && (
                <p className="truncate text-[11px] text-neutral-400">{cust.address}</p>
              )}
            </div>
            <span className="font-mono-code shrink-0 text-[11px] text-neutral-300" dir="ltr">
              {cust.phone}
            </span>
          </button>
        ))}
      </div>
    )
  }

  const filteredProducts = useMemo(() => {
    if (!productSearch.trim()) return activeProducts
    return activeProducts.filter((p) => {
      const translatedCat = p.category ? t(`categories.${p.category}`) : ''
      const sizeLabels = (p.product_sizes || []).map((s) => s.size_label)
      return matchesSearch(
        productSearch,
        p.name,
        p.sku,
        p.brand,
        p.color,
        p.category,
        translatedCat,
        ...sizeLabels
      )
    })
  }, [activeProducts, productSearch, t])

  const addProductItem = (product) => {
    const sizes = product.product_sizes || []
    if (sizes.length === 0) return

    const chosenSizeId =
      selectedSizeByProduct[product.id] ||
      sizes.find((s) => (availableStockMap.get(s.id) ?? 0) > 0)?.id ||
      sizes[0].id

    const sizeObj = sizes.find((s) => s.id === chosenSizeId)
    if (!sizeObj) return

    const maxAvail = availableStockMap.get(sizeObj.id) ?? 0
    const existingIdx = items.findIndex((i) => i.product_size_id === sizeObj.id)
    const currentInCart = existingIdx >= 0 ? items[existingIdx].quantity : 0

    if (currentInCart + 1 > maxAvail) {
      toast.warning(
        t('orders.form.insufficientStockTitle'),
        t('orders.form.insufficientStockDesc', {
          avail: maxAvail,
          name: product.name,
          size: sizeObj.size_label,
        })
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
    if (nextQty <= 0) {
      setItems((prev) => prev.filter((_, i) => i !== idx))
      return
    }
    if (!row.product_size_id || !availableStockMap.has(row.product_size_id)) {
      toast.error(
        t('orders.form.missingInventoryTitle'),
        t('orders.form.missingInventoryDesc', {
          name: row.product_name,
          size: row.size_label,
        })
      )
      return
    }
    const maxAvail = availableStockMap.get(row.product_size_id)
    if (nextQty > maxAvail && status !== 'cancelled') {
      toast.warning(
        t('orders.form.stockLimitTitle'),
        t('orders.form.stockLimitDesc', {
          avail: maxAvail,
          name: row.product_name,
          size: row.size_label,
        })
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
    if (!customerName.trim()) next.customer_name = t('orders.form.errNameRequired')
    if (!customerPhone.trim()) next.customer_phone = t('orders.form.errPhoneRequired')
    if (!customerAddress.trim()) next.customer_address = t('orders.form.errAddressRequired')
    if (items.length === 0) next.items = t('orders.form.errNoItems')
    for (const cf of customFields) {
      if (cf.required && !String(customValues[cf.id] ?? '').trim()) {
        next[`cf_${cf.id}`] = t('orderConfig.errFieldRequired', { name: cf.label })
      }
    }

    for (const item of items) {
      if (!item.product_size_id || !availableStockMap.has(item.product_size_id)) {
        next.items = t('orders.form.errMissingInventoryItem', {
          name: item.product_name,
          size: item.size_label,
        })
        break
      }
      const avail = availableStockMap.get(item.product_size_id)
      if (status !== 'cancelled' && item.quantity > avail) {
        next.items = t('orders.form.errExceedsStock', {
          name: item.product_name,
          size: item.size_label,
          avail,
        })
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
        account_name: accountName.trim(),
        customer_phone: customerPhone.trim(),
        customer_whatsapp: customerWhatsapp.trim(),
        customer_address: customerAddress.trim(),
        customer_city: customerCity.trim(),
        status,
        shipping_fee: Number(shippingFee || 0),
        discount: Number(discount || 0),
        notes: notes.trim(),
        assigned_moderator_id: assignedModeratorId || null,
        custom_fields: buildCustomFieldValues(customFields, customValues),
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
            <h3 className="text-sm font-semibold text-white">{t('orders.form.customerInfo')}</h3>
            {matchedCustomer && (
              <button
                type="button"
                onClick={() => applyMatchedCustomer(matchedCustomer)}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20"
              >
                <UserCheck className="h-3.5 w-3.5" />
                {t('orders.form.matchedCustomer', { name: matchedCustomer.name })}
              </button>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="relative">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('orders.form.phoneLabel')} <span className="text-red-400">*</span>
              </label>
              <input
                type="tel"
                dir="ltr"
                value={customerPhone}
                onFocus={() => setActiveCustomerField('phone')}
                onChange={(e) => {
                  setCustomerPhone(e.target.value)
                  setActiveCustomerField('phone')
                  if (errors.customer_phone) setErrors((p) => ({ ...p, customer_phone: '' }))
                }}
                onBlur={handlePhoneBlur}
                placeholder={t('orders.form.phonePlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {renderCustomerSuggestions('phone')}
              {errors.customer_phone && (
                <p className="mt-1 text-xs text-red-400">{errors.customer_phone}</p>
              )}
            </div>

            <div className="relative">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('orders.form.nameLabel')} <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={customerName}
                onFocus={() => setActiveCustomerField('name')}
                onBlur={() => setActiveCustomerField((cur) => (cur === 'name' ? null : cur))}
                onChange={(e) => {
                  setCustomerName(e.target.value)
                  setActiveCustomerField('name')
                  if (errors.customer_name) setErrors((p) => ({ ...p, customer_name: '' }))
                }}
                placeholder={t('orders.form.namePlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {renderCustomerSuggestions('name')}
              {errors.customer_name && (
                <p className="mt-1 text-xs text-red-400">{errors.customer_name}</p>
              )}
            </div>

            {formCfg.account_name && (
              <div className="relative">
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('orders.form.accountNameLabel')}
                </label>
                <input
                  type="text"
                  value={accountName}
                  onFocus={() => setActiveCustomerField('account')}
                  onBlur={() => setActiveCustomerField((cur) => (cur === 'account' ? null : cur))}
                  onChange={(e) => {
                    setAccountName(e.target.value)
                    setActiveCustomerField('account')
                  }}
                  placeholder={t('orders.form.accountNamePlaceholder')}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
                {renderCustomerSuggestions('account')}
              </div>
            )}

            {formCfg.customer_whatsapp && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('orders.form.whatsappLabel')}
                </label>
                <input
                  type="tel"
                  dir="ltr"
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  placeholder={t('orders.form.whatsappPlaceholder')}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
              </div>
            )}

            {formCfg.customer_city && (
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {t('orders.form.cityLabel')}
                </label>
                <input
                  type="text"
                  value={customerCity}
                  onChange={(e) => setCustomerCity(e.target.value)}
                  placeholder={t('orders.form.cityPlaceholder')}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('orders.form.addressLabel')} <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                value={customerAddress}
                onChange={(e) => {
                  setCustomerAddress(e.target.value)
                  if (errors.customer_address) setErrors((p) => ({ ...p, customer_address: '' }))
                }}
                placeholder={t('orders.form.addressPlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
              {errors.customer_address && (
                <p className="mt-1 text-xs text-red-400">{errors.customer_address}</p>
              )}
            </div>

            {customFields.map((cf) => (
              <div key={cf.id}>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                  {cf.label} {cf.required && <span className="text-red-400">*</span>}
                </label>
                <input
                  type={cf.type === 'number' ? 'number' : 'text'}
                  step={cf.type === 'number' ? 'any' : undefined}
                  value={customValues[cf.id] ?? ''}
                  onChange={(e) => {
                    setCustomValues((p) => ({ ...p, [cf.id]: e.target.value }))
                    if (errors[`cf_${cf.id}`]) setErrors((p) => ({ ...p, [`cf_${cf.id}`]: '' }))
                  }}
                  className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
                />
                {errors[`cf_${cf.id}`] && (
                  <p className="mt-1 text-xs text-red-400">{errors[`cf_${cf.id}`]}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Product & Size Picker */}
        <div className="rounded-2xl border border-neutral-800 bg-[#1C1C1C] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white">{t('orders.form.addProductsTitle')}</h3>
            <span className="text-xs text-neutral-400">{t('orders.form.searchHint')}</span>
          </div>

          <div className="relative mb-4">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
            <input
              type="text"
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              placeholder={t('orders.form.productSearchPlaceholder')}
              className="w-full rounded-xl border border-neutral-800 bg-[#111111] py-2.5 ps-10 pe-4 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
            />
          </div>

          {loadingCatalog ? (
            <div className="flex items-center justify-center py-8 text-xs text-neutral-400">
              <Loader2 className="me-2 h-4 w-4 animate-spin text-[#FFD600]" />
              {t('orders.form.loadingProducts')}
            </div>
          ) : filteredProducts.length === 0 ? (
            <p className="py-6 text-center text-xs text-neutral-400">
              {t('orders.form.noMatchingProducts')}
            </p>
          ) : (
            <div className="max-h-80 space-y-2.5 overflow-y-auto pe-1">
              {filteredProducts.map((product) => {
                const sizes = product.product_sizes || []
                const selectedSizeId =
                  selectedSizeByProduct[product.id] ||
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
                        <ProductImage
                          src={product.image_url}
                          alt={product.name}
                          iconClassName="h-4 w-4"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">{product.name}</p>
                        <div className="flex items-center gap-2 text-xs text-neutral-400">
                          <span className="tabular-nums">
                            {formatCurrency(product.selling_price, currency, language)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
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
                              {sz.size_label} ({avail} {t('common.avail')})
                            </option>
                          )
                        })}
                      </select>

                      <button
                        type="button"
                        disabled={currentAvail <= 0}
                        onClick={() => addProductItem(product)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#FFD600] px-3 py-1.5 text-xs font-bold text-[#111111] transition-colors hover:bg-[#e6c000] disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {t('common.add')}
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
          <h3 className="mb-3 text-sm font-semibold text-white">
            {t('orders.form.orderItemsCount', { count: items.length })}
          </h3>
          {errors.items && <p className="mb-3 text-xs font-medium text-red-400">{errors.items}</p>}

          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-neutral-800 bg-[#111111] py-10 text-center text-xs text-neutral-500">
              {t('orders.form.emptyCart')}
            </div>
          ) : (
            <div className="space-y-2.5">
              {items.map((item, idx) => {
                const hasInventory =
                  Boolean(item.product_size_id) && availableStockMap.has(item.product_size_id)
                const maxAvail = hasInventory ? availableStockMap.get(item.product_size_id) : 0
                return (
                  <div
                    key={item.product_size_id || idx}
                    className={`rounded-xl border bg-[#111111] p-3 ${
                      hasInventory ? 'border-neutral-800' : 'border-red-500/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-white">
                          {item.product_name}
                        </p>
                        <p className="text-xs text-neutral-400">
                          {t('orders.form.sizeLabel')}{' '}
                          <span className="text-white">{item.size_label}</span> •{' '}
                          {t('orders.form.stockLabel')}{' '}
                          <span
                            className={`tabular-nums ${
                              hasInventory ? '' : 'font-semibold text-red-400'
                            }`}
                          >
                            {hasInventory ? maxAvail : '0 (!)'}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateItemQuantity(idx, 0)}
                        className="rounded-lg p-1 text-neutral-500 hover:bg-red-500/10 hover:text-red-400"
                        title={t('orders.form.removeItem')}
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
                          className="w-24 rounded-lg border border-neutral-700 bg-[#1C1C1C] px-2.5 py-1 text-end text-xs text-white tabular-nums outline-none focus:border-[#FFD600]"
                        />
                        <span className="w-20 text-end text-xs font-semibold text-[#FFD600] tabular-nums">
                          {formatCurrency(item.quantity * item.unit_price, currency, language)}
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
            {(formCfg.shipping_fee || formCfg.discount) && (
            <div className="grid grid-cols-2 gap-3">
              {formCfg.shipping_fee && (
                <div>
                  <label className="mb-1 block text-xs text-neutral-400">
                    {t('orders.form.shippingFee', { currency })}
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
              )}
              {formCfg.discount && (
                <div>
                  <label className="mb-1 block text-xs text-neutral-400">
                    {t('orders.form.discountLabel', { currency })}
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
              )}
            </div>
            )}

            <div className="space-y-1.5 rounded-xl bg-[#111111] p-3.5 text-sm border border-neutral-800">
              <div className="flex justify-between text-neutral-400">
                <span>{t('orders.subtotal')}</span>
                <span className="tabular-nums">{formatCurrency(subtotal, currency, language)}</span>
              </div>
              {(formCfg.shipping_fee || Number(shippingFee) > 0) && (
                <div className="flex justify-between text-neutral-400">
                  <span>{t('orders.form.shippingLabel')}</span>
                  <span className="tabular-nums">{formatCurrency(shippingFee, currency, language)}</span>
                </div>
              )}
              {Number(discount) > 0 && (
                <div className="flex justify-between text-emerald-400">
                  <span>{t('orders.discount')}</span>
                  <span className="tabular-nums">-{formatCurrency(discount, currency, language)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-neutral-800 pt-2 text-base font-bold text-white">
                <span>{t('orders.finalTotal')}</span>
                <span className="text-[#FFD600] tabular-nums">
                  {formatCurrency(finalTotal, currency, language)}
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
                {t('orders.form.initialStatus')}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                {ORDER_STATUSES.filter((s) => s.value !== 'cancelled').map((s) => (
                  <option key={s.value} value={s.value}>
                    {t(`statuses.${s.value}`)}
                  </option>
                ))}
              </select>
              <p className="mt-1.5 text-[11px] text-neutral-400">
                {t('orders.form.statusHintDeduct')}
              </p>
            </div>
          )}

          {formCfg.assigned_moderator && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('orders.form.assignedModerator')}
              </label>
              <select
                value={assignedModeratorId}
                onChange={(e) => setAssignedModeratorId(e.target.value)}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#FFD600]"
              >
                <option value="">{t('orders.form.assignToMe')}</option>
                {staff.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.full_name} ({t(`common.${m.role}`)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {formCfg.notes && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-neutral-300">
                {t('orders.orderNotes')}
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={t('orders.form.notesPlaceholder')}
                className="w-full rounded-xl border border-neutral-800 bg-[#111111] px-3.5 py-2.5 text-sm text-white placeholder-neutral-500 outline-none focus:border-[#FFD600]"
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="rounded-xl border border-neutral-700 bg-[#111111] px-4 py-2.5 text-sm font-medium text-neutral-200 hover:bg-neutral-800"
              >
                {t('common.cancel')}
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
              {resolvedSubmitLabel}
            </button>
          </div>
        </div>
      </div>
    </form>
  )
}
