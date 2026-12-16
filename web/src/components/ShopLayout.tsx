import { AnimatePresence, motion } from 'motion/react'
import { Receipt, ShoppingBag, Store, UserRound } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { Toaster } from 'sonner'
import { cn } from '../lib/cn'
import { useCart } from '../lib/shop'
import LangSwitch from './LangSwitch'

const TABS = [
  { to: '/shop', label: 'Shop', icon: Store },
  { to: '/cart', label: 'Cart', icon: ShoppingBag, badge: true },
  { to: '/my-orders', label: 'Orders', icon: Receipt },
  { to: '/account', label: 'Account', icon: UserRound },
]

/** Customer side: built for a phone first. Top bar, page, and a tab bar at the bottom. */
export function ShopLayout({ children }: { children: ReactNode }) {
  const loc = useLocation()
  const lines = useCart()
  const count = lines.reduce((s, l) => s + l.qty, 0)
  useEffect(() => {
    window.scrollTo(0, 0) // a new page starts at the top on a phone
  }, [loc.pathname])
  return (
    <div className="min-h-dvh bg-zinc-50/60">
      <Toaster position="top-center" toastOptions={{ className: '!rounded-xl !border-zinc-200 !font-sans' }} />
      <header className="sticky top-0 z-40 border-b border-zinc-200/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-3xl items-center gap-2.5 px-4">
          <div className="grid size-8 place-items-center rounded-lg bg-zinc-900 text-white">
            <svg viewBox="0 0 32 32" className="size-5"><path d="M9 15.5 16 9l7 6.5V23a1 1 0 0 1-1 1h-4v-5h-4v5h-4a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
          </div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">Home Goods</div>
            <div className="text-[11px] text-zinc-500">Kitchen & home · Almaty</div>
          </div>
          <LangSwitch className="ml-auto" />
          <NavLink to="/cart" className="relative grid size-9 place-items-center rounded-full hover:bg-zinc-100" aria-label="Cart">
            <ShoppingBag className="size-5" strokeWidth={1.8} />
            <CountBadge n={count} className="absolute -top-0.5 -right-0.5" />
          </NavLink>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4 pb-28">
        <AnimatePresence mode="wait">
          <motion.div
            key={loc.pathname}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-200/80 bg-white/90 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid h-16 max-w-3xl grid-cols-4">
          {TABS.map((t) => (
            <NavLink key={t.to} to={t.to} className="relative flex flex-col items-center justify-center gap-0.5">
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span layoutId="shop-tab" className="absolute top-0 h-0.5 w-10 rounded-full bg-zinc-900" transition={{ type: 'spring', stiffness: 420, damping: 34 }} />
                  )}
                  <span className="relative">
                    <t.icon className={cn('size-5', isActive ? 'text-zinc-950' : 'text-zinc-400')} strokeWidth={isActive ? 2 : 1.7} />
                    {t.badge && <CountBadge n={count} className="absolute -top-1.5 -right-2.5" />}
                  </span>
                  <span className={cn('text-[10.5px] font-medium', isActive ? 'text-zinc-950' : 'text-zinc-500')}>{t.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  )
}

function CountBadge({ n, className }: { n: number; className?: string }) {
  return (
    <AnimatePresence>
      {n > 0 && (
        <motion.span
          key={n}
          initial={{ scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.4, opacity: 0 }}
          className={cn('min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] leading-4 font-semibold text-white tabular-nums', className)}
        >
          {n}
        </motion.span>
      )}
    </AnimatePresence>
  )
}
