import { STATUS_META, MOVEMENT_TYPE_META } from '../../lib/constants'

export function OrderStatusBadge({ status }) {
  const meta = STATUS_META[status] || {
    label: status,
    badgeClass: 'bg-neutral-800 text-neutral-300 border-neutral-700',
    dotClass: 'bg-neutral-400',
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
      {meta.label}
    </span>
  )
}

export function StockLevelBadge({ quantity, threshold = 3 }) {
  if (quantity <= 0) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-500/15 px-2.5 py-0.5 text-xs font-medium text-red-400">
        Out of Stock
      </span>
    )
  }
  if (quantity <= threshold) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/15 px-2.5 py-0.5 text-xs font-medium text-orange-400">
        Low Stock ({quantity})
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
      In Stock ({quantity})
    </span>
  )
}

export function MovementTypeBadge({ type }) {
  const meta = MOVEMENT_TYPE_META[type] || {
    label: type,
    badgeClass: 'bg-neutral-800 text-neutral-300 border-neutral-700',
  }
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  )
}

