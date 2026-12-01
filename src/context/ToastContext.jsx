import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'

const ToastContext = createContext(null)

const TOAST_STYLES = {
  success: {
    container: 'border-emerald-500/40 bg-[#1C1C1C] text-white',
    icon: CheckCircle2,
    iconClass: 'text-emerald-400',
  },
  error: {
    container: 'border-red-500/40 bg-[#1C1C1C] text-white',
    icon: XCircle,
    iconClass: 'text-red-400',
  },
  warning: {
    container: 'border-orange-500/40 bg-[#1C1C1C] text-white',
    icon: AlertTriangle,
    iconClass: 'text-orange-400',
  },
  info: {
    container: 'border-[#FFD600]/40 bg-[#1C1C1C] text-white',
    icon: Info,
    iconClass: 'text-[#FFD600]',
  },
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const addToast = useCallback(
    (type, title, message = '', duration = 4500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setToasts((prev) => [...prev, { id, type, title, message }])
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration)
      }
    },
    [removeToast]
  )

   const toast = useMemo(
    () => ({
      success: (title, message) => addToast('success', title, message),
      error: (title, message) => addToast('error', title, message, 6000),
      warning: (title, message) => addToast('warning', title, message, 5000),
      info: (title, message) => addToast('info', title, message),
    }),
    [addToast]
  )

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0 no-print"
      >
        {toasts.map((item) => {
          const style = TOAST_STYLES[item.type] || TOAST_STYLES.info
          const Icon = style.icon
          return (
            <div
              key={item.id}
              className={`animate-fade-in flex items-start gap-3 rounded-xl border p-4 shadow-2xl shadow-black/60 ${style.container}`}
            >
              <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${style.iconClass}`} />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white">{item.title}</p>
                {item.message && (
                  <p className="mt-0.5 text-xs text-neutral-300 leading-relaxed">{item.message}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(item.id)}
                className="rounded-lg p-1 text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-white"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within a ToastProvider')
  return ctx
}

