import { AnimatePresence, motion } from 'motion/react'
import {
  BrainCircuit,
  Clock,
  Database,
  Download,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  PackageCheck,
  RotateCcw,
  ShoppingBasket,
  Tags,
  Truck,
  UsersRound,
} from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { api, post, type Meta, type Result } from '../lib/api'
import { AlertsBell } from './AlertsBell'
import { canSee, ROLE_LABEL, useAuth, useUser } from '../lib/auth'
import { cn } from '../lib/cn'

const MetaCtx = createContext<{ meta: Meta | null; refresh: () => void }>({ meta: null, refresh: () => {} })
export const useMeta = () => useContext(MetaCtx)

const NAV_ALL = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, group: 'Overview' },
  { to: '/import', label: 'Import orders', icon: Download, group: 'Operations' },
  { to: '/orders', label: 'Orders', icon: ListOrdered, group: 'Operations' },
  { to: '/queue', label: 'Pack queue', icon: PackageCheck, group: 'Operations', badge: 'to_pack' as const },
  { to: '/products', label: 'Products & margin', icon: Tags, group: 'Operations' },
  { to: '/reorder', label: 'Reorder', icon: ShoppingBasket, group: 'Operations', badge: 'drafts' as const },
  { to: '/suppliers', label: 'Suppliers', icon: Truck, group: 'Operations' },
  { to: '/forecast', label: 'AI forecast', icon: BrainCircuit, group: 'Insight' },
  { to: '/sql', label: 'SQL questions', icon: Database, group: 'Insight' },
  { to: '/customers', label: 'Customers', icon: UsersRound, group: 'CRM' },
]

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
  useEffect(() => {
    refresh()
    const t = setInterval(refresh, 15000)
    return () => clearInterval(t)
  }, [refresh, loc.pathname])

  const reset = async () => {
    if (!confirm('Rebuild the demo database? All changes made in the demo will be lost.')) return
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
              <span className="tabular-nums">{meta?.clock ?? '…'}</span>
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
          {/* phone and tablet: top bar with the alerts bell and a scrolling menu */}
          <div className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/85 backdrop-blur lg:hidden">
            <div className="flex items-center gap-2.5 px-4 pt-3 pb-2">
              <div className="grid size-7 place-items-center rounded-lg bg-zinc-900 text-white">
                <svg viewBox="0 0 32 32" className="size-4"><path d="M9 15.5 16 9l7 6.5V23a1 1 0 0 1-1 1h-4v-5h-4v5h-4a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
              </div>
              <div className="text-sm font-semibold">Home Goods</div>
              <span className="ml-auto text-[11px] text-zinc-500 tabular-nums">{meta?.clock ?? ''}</span>
              <AlertsBell count={meta?.alerts ?? 0} onSeen={refresh} align="right" />
              <button onClick={logout} aria-label="Sign out" className="grid size-8 place-items-center rounded-lg text-zinc-500 hover:bg-zinc-100">
                <LogOut className="size-4" />
              </button>
            </div>
            <nav className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none]">
              {NAV.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.to === '/'}
                  className={({ isActive }) =>
                    cn('shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium', isActive ? 'bg-zinc-900 text-white' : 'text-zinc-600 hover:bg-zinc-100')
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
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
      </div>
    </MetaCtx.Provider>
  )
}
