export const DEFAULT_CURRENCY = import.meta.env.VITE_CURRENCY || 'EGP'
export const DEFAULT_LOW_STOCK_THRESHOLD = Number(import.meta.env.VITE_LOW_STOCK_THRESHOLD || 5)

export const PRODUCT_CATEGORIES = [
  'Boys Sweatshirts',
  'Girls Sweatshirts',
  'Pajamas',
  'Shoes',
  'Socks',
  'Underwear',
  'Uggs',
  'Jackets',
  'Accessories',
]

export const COMMON_KIDS_SIZES = [
  '0:1',
  '0:3',
  '3:6',
  '6:9',
  '9:12',
  '1.5:2',
  '2:3',
  '3:4',
  '4:5',
  '5:6',
  '6:7',
  '7:8',
  '8:9',
  '9:10',
  '10:11',
  '11:12',
  '12:13',
  '13:14',
  '14:15',
  '2:4',
  '4:6',
  '6:8',
  '8:10',
  '10:12',
]

export function normalizeSearchText(value) {
  if (value === null || value === undefined) return ''
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ')
}

export function matchesSearch(query, ...fields) {
  const normalizedQuery = normalizeSearchText(query)
  if (!normalizedQuery) return true
  const tokens = normalizedQuery.split(' ').filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = fields.map(normalizeSearchText).filter(Boolean).join(' ')
  return tokens.every((token) => haystack.includes(token))
}

export const ORDER_STATUSES = [
  { value: 'new', label: 'New', color: 'info' },
  { value: 'confirmed', label: 'Confirmed', color: 'warning' },
  { value: 'preparing', label: 'Preparing', color: 'purple' },
  { value: 'shipped', label: 'Shipped', color: 'cyan' },
  { value: 'delivered', label: 'Delivered', color: 'success' },
  { value: 'cancelled', label: 'Cancelled', color: 'danger' },
]

export const STATUS_META = {
  new: {
    label: 'New',
    badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    dotClass: 'bg-sky-400',
  },
  confirmed: {
    label: 'Confirmed',
    badgeClass: 'bg-[#FFD600]/15 text-[#FFD600] border-[#FFD600]/30',
    dotClass: 'bg-[#FFD600]',
  },
  preparing: {
    label: 'Preparing',
    badgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    dotClass: 'bg-orange-400',
  },
  shipped: {
    label: 'Shipped',
    badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30',
    dotClass: 'bg-indigo-400',
  },
  delivered: {
    label: 'Delivered',
    badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    dotClass: 'bg-emerald-400',
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-red-500/15 text-red-400 border-red-500/30',
    dotClass: 'bg-red-400',
  },
}

export const MOVEMENT_TYPE_META = {
  initial_stock: { label: 'Initial Stock', badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/30' },
  restock: { label: 'Restock', badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' },
  manual_adjustment: { label: 'Manual Adjustment', badgeClass: 'bg-orange-500/15 text-orange-400 border-orange-500/30' },
  order_deduction: { label: 'Order Deduction', badgeClass: 'bg-[#FFD600]/15 text-[#FFD600] border-[#FFD600]/30' },
  order_restoration: { label: 'Order Restoration', badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/30' },
  order_edit_adjustment: { label: 'Order Edit', badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/30' },
}

export const DEFAULT_MODERATOR_PERMISSIONS = {
  manage_products: true,
  manage_inventory: true,
  manage_orders: true,
  manage_customers: true,
  view_reports: true,
  delete_records: false,
}

/**
 * Resolve the effective low stock threshold from store settings (defaults to 5).
 */
export function getLowStockThreshold(settings) {
  const raw = settings?.default_low_stock_threshold
  if (raw === undefined || raw === null || raw === '') {
    return DEFAULT_LOW_STOCK_THRESHOLD
  }
  const num = Number(raw)
  return Number.isFinite(num) && num >= 0 ? num : DEFAULT_LOW_STOCK_THRESHOLD
}

/**
 * Evaluate stock status for a size quantity using consistent rules:
 * - Out of Stock: quantity <= 0
 * - Low Stock: quantity > 0 && quantity <= threshold
 * - In Stock: quantity > threshold
 */
export function getStockStatus(quantity, threshold = DEFAULT_LOW_STOCK_THRESHOLD) {
  const qty = Number(quantity || 0)
  const limit = Number(threshold ?? DEFAULT_LOW_STOCK_THRESHOLD)
  if (qty <= 0) return 'out_of_stock'
  if (qty <= limit) return 'low_stock'
  return 'in_stock'
}

export function formatCurrency(amount, currency = DEFAULT_CURRENCY) {
  const num = Number(amount || 0)
  return `${num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ${currency}`
}

export function formatDate(dateStr, language = 'en') {
  if (!dateStr) return '—'
  const locale = language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US'
  return new Date(dateStr).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(dateStr, language = 'en') {
  if (!dateStr) return '—'
  const locale = language === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US'
  return new Date(dateStr).toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function normalizePhone(phone) {
  return String(phone || '').replace(/\s+/g, '').trim()
}
