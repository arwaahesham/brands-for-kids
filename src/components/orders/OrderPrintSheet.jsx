import { BrandLogo } from '../ui/BrandLogo'
import { useLanguage } from '../../context/LanguageContext'
import { formatCurrency, formatDateTime } from '../../lib/constants'
import { resolveOrderConfig } from '../../lib/orderConfig'

/**
 * Print-only document for an order. `type` is 'invoice' or 'waybill'.
 * What is shown is controlled from Settings -> Order form & printed documents.
 */
export function OrderPrintSheet({ order, type, settings, currency }) {
  const { t, language } = useLanguage()
  if (!order || !type) return null

  const config = resolveOrderConfig(settings)
  const opt = config.print[type]
  const isWaybill = type === 'waybill'

  const items = order.order_items || []
  const totalPieces = items.reduce((sum, it) => sum + Number(it.quantity || 0), 0)

  const storedFields = Array.isArray(order.custom_fields) ? order.custom_fields : []
  const allowedIds = new Set(
    config.custom_fields
      .filter((f) => (isWaybill ? f.print_waybill : f.print_invoice))
      .map((f) => f.id)
  )
  // Fields deleted from Settings after the order was saved are not printed.
  const customToPrint = opt.custom_fields ? storedFields.filter((f) => allowedIds.has(f.id)) : []

  const showCurrency = (n) => formatCurrency(n, currency, language)
  const brand = settings?.brand_name || t('brand.name')

  return (
    <div className="hidden print-only print-sheet text-[13px] leading-relaxed">
      {/* Header */}
      <div className="flex items-start justify-between border-b border-neutral-400 pb-3">
        <div className="flex items-center gap-3">
          {opt.logo && <BrandLogo size="sm" />}
          <div>
            <h2 className="text-xl font-bold">{brand}</h2>
            {opt.store_phone && settings?.store_phone && <p dir="ltr">{settings.store_phone}</p>}
            {opt.store_address && settings?.store_address && <p>{settings.store_address}</p>}
          </div>
        </div>
        <div className="text-end">
          <p className="text-sm font-bold uppercase tracking-wide">
            {t(`orderConfig.doc_${type}`)}
          </p>
          <p className="font-mono-code text-lg font-bold">{order.order_number}</p>
          {opt.order_date && <p className="text-xs">{formatDateTime(order.created_at, language)}</p>}
          {opt.status && <p className="text-xs">{t(`statuses.${order.status}`)}</p>}
          {opt.moderator && order.assigned_moderator_name && (
            <p className="text-xs">
              {t('orders.moderatorPrefix')} {order.assigned_moderator_name}
            </p>
          )}
        </div>
      </div>

      {/* Customer / recipient */}
      <div className="mt-4 rounded border border-neutral-400 p-3">
        <p className="mb-1 text-xs font-bold uppercase">
          {isWaybill ? t('orderConfig.doc_recipient') : t('orders.customerInfo')}
        </p>
        <p className="text-base font-semibold">{order.customer_name}</p>
        {opt.account_name && order.account_name && (
          <p className="mt-0.5 text-xs text-neutral-700">
            {t('orders.accountPrefix')} {order.account_name}
          </p>
        )}
        <p dir="ltr" className="font-mono-code text-start">
          {order.customer_phone}
        </p>
        {opt.customer_whatsapp && order.customer_whatsapp && (
          <p dir="ltr" className="font-mono-code text-start">
            {t('orders.whatsappPrefix')} {order.customer_whatsapp}
          </p>
        )}
        <p>{order.customer_address}</p>
        {opt.customer_city && order.customer_city && <p>{order.customer_city}</p>}

        {customToPrint.length > 0 && (
          <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 border-t border-neutral-300 pt-2">
            {customToPrint.map((f) => (
              <p key={f.id}>
                <span className="font-semibold">{f.label}: </span>
                {f.value}
              </p>
            ))}
          </div>
        )}
      </div>

      {/* Items */}
      {opt.items_table && (
        <table className="mt-4 w-full border-collapse text-start">
          <thead>
            <tr className="border-b border-neutral-500 text-xs uppercase">
              <th className="py-1.5 text-start">{t('orders.colProduct')}</th>
              {opt.size && <th className="py-1.5 text-start">{t('orders.colSize')}</th>}
              <th className="py-1.5 text-end">{t('orders.colQty')}</th>
              {opt.unit_price && <th className="py-1.5 text-end">{t('orders.colUnitPrice')}</th>}
              {opt.unit_price && <th className="py-1.5 text-end">{t('orders.colTotal')}</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id} className="border-b border-neutral-300">
                <td className="py-1.5">{item.product_name}</td>
                {opt.size && <td className="py-1.5">{item.size_label}</td>}
                <td className="py-1.5 text-end tabular-nums">{item.quantity}</td>
                {opt.unit_price && (
                  <td className="py-1.5 text-end tabular-nums">{showCurrency(item.unit_price)}</td>
                )}
                {opt.unit_price && (
                  <td className="py-1.5 text-end tabular-nums">{showCurrency(item.line_total)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Totals */}
      <div className="mt-3 ms-auto max-w-xs space-y-1">
        {opt.items_table && (
          <div className="flex justify-between text-xs">
            <span>{t('orderConfig.doc_pieces')}</span>
            <span className="tabular-nums">{totalPieces}</span>
          </div>
        )}
        {opt.price_breakdown && (
          <>
            <div className="flex justify-between">
              <span>{t('orders.subtotal')}</span>
              <span className="tabular-nums">{showCurrency(order.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span>{t('orders.shippingFees')}</span>
              <span className="tabular-nums">{showCurrency(order.shipping_fee)}</span>
            </div>
            {Number(order.discount) > 0 && (
              <div className="flex justify-between">
                <span>{t('orders.discount')}</span>
                <span className="tabular-nums">-{showCurrency(order.discount)}</span>
              </div>
            )}
          </>
        )}
        {opt.grand_total && (
          <div className="flex justify-between border-t border-neutral-500 pt-1 text-base font-bold">
            <span>{isWaybill ? t('orderConfig.doc_amountToCollect') : t('orders.finalTotal')}</span>
            <span className="tabular-nums">{showCurrency(order.final_total)}</span>
          </div>
        )}
      </div>

      {opt.notes && order.notes && (
        <div className="mt-4 rounded border border-neutral-400 p-3">
          <p className="text-xs font-bold uppercase">{t('orders.orderNotes')}</p>
          <p>{order.notes}</p>
        </div>
      )}

      {opt.footer_text && (
        <p className="mt-6 whitespace-pre-line border-t border-neutral-300 pt-3 text-center text-xs">
          {opt.footer_text}
        </p>
      )}
    </div>
  )
}
