import type { ReactElement, ReactNode } from 'react'

export function Section({
  title,
  children,
  icon,
  action
}: {
  title: string
  children: ReactNode
  icon?: ReactNode
  action?: ReactNode
}): ReactElement {
  return (
    <div className="insp-section">
      <div className="insp-label">
        {icon}
        {title}
        <span className="spacer" />
        {action}
      </div>
      {children}
    </div>
  )
}

export function Switch({
  on,
  onChange
}: {
  on: boolean
  onChange: (v: boolean) => void
}): ReactElement {
  return (
    <button
      className={`switch ${on ? 'on' : ''}`}
      onClick={() => onChange(!on)}
      aria-pressed={on}
      type="button"
    />
  )
}

export function OptionRow({
  title,
  description,
  on,
  onChange
}: {
  title: string
  description: string
  on: boolean
  onChange: (v: boolean) => void
}): ReactElement {
  return (
    <div className="opt-row">
      <div>
        <div className="opt-title">{title}</div>
        <div className="opt-desc">{description}</div>
      </div>
      <Switch on={on} onChange={onChange} />
    </div>
  )
}
