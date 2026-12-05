import { Loader2 } from 'lucide-react'
import { useLanguage } from '../../context/LanguageContext'

export function LoadingSpinner({ fullScreen = false, label }) {
  const { t } = useLanguage()
  const resolvedLabel = label ?? t('common.loading')

  if (fullScreen) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#111111] text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#FFD600]/10 border border-[#FFD600]/30">
            <Loader2 className="h-6 w-6 animate-spin text-[#FFD600]" />
          </div>
          <p className="text-sm font-medium text-neutral-400">{resolvedLabel}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col items-center justify-center py-16 text-neutral-400">
      <Loader2 className="h-7 w-7 animate-spin text-[#FFD600]" />
      {resolvedLabel && <p className="mt-3 text-sm">{resolvedLabel}</p>}
    </div>
  )
}
