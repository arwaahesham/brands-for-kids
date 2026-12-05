import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  MOVEMENT_TYPE_META,
  STATUS_META,
  getStockStatus,
} from '../../lib/constants'
import { useLanguage } from '../../context/LanguageContext'

export function OrderStatusBadge({ status }) {
  const { t } = useLanguage()
  const meta = STATUS_META[status] || {
    label: status,
    badgeClass: 'bg-neutral-800 text-neutral-300 border-neutral-700',
    dotClass: 'bg-neutral-400',
  }

  const label = STATUS_META[status] ? t(`statuses.${status}`) : status

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {label}
    </span>
  )
}

export function StockLevelBadge({ quantity, threshold = DEFAULT_LOW_STOCK_THRESHOLD }) {
  const { t } = useLanguage()
  const status = getStockStatus(quantity, threshold)

  if (status === 'out_of_stock') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-400">
        {t('stock.outOfStock')}
      </span>
    )
  }
  if (status === 'low_stock') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/15 px-2.5 py-0.5 text-xs font-medium text-orange-400">
        {t('stock.lowStock')} ({quantity})
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
      {t('stock.inStock')} ({quantity})
    </span>
  )
}

export function MovementTypeBadge({ type }) {
  const { t } = useLanguage()
  const meta = MOVEMENT_TYPE_META[type] || {
    label: type,
    badgeClass: 'bg-neutral-800 text-neutral-300 border-neutral-700',
  }
  const label = MOVEMENT_TYPE_META[type] ? t(`movements.${type}`) : type

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      {label}
    </span>
  )
}
