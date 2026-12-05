import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

export function Pagination({ page, pageSize, totalCount, onPageChange }) {
  const { t } = useLanguage()
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  if (totalCount <= pageSize) return null

  const start = (page - 1) * pageSize + 1
  const end = Math.min(page * pageSize, totalCount)

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-neutral-800 px-4 py-3 sm:flex-row">
      <p className="text-xs text-neutral-400 tabular-nums">
        {t('common.showing')} <span className="font-medium text-white">{start}</span> {t('common.to')}{' '}
        <span className="font-medium text-white">{end}</span> {t('common.of')}{' '}
        <span className="font-medium text-white">{totalCount}</span> {t('common.results')}
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-neutral-800 bg-[#111111] px-3 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:border-neutral-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" />
          {t('common.prev')}
        </button>
        <span className="px-2 text-xs text-neutral-400 tabular-nums">
          {t('common.page')} <span className="font-medium text-white">{page}</span> / {totalPages}
        </span>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 rounded-lg border border-neutral-800 bg-[#111111] px-3 py-1.5 text-xs font-medium text-neutral-300 transition-colors hover:border-neutral-700 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
        >
          {t('common.next')}
          <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" />
        </button>
      </div>
    </div>
  )
}
