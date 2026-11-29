import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import type { DialogName } from '../../store/ui'
import { useUiStore } from '../../store/ui'

export type ModalSize = 'normal' | 'wide' | 'large'

export function ModalShell({
  name,
  title,
  subtitle,
  icon,
  size = 'normal',
  className,
  children,
  footer,
  onClose
}: {
  name: DialogName
  title: string
  subtitle?: string
  icon?: ReactElement
  size?: ModalSize
  className?: string
  children: ReactNode
  footer?: ReactNode
  onClose?: () => void
}): ReactElement {
  const open = useUiStore(s => s.dialogs[name])
  const close = (): void => {
    useUiStore.getState().closeDialog(name)
    onClose?.()
  }

  return (
    <Dialog.Root open={open} onOpenChange={v => (v ? null : close())}>
      <Dialog.Portal>
        <Dialog.Overlay className="dialog-overlay" />
        <Dialog.Content
          className={`dialog-content ${size === 'wide' ? 'wide' : ''} ${
            size === 'large' ? 'large' : ''
          } ${className ?? ''}`}
          aria-describedby={undefined}
        >
          <Dialog.Title className="dialog-title">
            {icon}
            {title}
          </Dialog.Title>
          {subtitle ? <div className="dialog-sub">{subtitle}</div> : null}
          <Dialog.Close className="dialog-close" aria-label="Cerrar">
            <X size={14} />
          </Dialog.Close>
          {children}
          {footer ? <div className="dialog-footer">{footer}</div> : null}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
