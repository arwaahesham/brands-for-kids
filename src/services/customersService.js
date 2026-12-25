import { supabase } from '../lib/supabase'
import { normalizePhone } from '../lib/constants'

export async function fetchCustomersWithStats() {
  const [{ data: customers, error: custErr }, { data: orders, error: ordErr }] = await Promise.all([
    supabase.from('customers').select('*').order('created_at', { ascending: false }),
    supabase
      .from('orders')
      .select('id, customer_id, status, final_total, created_at')
      .order('created_at', { ascending: false }),
  ])

  if (custErr) throw custErr
  if (ordErr) throw ordErr

  const statsMap = new Map()
  for (const ord of orders || []) {
    if (!ord.customer_id) continue
    const prev = statsMap.get(ord.customer_id) || {
      total_orders: 0,
      total_spending: 0,
      last_order_date: null,
    }
    prev.total_orders += 1
    if (ord.status !== 'cancelled') {
      prev.total_spending += Number(ord.final_total || 0)
    }
    if (!prev.last_order_date || new Date(ord.created_at) > new Date(prev.last_order_date)) {
      prev.last_order_date = ord.created_at
    }
    statsMap.set(ord.customer_id, prev)
  }

  return (customers || []).map((c) => {
    const st = statsMap.get(c.id) || {
      total_orders: 0,
      total_spending: 0,
      last_order_date: null,
    }
    return { ...c, ...st }
  })
}

export async function fetchCustomerById(customerId) {
  const [{ data: customer, error: custErr }, { data: orders, error: ordErr }] = await Promise.all([
    supabase.from('customers').select('*').eq('id', customerId).single(),
    supabase
      .from('orders')
      .select(
        `
        *,
        order_items (
          id, product_name, sku, size_label, quantity, unit_price, line_total
        )
      `
      )
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false }),
  ])

  if (custErr) throw custErr
  if (ordErr) throw ordErr

  const totalOrders = (orders || []).length
  const totalSpending = (orders || [])
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + Number(o.final_total || 0), 0)
  const lastOrderDate = orders?.[0]?.created_at || null

  return {
    ...customer,
    total_orders: totalOrders,
    total_spending: totalSpending,
    last_order_date: lastOrderDate,
    orders: orders || [],
  }
}

export async function fetchSavedCustomers() {
  const { data, error } = await supabase
    .from('customers')
    .select('id, name, account_name, phone, whatsapp, address, city')
    .order('updated_at', { ascending: false })

  if (error) {
    if (error.code === '42703' || String(error.message || '').includes('account_name')) {
      const retry = await supabase
        .from('customers')
        .select('id, name, phone, whatsapp, address, city')
        .order('updated_at', { ascending: false })
      if (retry.error) throw retry.error
      return retry.data || []
    }
    throw error
  }
  return data || []
}

export async function findCustomerByPhone(phone) {
  const clean = normalizePhone(phone)
  if (!clean) return null
  const { data, error } = await supabase
    .from('customers')
    .select('*')
    .eq('phone', clean)
    .maybeSingle()

  if (error) throw error
  return data
}

export async function upsertCustomer(payload, customerId = null) {
  const cleanPhone = normalizePhone(payload.phone)
  const record = {
    name: payload.name.trim(),
    account_name: payload.account_name?.trim() || '',
    phone: cleanPhone,
    whatsapp: payload.whatsapp?.trim() || '',
    address: payload.address?.trim() || '',
    city: payload.city?.trim() || '',
    notes: payload.notes?.trim() || '',
  }

  if (customerId) {
    const { data, error } = await supabase
      .from('customers')
      .update(record)
      .eq('id', customerId)
      .select()
      .single()
    if (error) throw error
    return data
  }

  // Check if phone already exists so we reuse existing record cleanly
  const existing = await findCustomerByPhone(cleanPhone)
  if (existing) {
    const { data, error } = await supabase
      .from('customers')
      .update(record)
      .eq('id', existing.id)
      .select()
      .single()
    if (error) throw error
    return data
  }

  const { data, error } = await supabase.from('customers').insert(record).select().single()
  if (error) throw error
  return data
}

export async function deleteCustomer(customerId) {
  const { data, error } = await supabase
    .from('customers')
    .delete()
    .eq('id', customerId)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) {
    throw new Error('Permission denied: you cannot delete this customer.')
  }
}

