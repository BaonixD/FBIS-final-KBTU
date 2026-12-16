import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, Bell, PackageX } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { api, post, type Alert } from '../lib/api'
import { useUser } from '../lib/auth'
import { cn } from '../lib/cn'

type A = { rows: Alert[]; below_reorder_point: number }

/** Low-stock alerts: a bell with the number of new alerts, a list, and a toast when a new one appears. */
export function AlertsBell({ count, onSeen, align = 'left' }: { count: number; onSeen: () => void; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<A | null>(null)
  const prev = useRef<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const loc = useLocation()
  const manager = useUser().role === 'manager'
  useEffect(() => setOpen(false), [loc.pathname])

  // toast when the number of new alerts goes up (first load only remembers the number)
  useEffect(() => {
    if (prev.current !== null && count > prev.current) {
      api<A>('/alerts').then((a) => {
        setData(a)
        const fresh = a.rows.filter((r) => r.status === 'open').slice(0, count - (prev.current ?? 0))
        fresh.forEach((r) =>
          toast.warning(`Low stock: ${r.name}`, {
            description: `${r.stock_qty} left, reorder point ${r.reorder_point}. ${r.supplier} delivers in ${r.lead_time_days} days.`,
          }),
        )
      })
    }
    prev.current = count
  }, [count])

  useEffect(() => {
    if (!open) return
    api<A>('/alerts').then(setData)
    const close = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const toggle = async () => {
    const next = !open
    setOpen(next)
    if (next && count > 0) {
      await post('/alerts/seen')
      onSeen()
    }
  }

  return (
    <div ref={box} className="relative">
      <button
        onClick={toggle}
        aria-label="Low-stock alerts"
        className={cn(
          'relative grid size-8 place-items-center rounded-lg transition-colors',
          open ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900',
        )}
      >
        <motion.span key={count} animate={count ? { rotate: [0, -14, 12, -8, 6, 0] } : {}} transition={{ duration: 0.6 }}>
          <Bell className="size-4" strokeWidth={1.8} />
        </motion.span>
        <AnimatePresence>
          {count > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] leading-4 font-semibold text-white tabular-nums"
            >
              {count}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className={cn(
              'absolute top-10 z-50 w-[min(340px,calc(100vw-32px))] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl shadow-zinc-900/10',
              align === 'left' ? 'left-0' : 'right-0',
            )}
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <div className="text-sm font-medium">Low stock</div>
              {data && <div className="text-[11px] text-zinc-400">{data.below_reorder_point} products at reorder point</div>}
            </div>
            <div className="max-h-80 divide-y divide-zinc-100 overflow-y-auto">
              {data?.rows.map((r) => (
                <div key={r.alert_id} className="flex gap-3 px-4 py-3">
                  <div className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-rose-50 text-rose-600">
                    <PackageX className="size-3.5" />
                  </div>
                  <div className="min-w-0 flex-1 text-sm">
                    <Link to={`/products/${r.sku}`} onClick={() => setOpen(false)} className="block truncate font-medium hover:underline">
                      {r.name}
                    </Link>
                    <div className="text-xs text-zinc-500">
                      <span className="text-rose-600 tabular-nums">{r.stock_qty} left</span> · reorder point {r.reorder_point}
                    </div>
                    <Link
                      to={`/suppliers/${r.supplier_id}`}
                      onClick={() => setOpen(false)}
                      className="text-xs text-zinc-500 hover:text-zinc-900"
                    >
                      {r.supplier} · {r.lead_time_days} days
                    </Link>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-[10px] text-zinc-400 tabular-nums">{r.created_at.slice(11)}</span>
                    {manager && (
                      <Link
                        to={`/reorder?sku=${r.sku}`}
                        onClick={() => setOpen(false)}
                        className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-zinc-700"
                      >
                        Reorder
                      </Link>
                    )}
                  </div>
                </div>
              ))}
              {data && data.rows.length === 0 && (
                <div className="px-4 py-8 text-center text-xs text-zinc-500">No new alerts. They appear when packing takes a product down to its reorder point.</div>
              )}
              {!data && <div className="px-4 py-8 text-center text-xs text-zinc-400">Loading…</div>}
            </div>
            <Link
              to="/reorder"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1 border-t border-zinc-100 px-4 py-2.5 text-xs font-medium hover:bg-zinc-50"
            >
              Open reorder suggestions <ArrowUpRight className="size-3" />
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
