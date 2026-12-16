import { AnimatePresence, motion } from 'motion/react'
import {
  BrainCircuit,
  Clock,
  Database,
  Download,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  MoreHorizontal,
  PackageCheck,
  RotateCcw,
  Sparkles,
  ShoppingBasket,
  Tags,
  Truck,
  UsersRound,
} from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Role } from '../lib/auth'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { api, post, type Meta, type Result } from '../lib/api'
import { AlertsBell } from './AlertsBell'
import { InstallApp } from './InstallApp'
import LangSwitch from './LangSwitch'
import { canSee, ROLE_LABEL, useAuth, useUser } from '../lib/auth'
import { tr } from '../lib/i18n'
import { cn } from '../lib/cn'

const MetaCtx = createContext<{ meta: Meta | null; refresh: () => void }>({ meta: null, refresh: () => {} })
export const useMeta = () => useContext(MetaCtx)

const NAV_ALL = [
  { to: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, group: 'Overview' },
  { to: '/import', label: 'Import orders', short: 'Import', icon: Download, group: 'Operations' },
  { to: '/orders', label: 'Orders', short: 'Orders', icon: ListOrdered, group: 'Operations' },
  { to: '/queue', label: 'Pack queue', short: 'Queue', icon: PackageCheck, group: 'Operations', badge: 'to_pack' as const },
  { to: '/products', label: 'Products & margin', short: 'Products', icon: Tags, group: 'Operations' },
  { to: '/reorder', label: 'Reorder', short: 'Reorder', icon: ShoppingBasket, group: 'Operations', badge: 'drafts' as const },
  { to: '/suppliers', label: 'Suppliers', short: 'Suppliers', icon: Truck, group: 'Operations' },
  { to: '/assistant', label: 'AI assistant', short: 'AI', icon: Sparkles, group: 'Insight' },
  { to: '/forecast', label: 'AI forecast', short: 'Forecast', icon: BrainCircuit, group: 'Insight' },
  { to: '/sql', label: 'SQL questions', short: 'SQL', icon: Database, group: 'Insight' },
  { to: '/customers', label: 'Customers', short: 'Customers', icon: UsersRound, group: 'CRM' },
]
type NavItem = (typeof NAV_ALL)[number]

/** Phone: the 4 pages each role opens most sit in the bottom bar, the rest under "More". */
const TABS: Partial<Record<Role, string[]>> = {
  staff: ['/queue', '/orders', '/products', '/suppliers'],
  manager: ['/', '/queue', '/assistant', '/orders'],
}

const isOn = (path: string, to: string) => (to === '/' ? path === '/' : path === to || path.startsWith(`${to}/`))

