import { AlertTriangle, Check, Info, X } from 'lucide-react'
import type { ReactElement } from 'react'
import { useUiStore } from '../store/ui'

export function Toasts(): ReactElement {
  const toasts = useUiStore(s => s.toasts)
  const dismiss = useUiStore(s => s.dismissToast)

  return (
    <div className="toasts">
      {toasts.map(t => (
        <div key={t.id} className={`toast ${t.kind}`}>
          {t.kind === 'success' ? (
            <Check size={13} color="var(--ok)" />
          ) : t.kind === 'error' ? (
            <AlertTriangle size={13} color="var(--danger)" />
          ) : (
            <Info size={13} color="var(--accent)" />
          )}
          <span>{t.message}</span>
          {t.action ? (
            <button
              className="toast-action"
              onClick={() => {
                t.action?.run()
                dismiss(t.id)
              }}
            >
              {t.action.label}
            </button>
          ) : null}
          <button className="close" aria-label="Cerrar aviso" onClick={() => dismiss(t.id)}>
            <X size={12} />
          </button>
        </div>
      ))}
    </div>
  )
}
