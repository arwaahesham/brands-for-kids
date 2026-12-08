import { DEFAULT_LOW_STOCK_THRESHOLD, getStockStatus } from '../lib/constants'
import { supabase } from '../lib/supabase'

const PRODUCT_IMAGES_BUCKET = 'product-images'

export function resolveProductImageUrl(imageUrl) {
  const value = typeof imageUrl === 'string' ? imageUrl.trim() : ''
  if (!value) return ''
  if (/^(https?:|data:|blob:)/i.test(value)) {
    return value
  }
  if (!supabase) return value
  const cleanPath = value.replace(/^\/+/, '').replace(/^product-images\//, '')
  const { data } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(cleanPath)
  return data?.publicUrl || ''
}

export async function uploadProductImage(file) {
  if (!file) return ''
  const nameParts = file.name.split('.')
  const rawExt = nameParts.length > 1 ? nameParts.pop().toLowerCase() : ''
  const mimeExt = file.type?.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg'
  const ext = (rawExt || mimeExt).replace(/[^a-z0-9]/g, '') || 'jpg'
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const filePath = `products/${fileName}`

  const { data: uploadData, error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGES_BUCKET)
    .upload(filePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || undefined,
    })

  if (uploadError) throw uploadError

  const storedPath = uploadData?.path || filePath
  const { data } = supabase.storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(storedPath)
  if (!data?.publicUrl) {
    throw new Error('Failed to generate a public URL for the uploaded image.')
  }
  return data.publicUrl
}

