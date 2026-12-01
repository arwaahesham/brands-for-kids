import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getErrorMessage } from '../lib/supabase'
import { createProductWithSizes } from '../services/productsService'
import { ProductForm } from '../components/products/ProductForm'

export function AddProductPage() {
  const { profile, settings } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const handleCreate = async (form, sizes) => {
    try {
      const created = await createProductWithSizes(form, sizes, profile)
      toast.success('Product created', `${created.name} (${created.sku}) added to catalog.`)
      navigate(`/products/${created.id}`)
    } catch (err) {
      toast.error('Could not create product', getErrorMessage(err))
      throw err
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/products"
          className="rounded-xl border border-neutral-800 bg-[#1C1C1C] p-2 text-neutral-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Add New Product</h1>
          <p className="text-sm text-neutral-400">
            Create a multi-size clothing line or a unique individual piece.
          </p>
        </div>
      </div>

      <ProductForm
        defaultLowStockThreshold={settings?.default_low_stock_threshold ?? 3}
        currency={settings?.currency || 'EGP'}
        onSubmit={handleCreate}
        onCancel={() => navigate('/products')}
        submitLabel="Create Product"
      />
    </div>
  )
}

