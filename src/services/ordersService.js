import { supabase } from '../lib/supabase'

export async function fetchOrders() {
  const { data, error } = await supabase
    .from('orders')
    .select(
      `
      *,
      order_items (
        id,
        product_id,
        product_size_id,
        product_name,
        sku,
        size_label,
        quantity,
        unit_price,
        line_total
      )
    `
    )
    .order('created_at', { ascending: false })

  if (error) throw error
  return data || []
}

export async function fetchOrderById(orderId) {
  const [{ data: order, error: orderErr }, { data: history, error: histErr }] = await Promise.all([
    supabase
      .from('orders')
      .select(
        `
        *,
        order_items (
          id,
          product_id,
          product_size_id,
          product_name,
          sku,
          size_label,
          quantity,
          unit_price,
          line_total
        )
      `
      )
      .eq('id', orderId)
      .single(),
    supabase
      .from('order_status_history')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false }),
  ])

  if (orderErr) throw orderErr
  if (histErr) throw histErr

  return {
    ...order,
    history: history || [],
  }
}

export async function fetchStaffProfiles() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, role, is_active')
    .eq('is_active', true)
    .order('full_name')

  if (error) throw error
  return data || []
}

export async function createOrderAtomic(payload) {
  const { data, error } = await supabase.rpc('create_order_atomic', {
    p_customer_name: payload.customer_name,
    p_customer_phone: payload.customer_phone,
    p_customer_whatsapp: payload.customer_whatsapp || '',
    p_customer_address: payload.customer_address,
    p_customer_city: payload.customer_city || '',
    p_status: payload.status || 'new',
    p_shipping_fee: Number(payload.shipping_fee || 0),
    p_discount: Number(payload.discount || 0),
    p_notes: payload.notes || '',
    p_assigned_moderator_id: payload.assigned_moderator_id || null,
    p_items: payload.items.map((item) => ({
      product_size_id: item.product_size_id,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
    })),
  })

  if (error) throw error
  return data
}

export async function updateOrderStatusAtomic(orderId, newStatus, note = '') {
  const { data, error } = await supabase.rpc('update_order_status', {
    p_order_id: orderId,
    p_new_status: newStatus,
    p_note: note,
  })
  if (error) throw error
  return data
}

export async function updateOrderAtomic(orderId, payload) {
  const { data, error } = await supabase.rpc('update_order_atomic', {
    p_order_id: orderId,
    p_customer_name: payload.customer_name,
    p_customer_phone: payload.customer_phone,
    p_customer_whatsapp: payload.customer_whatsapp || '',
    p_customer_address: payload.customer_address,
    p_customer_city: payload.customer_city || '',
    p_shipping_fee: Number(payload.shipping_fee || 0),
    p_discount: Number(payload.discount || 0),
    p_notes: payload.notes || '',
    p_assigned_moderator_id: payload.assigned_moderator_id || null,
    p_items: payload.items.map((item) => ({
      product_size_id: item.product_size_id,
      quantity: Number(item.quantity),
      unit_price: Number(item.unit_price),
    })),
  })
  if (error) throw error
  return data
}

export async function deleteOrderAtomic(orderId, { stockDeducted = false } = {}) {
  const { data, error } = await supabase.rpc('delete_order_atomic', {
    p_order_id: orderId,
  })
  if (!error) return data

  const missingRpc =
    error.code === 'PGRST202' ||
    error.code === '42883' ||
    String(error.message || '').includes('delete_order_atomic')

  if (missingRpc && !stockDeducted) {
    const { data: deletedRows, error: delErr } = await supabase
      .from('orders')
      .delete()
      .eq('id', orderId)
      .select('id')

    if (delErr) throw delErr
    if (!deletedRows || deletedRows.length === 0) {
      throw new Error('Permission denied: you cannot delete this order.')
    }
    return { deleted: true, stock_restored: false }
  }

  throw error
}