export function enrichProductWithSizes(p, threshold = DEFAULT_LOW_STOCK_THRESHOLD) {
  const sizes = [...(p.product_sizes || [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  )
  const totalAvailable = sizes.reduce((sum, s) => sum + (s.quantity || 0), 0)
  const totalSold = sizes.reduce((sum, s) => sum + (s.sold_quantity || 0), 0)
  const hasLowStock = sizes.some((s) => getStockStatus(s.quantity, threshold) === 'low_stock')
  const hasOutOfStockSize = sizes.some((s) => getStockStatus(s.quantity, threshold) === 'out_of_stock')
  const isOutOfStock = sizes.length === 0 || totalAvailable === 0

  return {
    ...p,
    product_sizes: sizes,
    total_available: totalAvailable,
    total_sold: totalSold,
    has_low_stock: hasLowStock,
    has_out_of_stock_size: hasOutOfStockSize,
    is_out_of_stock: isOutOfStock,
  }
}

export async function fetchProductsWithSizes(threshold = DEFAULT_LOW_STOCK_THRESHOLD) {
  const { data, error } = await supabase
    .from('products')
    .select(
      `
      *,
      product_sizes (
        id,
        product_id,
        size_label,
        quantity,
        sold_quantity,
        sort_order,
        updated_at
      )
    `
    )
    .order('created_at', { ascending: false })

  if (error) throw error

  return (data || []).map((p) => enrichProductWithSizes(p, threshold))
}

export async function fetchProductById(productId) {
  const { data, error } = await supabase
    .from('products')
    .select(
      `
      *,
      product_sizes (
        id,
        product_id,
        size_label,
        quantity,
        sold_quantity,
        sort_order,
        created_at,
        updated_at
      )
    `
    )
    .eq('id', productId)
    .single()

  if (error) throw error

  const sizes = [...(data.product_sizes || [])].sort(
    (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0)
  )
  return {
    ...data,
    product_sizes: sizes,
    total_available: sizes.reduce((sum, s) => sum + (s.quantity || 0), 0),
    total_sold: sizes.reduce((sum, s) => sum + (s.sold_quantity || 0), 0),
  }
}

function generateInternalSku() {
  const stamp = Date.now().toString(36).toUpperCase()
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase()
  return `BFK-${stamp}-${rand}`
}

export async function createProductWithSizes(payload, sizes, userProfile) {
  const internalSku = payload.sku?.trim() ? payload.sku.trim().toUpperCase() : generateInternalSku()
  const { data: product, error: prodError } = await supabase
    .from('products')
    .insert({
      name: payload.name.trim(),
      sku: internalSku,
      image_url: payload.image_url?.trim() || '',
      category: payload.category,
      brand: payload.brand?.trim() || '',
      color: payload.color?.trim() || '',
      purchase_price: Number(payload.purchase_price || 0),
      selling_price: Number(payload.selling_price || 0),
      description: payload.description?.trim() || '',
      product_type: 'multi_size',
      low_stock_threshold: Number(payload.low_stock_threshold ?? DEFAULT_LOW_STOCK_THRESHOLD),
      is_active: payload.is_active !== false,
      created_by: userProfile?.id || null,
    })
    .select()
    .single()

  if (prodError) throw prodError

  const sizeRows = sizes.map((s, index) => ({
    product_id: product.id,
    size_label: s.size_label.trim(),
    quantity: Math.max(0, Number(s.quantity || 0)),
    sort_order: index,
  }))

  const { data: insertedSizes, error: sizeError } = await supabase
    .from('product_sizes')
    .insert(sizeRows)
    .select()

  if (sizeError) {
    await supabase.from('products').delete().eq('id', product.id)
    throw sizeError
  }

  const movements = (insertedSizes || [])
    .filter((sz) => sz.quantity > 0)
    .map((sz) => ({
      product_id: product.id,
      product_size_id: sz.id,
      product_name: product.name,
      sku: product.sku,
      size_label: sz.size_label,
      previous_quantity: 0,
      new_quantity: sz.quantity,
      quantity_delta: sz.quantity,
      movement_type: 'initial_stock',
      notes: 'Initial stock on product creation',
      user_id: userProfile?.id || null,
      user_name: userProfile?.full_name || 'Staff',
    }))

  if (movements.length > 0) {
    await supabase.from('inventory_movements').insert(movements)
  }

  return product
}

export async function updateProductDetails(productId, payload, sizes, userProfile) {
  const { data: product, error: prodError } = await supabase
    .from('products')
    .update({
      name: payload.name.trim(),
      image_url: payload.image_url?.trim() || '',
      category: payload.category,
      brand: payload.brand?.trim() || '',
      color: payload.color?.trim() || '',
      selling_price: Number(payload.selling_price || 0),
      description: payload.description?.trim() || '',
      low_stock_threshold: Number(payload.low_stock_threshold ?? DEFAULT_LOW_STOCK_THRESHOLD),
      is_active: payload.is_active !== false,
    })
    .eq('id', productId)
    .select()
    .single()

  if (prodError) throw prodError

  if (sizes && sizes.length > 0) {
    for (let i = 0; i < sizes.length; i++) {
      const s = sizes[i]
      if (s.id) {
        const { data: existing } = await supabase
          .from('product_sizes')
          .select('quantity, size_label, sort_order')
          .eq('id', s.id)
          .single()

        if (existing) {
          if (existing.size_label !== s.size_label.trim() || existing.sort_order !== i) {
            const { error: lblErr } = await supabase
              .from('product_sizes')
              .update({ size_label: s.size_label.trim(), sort_order: i })
              .eq('id', s.id)
            if (lblErr) throw lblErr
          }
          const nextQty = Math.max(0, Number(s.quantity || 0))
          if (existing.quantity !== nextQty) {
            const { error: adjErr } = await supabase.rpc('adjust_stock', {
              p_product_size_id: s.id,
              p_mode: 'set',
              p_amount: nextQty,
              p_movement_type: 'manual_adjustment',
              p_notes: 'Updated from product edit screen',
            })
            if (adjErr) throw adjErr
          }
        }
      } else {
        const qty = Math.max(0, Number(s.quantity || 0))
        const { data: createdSize, error: insErr } = await supabase
          .from('product_sizes')
          .insert({
            product_id: productId,
            size_label: s.size_label.trim(),
            quantity: qty,
            sort_order: i,
          })
          .select()
          .single()
        if (insErr) throw insErr

        if (qty > 0) {
          await supabase.from('inventory_movements').insert({
            product_id: productId,
            product_size_id: createdSize.id,
            product_name: product.name,
            sku: product.sku,
            size_label: createdSize.size_label,
            previous_quantity: 0,
            new_quantity: qty,
            quantity_delta: qty,
            movement_type: 'initial_stock',
            notes: 'Added new size to product',
            user_id: userProfile?.id || null,
            user_name: userProfile?.full_name || 'Staff',
          })
        }
      }
    }
  }

  return product
}

export async function deleteProduct(productId) {
  const { data, error } = await supabase
    .from('products')
    .delete()
    .eq('id', productId)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) {
    throw new Error('Permission denied: you cannot delete this product.')
  }
}

export async function deleteProductSize(sizeId) {
  const { data, error } = await supabase
    .from('product_sizes')
    .delete()
    .eq('id', sizeId)
    .select('id')
  if (error) throw error
  if (!data || data.length === 0) {
    throw new Error('Permission denied: you cannot delete this size.')
  }
}

export async function adjustStockAtomic({ productSizeId, mode, amount, movementType, notes }) {
  const { data, error } = await supabase.rpc('adjust_stock', {
    p_product_size_id: productSizeId,
    p_mode: mode,
    p_amount: Number(amount),
    p_movement_type: movementType,
    p_notes: notes || '',
  })
  if (error) throw error
  return data
}

export async function fetchInventoryMovements({ productId = null, limit = 200 } = {}) {
  let query = supabase
    .from('inventory_movements')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  if (productId) {
    query = query.eq('product_id', productId)
  }

  const { data, error } = await query
  if (error) throw error
  return data || []
}
