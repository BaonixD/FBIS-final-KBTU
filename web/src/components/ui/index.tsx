import { animate, motion, useInView, useMotionValue, useTransform, type HTMLMotionProps } from 'motion/react'
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { cn } from '../../lib/cn'

/* ---------- Card ---------- */
export function Card({ className, children, ...rest }: HTMLMotionProps<'div'>) {
  return (
    <motion.div
      variants={fadeUp}
      className={cn('rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.04)]', className)}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export function CardHeader({ title, hint, right }: { title: ReactNode; hint?: ReactNode; right?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5">
      <div>
        <h3 className="text-sm font-medium text-zinc-900">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
      </div>
      {right}
    </div>
  )
}

/* ---------- Motion helpers ---------- */
export const fadeUp = {
  hidden: { opacity: 0, y: 12, filter: 'blur(4px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { type: 'spring' as const, stiffness: 260, damping: 26 } },
}

export function Stagger({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      animate="show"
      variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06, delayChildren: delay } } }}
    >
      {children}
    </motion.div>
  )
}

/* ---------- Button ---------- */
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
  size?: 'sm' | 'md'
  shimmer?: boolean
}
export function Button({ variant = 'secondary', size = 'md', shimmer, className, children, ...rest }: BtnProps) {
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-all active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
        size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm',
        variant === 'primary' && 'bg-zinc-900 text-white shadow-sm hover:bg-zinc-800',
        variant === 'secondary' && 'border border-zinc-200 bg-white text-zinc-800 hover:border-zinc-300 hover:bg-zinc-50',
        variant === 'ghost' && 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900',
        variant === 'danger' && 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100',
        variant === 'success' && 'bg-emerald-600 text-white shadow-sm hover:bg-emerald-500',
        shimmer && 'shimmer',
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

/* ---------- Badge ---------- */
export function Badge({
  tone = 'zinc',
  children,
  className,
  dot,
}: {
  tone?: 'zinc' | 'green' | 'red' | 'amber' | 'indigo' | 'dark'
  children: ReactNode
  className?: string
  dot?: boolean
}) {
  const tones = {
    zinc: 'bg-zinc-100 text-zinc-700 ring-zinc-200',
    green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    red: 'bg-rose-50 text-rose-700 ring-rose-200',
    amber: 'bg-amber-50 text-amber-800 ring-amber-200',
    indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    dark: 'bg-zinc-900 text-white ring-zinc-900',
  }
  const dots = { zinc: 'bg-zinc-400', green: 'bg-emerald-500', red: 'bg-rose-500', amber: 'bg-amber-500', indigo: 'bg-indigo-500', dark: 'bg-white' }
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset', tones[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', dots[tone])} />}
      {children}
    </span>
  )
}

/* ---------- NumberTicker: counts up when it scrolls into view ---------- */
export function NumberTicker({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  className,
}: {
  value: number
  decimals?: number
  suffix?: string
  prefix?: string
  className?: string
}) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) =>
    prefix + new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v) + suffix,
  )
  useEffect(() => {
    if (!inView) return
    const c = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] })
    return () => c.stop()
  }, [inView, value, mv])
  return <motion.span ref={ref} className={cn('tabular-nums', className)}>{text}</motion.span>
}

/* ---------- Segmented control with sliding pill ---------- */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode }[]
}) {
  const id = useId()
  return (
    <div className="inline-flex rounded-xl border border-zinc-200 bg-white p-1 text-sm">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cn('relative rounded-lg px-3 py-1.5 font-medium transition-colors', value === o.value ? 'text-white' : 'text-zinc-500 hover:text-zinc-900')}
        >
          {value === o.value && (
            <motion.span layoutId={`seg-${id}`} className="absolute inset-0 rounded-lg bg-zinc-900" transition={{ type: 'spring', stiffness: 400, damping: 32 }} />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}

/* ---------- Sparkline ---------- */
export function Sparkline({ data, color = '#18181b' }: { data: number[]; color?: string }) {
  const id = useId().replace(/:/g, '')
  const rows = data.map((v, i) => ({ i, v }))
  return (
    <div className="h-10 w-full">
      <ResponsiveContainer>
        <AreaChart data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`sp${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke={color} strokeWidth={1.5} fill={`url(#sp${id})`} isAnimationActive animationDuration={1200} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

/* ---------- Page header ---------- */
export function PageHeader({ eyebrow, title, children, right }: { eyebrow?: string; title: string; children?: ReactNode; right?: ReactNode }) {
  const [more, setMore] = useState(false) // on a phone the description starts as two lines; a tap shows all of it
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-8"
    >
      <div className="max-w-2xl">
        {eyebrow && <div className="mb-1.5 text-[11px] font-medium tracking-wide text-zinc-500 uppercase sm:mb-2 sm:text-xs">{eyebrow}</div>}
        <h1 className="text-[24px] font-semibold tracking-tight text-zinc-950 sm:text-[28px]">{title}</h1>
        {children && (
          <p onClick={() => setMore((m) => !m)} className={cn('mt-1.5 text-sm leading-relaxed text-zinc-500 sm:mt-2 sm:line-clamp-none', !more && 'line-clamp-2')}>
            {children}
          </p>
        )}
      </div>
      {right}
    </motion.div>
  )
}

/* ---------- Skeleton ---------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-xl bg-zinc-200/60', className)} />
}

export function PageSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-10 w-72" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-32" />
        ))}
      </div>
      <Skeleton className="h-80" />
    </div>
  )
}

/* ---------- Progress bar that grows in ---------- */
export function Bar({ value, max, tone = 'dark' }: { value: number; max: number; tone?: 'dark' | 'green' | 'red' | 'amber' }) {
  const colors = { dark: 'bg-zinc-900', green: 'bg-emerald-500', red: 'bg-rose-500', amber: 'bg-amber-500' }
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100">
      <motion.div
        className={cn('h-full rounded-full', colors[tone])}
        initial={{ width: 0 }}
        animate={{ width: `${Math.max(0, Math.min(100, (100 * value) / (max || 1)))}%` }}
        transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  )
}

/* ---------- Chart tooltip ---------- */
export function ChartTip({
  active,
  payload,
  label,
  fmt,
}: {
  active?: boolean
  payload?: { name: string; value: number; color: string }[]
  label?: string
  fmt?: (v: number, name: string) => string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-xl border border-zinc-200 bg-white/95 px-3 py-2 text-xs shadow-lg backdrop-blur">
      {label && <div className="mb-1 font-medium text-zinc-900">{label}</div>}
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-zinc-600">
          <span className="size-2 rounded-full" style={{ background: p.color }} />
          <span>{p.name}</span>
          <span className="ml-auto pl-3 font-medium text-zinc-900 tabular-nums">{fmt ? fmt(p.value, p.name) : p.value}</span>
        </div>
      ))}
    </div>
  )
}
