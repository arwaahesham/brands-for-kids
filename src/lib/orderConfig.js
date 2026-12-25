/**
 * Customizable order form + printed documents (invoice / waybill).
 * Stored in store_settings.order_config (jsonb). Always read it through
 * resolveOrderConfig() so missing keys fall back to the defaults below.
 */

// Optional built-in fields of the order form (name, phone, address and items are always required).
export const FORM_FIELDS = [
  'account_name',
  'customer_whatsapp',
  'customer_city',
  'shipping_fee',
  'discount',
  'assigned_moderator',
  'notes',
]

// Everything that can be switched on/off on a printed document.
export const PRINT_OPTIONS = [
  'logo',
  'store_phone',
  'store_address',
  'order_date',
  'account_name',
  'customer_whatsapp',
  'customer_city',
  'items_table',
  'size',
  'unit_price',
  'price_breakdown', // subtotal + shipping + discount lines
  'grand_total',
  'notes',
  'custom_fields',
  'moderator',
  'status',
]

export const CUSTOM_FIELD_TYPES = ['text', 'number']

export const DEFAULT_ORDER_CONFIG = {
  form: {
    account_name: true,
    customer_whatsapp: true,
    customer_city: true,
    shipping_fee: true,
    discount: true,
    assigned_moderator: true,
    notes: true,
  },
  custom_fields: [],
  print: {
    invoice: {
      logo: true,
      store_phone: true,
      store_address: true,
      order_date: true,
      account_name: true,
      customer_whatsapp: true,
      customer_city: true,
      items_table: true,
      size: true,
      unit_price: true,
      price_breakdown: true,
      grand_total: true,
      notes: true,
      custom_fields: true,
      moderator: false,
      status: false,
      footer_text: '',
    },
    waybill: {
      logo: true,
      store_phone: true,
      store_address: false,
      order_date: true,
      account_name: true,
      customer_whatsapp: true,
      customer_city: true,
      items_table: true,
      size: true,
      unit_price: false,
      price_breakdown: false,
      grand_total: true,
      notes: true,
      custom_fields: true,
      moderator: false,
      status: false,
      footer_text: '',
    },
  },
}

function mergeBooleans(defaults, saved) {
  const out = { ...defaults }
  if (saved && typeof saved === 'object') {
    for (const key of Object.keys(defaults)) {
      if (typeof defaults[key] === 'boolean' && typeof saved[key] === 'boolean') {
        out[key] = saved[key]
      }
    }
    if (typeof saved.footer_text === 'string' && 'footer_text' in defaults) {
      out.footer_text = saved.footer_text
    }
  }
  return out
}

export function sanitizeCustomFields(list) {
  if (!Array.isArray(list)) return []
  return list
    .filter((f) => f && typeof f === 'object' && String(f.label || '').trim())
    .map((f) => ({
      id: String(f.id || '').trim() || `cf_${Math.random().toString(36).slice(2, 9)}`,
      label: String(f.label).trim(),
      type: CUSTOM_FIELD_TYPES.includes(f.type) ? f.type : 'text',
      required: Boolean(f.required),
      print_invoice: f.print_invoice !== false,
      print_waybill: f.print_waybill !== false,
    }))
}

export function resolveOrderConfig(settings) {
  const saved = settings?.order_config && typeof settings.order_config === 'object' ? settings.order_config : {}
  return {
    form: mergeBooleans(DEFAULT_ORDER_CONFIG.form, saved.form),
    custom_fields: sanitizeCustomFields(saved.custom_fields),
    print: {
      invoice: mergeBooleans(DEFAULT_ORDER_CONFIG.print.invoice, saved.print?.invoice),
      waybill: mergeBooleans(DEFAULT_ORDER_CONFIG.print.waybill, saved.print?.waybill),
    },
  }
}

/**
 * Snapshot of an order's custom values: [{ id, label, type, value }].
 * The label is stored with the value so old orders still print correctly
 * even after a field is renamed or deleted in Settings.
 */
export function buildCustomFieldValues(fields, valuesById) {
  return fields
    .map((f) => ({
      id: f.id,
      label: f.label,
      type: f.type,
      value: String(valuesById?.[f.id] ?? '').trim(),
    }))
    .filter((v) => v.value !== '')
}
