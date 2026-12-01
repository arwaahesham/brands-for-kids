import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { getErrorMessage } from '../lib/supabase'
import { createOrderAtomic } from '../services/ordersService'
import { fetchCustomerById } from '../services/customersService'
import { OrderForm } from '../components/orders/OrderForm'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'

export function CreateOrderPage() {
  const { user, settings } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const prefillCustomerId = searchParams.get('customerId')

  const [prefillCustomer, setPrefillCustomer] = useState(null)
  const [loadingPrefill, setLoadingPrefill] = useState(Boolean(prefillCustomerId))

  useEffect(() => {
    if (!prefillCustomerId) return
    fetchCustomerById(prefillCustomerId)
      .then((c) => setPrefillCustomer(c))
      .catch(() => {})
      .finally(() => setLoadingPrefill(false))
  }, [prefillCustomerId])

  const handleCreate = async (payload) => {
    try {
      const orderId = await createOrderAtomic(payload)
      toast.success('Order created', 'Order saved and inventory updated accurately.')
      navigate(`/orders/${orderId}`)
    } catch (err) {
      toast.error('Could not create order', getErrorMessage(err))
      throw err
    }
  }

  if (loadingPrefill) {
    return <LoadingSpinner label="Preparing order form..." />
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Link
          to="/orders"
          className="rounded-xl border border-neutral-800 bg-[#1C1C1C] p-2 text-neutral-400 transition-colors hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white">Create New Order</h1>
          <p className="text-sm text-neutral-400">
            Enter customer phone to reuse existing records, pick items, and submit.
          </p>
        </div>
      </div>

      <OrderForm
        prefillCustomer={prefillCustomer}
        currentUserId={user?.id}
        defaultShippingFee={settings?.default_shipping_fee ?? 60}
        currency={settings?.currency || 'EGP'}
        onSubmit={handleCreate}
        onCancel={() => navigate('/orders')}
        submitLabel="Create Order"
      />
    </div>
  )
}

