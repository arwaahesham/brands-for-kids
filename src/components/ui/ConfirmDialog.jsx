import { AlertTriangle, Loader2 } from 'lucide-react'
import { Modal } from './Modal'
import { useLanguage } from '../../context/LanguageContext'

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  variant = 'danger',
  loading = false,
}) {
  const { t } = useLanguage()

  const btnClass =
    variant === 'danger'
      ? 'bg-red-600 text-white hover:bg-red-500'
      : 'bg-[#FFD600] text-[#111111] hover:bg-[#e6c000]'

  return (
    <Modal
      open={open}
      onClose={loading ? () => {} : onClose}
      title={title || t('common.confirm')}
      maxWidth="max-w-md"
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            variant === 'danger' ? 'bg-red-500/15 text-red-400' : 'bg-orange-500/15 text-orange-400'
          }`}
        >
          <AlertTriangle className="h-5 w-5" />
        </div>
        <p className="text-sm text-neutral-300 leading-relaxed">{message}</p>
      </div>

      <div className="mt-6 flex items-center justify-end gap-3">
        <button
          type="button"
          disabled={loading}
          onClick={onClose}
          className="rounded-xl border border-neutral-700 bg-neutral-800/70 px-4 py-2 text-sm font-medium text-neutral-200 transition-colors hover:bg-neutral-800 disabled:opacity-50"
        >
          {t('common.cancel')}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={onConfirm}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 ${btnClass}`}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {confirmLabel || t('common.confirm')}
        </button>
      </div>
    </Modal>
  )
}