export function Layout({ children }: { children: ReactNode }) {
  const user = useUser()
  const { logout } = useAuth()
  const NAV = NAV_ALL.filter((n) => canSee(user.role, n.to)) // each role sees its own pages
  const [meta, setMeta] = useState<Meta | null>(null)
  const refresh = useCallback(() => {
    api<Meta>('/meta').then(setMeta).catch(() => {})
  }, [])
  const loc = useLocation()
  const nav = useNavigate()
  const [sheet, setSheet] = useState(false)
  useEffect(() => {
    setSheet(false) // a tap in the sheet opens a page and closes it
  }, [loc.pathname])
  const current = [...NAV].reverse().find((n) => isOn(loc.pathname, n.to))
  const tabs = (TABS[user.role] ?? []).map((to) => NAV.find((n) => n.to === to)).filter((n): n is NavItem => !!n)
  const more = NAV.filter((n) => !tabs.includes(n))
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 15000)
    return () => clearInterval(t)
  }, [refresh, loc.pathname])

  const reset = async () => {
    if (!confirm(tr('Rebuild the demo database? All changes made in the demo will be lost.'))) return
    const id = toast.loading('Rebuilding demo data…')
    try {
      const r = await post<Result>('/reset')
      toast.success(r.message, { id })
      refresh()
      nav('/')
      window.dispatchEvent(new Event('demo-reset'))
    } catch (e) {
      toast.error(String(e), { id })
    }
  }

  let lastGroup = ''
  return (
    <MetaCtx.Provider value={{ meta, refresh }}>
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-zinc-200/80 bg-white/70 px-4 py-6 backdrop-blur lg:flex">
          <div className="mb-8 flex items-center gap-2.5 px-2">
            <div className="grid size-8 place-items-center rounded-lg bg-zinc-900 text-white">
              <svg viewBox="0 0 32 32" className="size-5"><path d="M9 15.5 16 9l7 6.5V23a1 1 0 0 1-1 1h-4v-5h-4v5h-4a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
            </div>
            <div className="leading-tight">
              <div className="text-sm font-semibold">Home Goods</div>
              <div className="text-[11px] text-zinc-500">Shop information system</div>
            </div>
            <div className="ml-auto">
              <AlertsBell count={meta?.alerts ?? 0} onSeen={refresh} />
            </div>
          </div>

          <nav className="flex-1 space-y-0.5">
            {NAV.map((n) => {
              const header = n.group !== lastGroup
              lastGroup = n.group
              const count = n.badge && meta ? meta[n.badge] : 0
              return (
                <div key={n.to}>
                  {header && <div className="mt-5 mb-1.5 px-3 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase first:mt-0">{n.group}</div>}
                  <NavLink to={n.to} end={n.to === '/'} className="group relative block">
                    {({ isActive }) => (
                      <div className={cn('relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors', isActive ? 'text-zinc-950' : 'text-zinc-500 hover:text-zinc-900')}>
                        {isActive && (
                          <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-zinc-100" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                        )}
                        <n.icon className="relative size-4" strokeWidth={1.8} />
                        <span className="relative font-medium">{n.label}</span>
                        <AnimatePresence>
                          {count > 0 && (
                            <motion.span
                              key={count}
                              initial={{ scale: 0.4, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              exit={{ scale: 0.4, opacity: 0 }}
                              className="relative ml-auto rounded-full bg-zinc-900 px-1.5 py-px text-[10px] font-semibold text-white tabular-nums"
                            >
                              {count}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>
                    )}
                  </NavLink>
                </div>
              )
            })}
          </nav>

          <div className="space-y-3 border-t border-zinc-100 pt-4">
            <div className="flex items-center gap-2 px-3 text-xs text-zinc-500">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              <Clock className="size-3.5" />
              <span className="tabular-nums whitespace-nowrap">{meta?.clock ?? '…'}</span>
            </div>
            <div className="flex items-center justify-between px-3 text-xs text-zinc-500">
              Language
              <LangSwitch />
            </div>
            {user.role === 'manager' && (
              <button onClick={reset} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-500 transition-colors hover:bg-zinc-100 hover:text-zinc-900">
                <RotateCcw className="size-3.5" /> Reset demo data
              </button>
            )}
            <div className="flex items-center gap-2.5 rounded-lg px-3 py-1.5">
              <div className="grid size-7 place-items-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white">{user.display_name.slice(0, 1)}</div>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-xs font-medium">{user.display_name}</div>
                <div className="truncate text-[10px] text-zinc-500">{ROLE_LABEL[user.role]}</div>
              </div>
              <button onClick={logout} aria-label="Sign out" title="Sign out" className="grid size-7 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
                <LogOut className="size-3.5" />
              </button>
            </div>
          </div>
        </aside>

        <main className="bg-dots min-w-0 flex-1 overflow-x-clip">
          {/* phone and tablet: a slim top bar, the bottom tab bar and the "More" sheet are below */}
          <div className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/85 backdrop-blur lg:hidden">
            <div className="flex h-14 items-center gap-2.5 px-4">
              <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-900 text-white">
                <svg viewBox="0 0 32 32" className="size-5"><path d="M9 15.5 16 9l7 6.5V23a1 1 0 0 1-1 1h-4v-5h-4v5h-4a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
              </div>
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-semibold">{current?.label ?? 'Home Goods'}</div>
                <div className="truncate text-[11px] text-zinc-500 tabular-nums">{ROLE_LABEL[user.role]} · {meta?.clock.slice(11) ?? ''}</div>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <AlertsBell count={meta?.alerts ?? 0} onSeen={refresh} align="right" />
                <button
                  onClick={() => setSheet(true)}
                  aria-label="Account"
                  className="grid size-8 place-items-center rounded-full bg-zinc-900 text-[11px] font-semibold text-white"
                >
                  {user.display_name.slice(0, 1)}
                </button>
              </div>
            </div>
          </div>
          <div className="mx-auto max-w-[1280px] px-4 pt-5 pb-28 sm:px-6 sm:pt-10 lg:px-10 lg:pb-10">
            <AnimatePresence mode="wait">
              <motion.div
                key={loc.pathname}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>

        <MobileTabs tabs={tabs} more={more} meta={meta} path={loc.pathname} onMore={() => setSheet(true)} />
        <AnimatePresence>
          {sheet && (
            <MoreSheet
              items={more}
              meta={meta}
              path={loc.pathname}
              onClose={() => setSheet(false)}
              onReset={user.role === 'manager' ? reset : undefined}
            />
          )}
        </AnimatePresence>
      </div>
    </MetaCtx.Provider>
  )
}

function Count({ n, className }: { n: number; className?: string }) {
  if (!n) return null
  return (
    <span className={cn('min-w-4 rounded-full bg-zinc-900 px-1 text-center text-[10px] leading-4 font-semibold text-white tabular-nums', className)}>
      {n > 99 ? '99+' : n}
    </span>
  )
}

function MobileTabs({ tabs, more, meta, path, onMore }: { tabs: NavItem[]; more: NavItem[]; meta: Meta | null; path: string; onMore: () => void }) {
  const moreActive = more.some((n) => isOn(path, n.to))
  const moreCount = more.reduce((s, n) => s + (n.badge && meta ? meta[n.badge] : 0), 0)
  const cell = (active: boolean, Icon: NavItem['icon'], label: string, n: number) => (
    <>
      {active && <motion.span layoutId="staff-tab" className="absolute top-0 h-0.5 w-10 rounded-full bg-zinc-900" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />}
      <span className="relative">
        <Icon className={cn('size-5', active ? 'text-zinc-950' : 'text-zinc-400')} strokeWidth={active ? 2 : 1.7} />
        <Count n={n} className="absolute -top-1.5 -right-3" />
      </span>
      <span className={cn('text-[10.5px] font-medium', active ? 'text-zinc-950' : 'text-zinc-500')}>{label}</span>
    </>
  )
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/80 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
      <div className="mx-auto grid h-16 max-w-xl" style={{ gridTemplateColumns: `repeat(${tabs.length + (more.length ? 1 : 0)}, minmax(0, 1fr))` }}>
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className="relative flex flex-col items-center justify-center gap-0.5">
            {({ isActive }) => cell(isActive, t.icon, t.short, t.badge && meta ? meta[t.badge] : 0)}
          </NavLink>
        ))}
        {more.length > 0 && (
          <button onClick={onMore} className="relative flex flex-col items-center justify-center gap-0.5">
            {cell(moreActive, MoreHorizontal, 'More', moreCount)}
          </button>
        )}
      </div>
    </nav>
  )
}

function MoreSheet({ items, meta, path, onClose, onReset }: { items: NavItem[]; meta: Meta | null; path: string; onClose: () => void; onReset?: () => void }) {
  const user = useUser()
  const { logout } = useAuth()
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-zinc-950/30 backdrop-blur-[2px]" />
      <motion.div
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ type: 'spring', stiffness: 380, damping: 36 }}
        drag="y"
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.6 }}
        onDragEnd={(_, i) => {
          if (i.offset.y > 80) onClose()
        }}
        className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-white px-4 pt-2 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-200" />
        <div className="mb-4 flex items-center gap-3 px-1">
          <div className="grid size-10 place-items-center rounded-full bg-zinc-900 text-sm font-semibold text-white">{user.display_name.slice(0, 1)}</div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-sm font-semibold">{user.display_name}</div>
            <div className="truncate text-xs text-zinc-500">{ROLE_LABEL[user.role]}</div>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-zinc-500 tabular-nums">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            {meta?.clock ?? ''}
          </div>
        </div>
        {items.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {items.map((n) => {
              const active = isOn(path, n.to)
              const count = n.badge && meta ? meta[n.badge] : 0
              return (
                <NavLink
                  key={n.to}
                  to={n.to}
                  className={cn(
                    'relative flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-center text-xs font-medium transition active:scale-[0.97]',
                    active ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-zinc-50 text-zinc-700',
                  )}
                >
                  <n.icon className="size-5" strokeWidth={1.8} />
                  {n.label}
                  <Count n={count} className={cn('absolute top-2 right-2', active && 'bg-white text-zinc-900')} />
                </NavLink>
              )
            })}
          </div>
        )}
        <div className="mt-4 flex items-center justify-between rounded-xl border border-zinc-200 px-3 py-2">
          <span className="text-sm text-zinc-600">Language</span>
          <LangSwitch />
        </div>
        <div className="mt-2">
          <InstallApp />
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {onReset && (
            <button onClick={onReset} className="flex h-11 items-center justify-center gap-2 rounded-xl border border-zinc-200 text-sm text-zinc-600 active:bg-zinc-50">
              <RotateCcw className="size-4" /> Reset demo
            </button>
          )}
          <button
            onClick={logout}
            className={cn('flex h-11 items-center justify-center gap-2 rounded-xl bg-zinc-900 text-sm font-medium text-white active:bg-zinc-800', !onReset && 'col-span-2')}
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </motion.div>
    </div>
  )
}
