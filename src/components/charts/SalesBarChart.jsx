import { useState } from 'react'
import { formatCurrency } from '../../lib/constants'
import { useLanguage } from '../../context/LanguageContext'

export function SalesBarChart({ data = [], currency = 'EGP', height = 220 }) {
  const [hoveredIdx, setHoveredIdx] = useState(null)
  const { t, language } = useLanguage()

  if (!data.length) {
    return (
      <div
        style={{ height }}
        className="flex items-center justify-center text-xs text-neutral-500"
      >
        {t('dashboard.noSalesData')}
      </div>
    )
  }

  const maxVal = Math.max(1, ...data.map((d) => d.revenue))

  return (
    <div className="w-full">
      <div
        style={{ height }}
        className="relative flex items-end gap-1.5 sm:gap-2 border-b border-neutral-800 pb-2 pt-8"
      >
        {data.map((item, idx) => {
          const pct = Math.max(4, Math.round((item.revenue / maxVal) * 100))
          const isHovered = hoveredIdx === idx
          return (
            <div
              key={item.key || item.label}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="group relative flex h-full flex-1 flex-col items-center justify-end"
            >
              {isHovered && (
                <div className="pointer-events-none absolute -top-2 z-20 -translate-y-full whitespace-nowrap rounded-lg border border-neutral-700 bg-[#111111] px-2.5 py-1.5 text-[11px] shadow-xl">
                  <p className="font-semibold text-white">{item.fullLabel || item.label}</p>
                  <p className="text-[#FFD600] tabular-nums">
                    {formatCurrency(item.revenue, currency, language)}
                  </p>
                  <p className="text-neutral-400 tabular-nums">
                    {item.orders} {t('dashboard.ordersCountLabel')}
                  </p>
                </div>
              )}
              <div
                style={{ height: `${item.revenue === 0 ? 3 : pct}%` }}
                className={`w-full max-w-[34px] rounded-t-md transition-all duration-200 ${
                  item.revenue === 0
                    ? 'bg-neutral-800/70'
                    : isHovered
                      ? 'bg-[#FFD600]'
                      : 'bg-[#FFD600]/80 hover:bg-[#FFD600]'
                }`}
              />
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex items-center justify-between gap-1 text-[10px] text-neutral-500">
        {data.map((item, idx) => {
          const showLabel =
            data.length <= 10 ||
            idx === 0 ||
            idx === data.length - 1 ||
            idx % Math.ceil(data.length / 7) === 0
          return (
            <span key={item.key || idx} className="flex-1 truncate text-center">
              {showLabel ? item.label : ''}
            </span>
          )
        })}
      </div>
    </div>
  )
}
