import { Minus, Plus, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'

type Variant = 'primary' | 'secondary' | 'sos' | 'brigada' | 'oficial' | 'ghost'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-principal text-on-principal hover:brightness-110',
  secondary: 'border-2 border-principal text-tinta hover:bg-superficie-2',
  sos: 'bg-senal text-white display-tight text-[17px] hover:brightness-110',
  brigada: 'bg-chaleco text-[#10231F] hover:brightness-105',
  oficial: 'bg-crecida text-white hover:brightness-110',
  ghost: 'text-tinta-suave hover:bg-superficie-2 hover:text-tinta',
}

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  icon?: LucideIcon
  busy?: boolean
}

export function Button({ variant = 'primary', icon: Icon, busy, className = '', children, disabled, ...rest }: BtnProps) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-control px-4 font-bold transition duration-150 active:scale-[.97] disabled:cursor-not-allowed disabled:bg-superficie-2 disabled:text-tinta-suave disabled:active:scale-100 ${VARIANTS[variant]} ${className}`}
    >
      {busy ? <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden /> : Icon ? <Icon size={18} aria-hidden /> : null}
      {children}
    </button>
  )
}

export function Tag({ tone = 'neutral', icon: Icon, children }: { tone?: 'ok' | 'oficial' | 'brig' | 'neutral' | 'alerta'; icon?: LucideIcon; children: ReactNode }) {
  const tones = {
    ok: 'bg-ok-fondo text-ok-tinta',
    oficial: 'bg-oficial-fondo text-oficial-tinta',
    brig: 'bg-brig-fondo text-brig-tinta',
    neutral: 'bg-superficie-2 text-tinta-suave',
    alerta: 'bg-senal/12 text-senal-texto',
  }
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-bold ${tones[tone]}`}>
      {Icon && <Icon size={14} aria-hidden />}
      {children}
    </span>
  )
}

export function Meter({ value, max, muted }: { value: number; max: number; muted?: boolean }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="h-2 overflow-hidden rounded-full bg-superficie-2" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-label="Ocupación">
      <div className={`h-full rounded-full ${muted ? 'bg-tinta-suave/50' : 'bg-guadua'}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Stepper({ value, min, max, onChange, label, busy }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string; busy?: boolean }) {
  const btn = 'grid size-12 place-items-center rounded-control border border-linea bg-superficie-2 text-tinta disabled:opacity-40'
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={busy || value <= min} aria-label={`Quitar uno en ${label.toLowerCase()}`}>
        <Minus size={18} aria-hidden />
      </button>
      <span className="display-tight min-w-10 text-center text-2xl tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={busy || value >= max} aria-label={`Sumar uno en ${label.toLowerCase()}`}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  )
}

export function Field({ id, label, hint, error, children }: { id: string; label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[15px] font-bold">{label}</label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-bold text-senal-texto">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-tinta-suave">{hint}</p>
      ) : null}
    </div>
  )
}

export const inputCls =
  'min-h-12 w-full rounded-control border border-linea bg-superficie px-3.5 text-tinta placeholder:text-tinta-suave/70 focus:border-crecida aria-[invalid=true]:border-senal'

export function Empty({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-card bg-superficie p-5">
      <span className="grid size-12 place-items-center rounded-control bg-superficie-2 text-principal"><Icon size={22} aria-hidden /></span>
      <h3 className="display-tight text-lg">{title}</h3>
      {children && <p className="text-tinta-suave">{children}</p>}
      {action}
    </div>
  )
}
