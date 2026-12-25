import { CircleCheck, Info, LoaderCircle, OctagonAlert, TriangleAlert, X, type LucideIcon } from 'lucide-react'
import {
  useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode,
  type SelectHTMLAttributes,
} from 'react'
import { useApp } from '../context/AppContext'

const VARIANTS = {
  primary: 'bg-[#1d6ff2] text-white hover:bg-[#185fd2]',
  secondary: 'border border-line bg-surface text-ink hover:bg-raised',
  ghost: 'text-muted hover:bg-raised hover:text-ink',
  danger: 'bg-[#b3261e] text-white hover:bg-[#981f18]',
  amber: 'bg-amber text-navy hover:bg-[#ffbf47]',
  onNavy: 'border border-white/25 text-white hover:bg-white/10',
}

export const buttonClass = (variant: keyof typeof VARIANTS = 'primary') =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-55 ${VARIANTS[variant]}`

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: keyof typeof VARIANTS
  busy?: boolean
  icon?: LucideIcon
}

export function Button({ variant = 'primary', busy, icon: Icon, className = '', children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={`${buttonClass(variant)} ${className}`} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {busy ? <LoaderCircle size={17} className="animate-spin" aria-hidden /> : Icon && <Icon size={17} aria-hidden />}
      {children}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className = '', ...rest }: { icon: LucideIcon; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} className={`text-muted hover:bg-raised hover:text-ink grid size-11 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-40 ${className}`} {...rest}>
      <Icon size={18} aria-hidden />
    </button>
  )
}

export function Card({ title, note, action, children, className = '', tour }: { tour?: string; title?: string; note?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section data-tour={tour} className={`border-line bg-surface min-w-0 rounded-2xl border p-4 sm:p-5 ${className}`}>
      {title && (
        <header className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {note && <p className="text-muted mt-0.5 text-sm">{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, note, children }: { label: string; value: string | null; note: string; children?: ReactNode }) {
  return (
    <div className="border-line bg-surface flex flex-col rounded-2xl border p-4 sm:p-5">
      <h2 className="text-muted text-sm font-medium">{label}</h2>
      <p className={`mt-1.5 text-xl font-bold tracking-tight tabular-nums sm:text-2xl ${value === null ? 'text-muted' : ''}`}>{value ?? '–'}</p>
      {children}
      <p className="text-muted mt-auto pt-1.5 text-xs leading-relaxed sm:text-sm">{note}</p>
    </div>
  )
}

export function PageHeader({ title, intro, action }: { title: string; intro: string; action?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted mt-1 text-sm sm:text-base">{intro}</p>
      </div>
      {action}
    </header>
  )
}

/** Label, hint and error around a control. The children function receives the ids to attach. */
function Field({ label, hint, error, optional, children }: {
  label: string
  hint?: string
  error?: string
  optional?: boolean
  children: (props: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode
}) {
  const { t } = useApp()
  const id = useId()
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
        {optional && <span className="text-muted font-normal"> ({t.common.optional})</span>}
      </label>
      {children({ id, 'aria-describedby': describedBy, 'aria-invalid': Boolean(error) })}
      {error && <p id={`${id}-error`} className="text-bad-ink mt-1 text-sm">{error}</p>}
      {hint && <p id={`${id}-hint`} className="text-muted mt-1 text-xs leading-relaxed">{hint}</p>}
    </div>
  )
}

interface FieldExtras {
  label: string
  hint?: string
  error?: string
  optional?: boolean
}

export function TextField({ label, hint, error, optional, onChange, value, ...rest }: FieldExtras & {
  value: string
  onChange: (value: string) => void
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value'>) {
  return (
    <Field {...{ label, hint, error, optional }}>
      {(props) => <input className="input" value={value} onChange={(event) => onChange(event.target.value)} {...rest} {...props} />}
    </Field>
  )
}

/** Text input with a numeric keypad, so partly typed numbers are never lost. */
export function NumberField(props: Parameters<typeof TextField>[0]) {
  return <TextField inputMode="decimal" autoComplete="off" {...props} />
}

export function SelectField({ label, hint, error, optional, onChange, value, options, ...rest }: FieldExtras & {
  value: string
  onChange: (value: string) => void
  options: [value: string, label: string][]
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange' | 'value'>) {
  return (
    <Field {...{ label, hint, error, optional }}>
      {(props) => (
        <select className="input" value={value} onChange={(event) => onChange(event.target.value)} {...rest} {...props}>
          {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
      )}
    </Field>
  )
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = useApp()
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref} aria-labelledby={id}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onMouseDown={(event) => event.target === ref.current && onClose()}
      className="bg-surface text-ink enter m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-2xl p-0 shadow-2xl"
    >
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={id} className="text-lg font-semibold">{title}</h2>
          <IconButton icon={X} label={t.common.close} onClick={onClose} className="-mr-2" />
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirm({ title, note, action, onConfirm, onClose }: { title: string; note: string; action: string; onConfirm: () => Promise<void>; onClose: () => void }) {
  const { t } = useApp()
  const [busy, setBusy] = useState(false)
  return (
    <Modal title={title} onClose={onClose}>
      <p className="text-muted mb-5 text-sm">{note}</p>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>{t.common.cancel}</Button>
        <Button variant="danger" busy={busy} onClick={async () => { setBusy(true); await onConfirm(); setBusy(false) }}>{action}</Button>
      </div>
    </Modal>
  )
}

export function Empty({ icon: Icon, title, note, action }: { icon: LucideIcon; title: string; note: string; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-4 py-10 text-center">
      <span className="bg-brand-soft text-brand-ink mb-4 grid size-14 place-items-center rounded-2xl"><Icon size={26} aria-hidden /></span>
      <h2 className="font-semibold">{title}</h2>
      <p className="text-muted mt-1 mb-5 text-sm">{note}</p>
      {action}
    </div>
  )
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const { t } = useApp()
  return (
    <div role="alert" className="border-line bg-surface mx-auto max-w-md rounded-2xl border p-8 text-center">
      <TriangleAlert className="text-warn mx-auto mb-3" aria-hidden />
      <h2 className="font-semibold">{t.errors.title}</h2>
      <p className="text-muted mt-1 mb-5 text-sm">{t.errors.connection}</p>
      <Button onClick={onRetry}>{t.common.retry}</Button>
    </div>
  )
}

export function PageSkeleton() {
  const { t } = useApp()
  return (
    <div role="status" aria-label={t.common.loading} className="animate-pulse space-y-4">
      <div className="bg-line h-8 w-52 rounded-lg" />
      <div className="bg-line h-52 rounded-2xl" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => <div key={index} className="bg-line h-28 rounded-2xl" />)}
      </div>
    </div>
  )
}

const TONES = {
  critical: ['bg-bad-soft text-bad-ink', OctagonAlert], warning: ['bg-warn-soft text-warn-ink', TriangleAlert],
  good: ['bg-good-soft text-good-ink', CircleCheck], info: ['bg-brand-soft text-brand-ink', Info],
} as const
export type Tone = keyof typeof TONES

export function Notice({ tone = 'info', children }: { tone?: Tone; children: ReactNode }) {
  const [style, Icon] = TONES[tone]
  return (
    <div className={`flex gap-2.5 rounded-xl px-3.5 py-3 text-sm leading-relaxed ${style}`}>
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

export function Badge({ tone, children }: { tone: Tone | 'plain'; children: ReactNode }) {
  const style = tone === 'plain' ? 'bg-raised text-muted border border-line' : TONES[tone][0]
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${style}`}>{children}</span>
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string][]; value: T; onChange: (value: T) => void }) {
  return (
    <div className="border-line mb-5 flex gap-1 overflow-x-auto border-b">
      {tabs.map(([key, label]) => (
        <button key={key} type="button" aria-current={key === value ? 'page' : undefined} onClick={() => onChange(key)}
          className={`-mb-px min-h-11 border-b-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors ${key === value ? 'border-brand text-ink' : 'text-muted hover:text-ink border-transparent'}`}>
          {label}
        </button>
      ))}
    </div>
  )
}

export function Table({ head, rows, numeric = [] }: { head: string[]; rows: ReactNode[][]; numeric?: number[] }) {
  const align = (index: number) => (numeric.includes(index) ? 'text-right tabular-nums' : 'text-left')
  return (
    <div className="-mx-4 overflow-x-auto px-4 sm:-mx-5 sm:px-5">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-line border-b">
            {head.map((text, index) => <th key={index} scope="col" className={`text-muted py-2 pr-4 font-medium whitespace-nowrap last:pr-0 ${align(index)}`}>{text}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-line border-b last:border-0">
              {row.map((cell, column) => <td key={column} className={`py-2.5 pr-4 whitespace-nowrap last:pr-0 ${align(column)}`}>{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function ToastView() {
  const { toast } = useApp()
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 lg:bottom-6">
      {toast && (
        <div key={toast.id} className={`enter flex max-w-md items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${toast.bad ? 'bg-[#b3261e]' : 'bg-navy-2'}`}>
          {toast.bad ? <TriangleAlert size={17} aria-hidden /> : <CircleCheck size={17} aria-hidden />}
          {toast.text}
        </div>
      )}
    </div>
  )
}
