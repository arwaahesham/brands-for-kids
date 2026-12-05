import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useLanguage } from '../context/LanguageContext'
import { getLowStockThreshold } from '../lib/constants'
import { getErrorMessage } from '../lib/supabase'
import { createProductWithSizes } from '../services/productsService'
import { ProductForm } from '../components/products/ProductForm'

export function AddProductPage() {
  const { profile, settings } = useAuth()
  const toast = useToast()
  const { t } = useLanguage()
  const navigate = useNavigate()

  const handleCreate = async (form, sizes) => {
    try {
      const created = await createProductWithSizes(form, sizes, profile)
      toast.success(
        t('products.createdToastTitle'),
        t('products.createdToastDesc', { name: created.name, sku: created.sku })
      )
      navigate(`/products/${created.id}`)
    } catch (err) {
      toast.error(t('products.createErrorTitle'), getErrorMessage(err, t))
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
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">{t('products.addTitle')}</h1>
          <p className="text-sm text-neutral-400">{t('products.addSubtitle')}</p>
        </div>
      </div>

      <ProductForm
        defaultLowStockThreshold={getLowStockThreshold(settings)}
        currency={settings?.currency || 'EGP'}
        onSubmit={handleCreate}
        onCancel={() => navigate('/products')}
        submitLabel={t('products.createButton')}
      />
    </div>
  )
}
