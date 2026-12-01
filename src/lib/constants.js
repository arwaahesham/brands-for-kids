export const DEFAULT_CURRENCY = import.meta.env.VITE_CURRENCY || 'EGP'
export const DEFAULT_LOW_STOCK_THRESHOLD = Number(import.meta.env.VITE_LOW_STOCK_THRESHOLD || 3)

export const PRODUCT_CATEGORIES = [
  'Girls Sets',
  'Boys Sets',
  'Girls Dresses',
  'Boys T-Shirts',
  'Baby Rompers',
  'Pajamas & Sleepwear',
  'Jackets & Coats',
  'Pants & Jeans',
  'Shoes & Footwear',
  'Accessories',
  'Unique Pieces',
]

export const COMMON_KIDS_SIZES = [
  'Newborn',
  '0-3M',
  '3-6M',
  '6-12M',
  '12-18M',
  '18-24M',
  '2 Years',
  '3 Years',
  '4 Years',
  '5 Years',
  '6 Years',
  '7 Years',
  '8 Years',
  '10 Years',
  '12 Years',
  '14 Years',
]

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

export function formatCurrency(amount, currency = DEFAULT_CURRENCY) {
  const num = Number(amount || 0)
  return `${num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ${currency}`
}

export function formatDate(dateStr) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '—'
  return new Date(dateStr).toLocaleString('en-US', {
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

