import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Receipt } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Timeline } from '../../components/shop'
import { Badge, Button, Skeleton } from '../../components/ui'
import { money, post, STATUS_TONE, statusLabel, useApi, type Result } from '../../lib/api'
import { cn } from '../../lib/cn'
import { tr } from '../../lib/i18n'
import type { MyOrder } from '../../lib/shop'

const CUSTOMER_STATUS: Record<string, string> = {
  new: 'Waiting for payment',
  paid: 'Paid, waiting to pack',
  packing: 'Being packed',
  shipped: 'On the way',
  delivered: 'Delivered',
}

export default function MyOrdersPage() {
  const { data, reload } = useApi<MyOrder[]>('/shop/orders')
  const [open, setOpen] = useState<number | null>(null)
  const first = data?.[0]?.order_id

  const act = async (oid: number, action: 'pay' | 'cancel') => {
    if (action === 'cancel' && !confirm(tr(`Cancel order ${oid}?`))) return
    const r = await post<Result>(`/shop/orders/${oid}/${action}`).catch((e) => ({ ok: false, message: String(e.message ?? e) }))
    if (r.ok) toast.success(r.message)
    else toast.error(r.message)
    reload()
  }

  if (!data) return <Skeleton className="h-64" />
  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold tracking-tight">My orders</h1>
      {data.length === 0 && (
        <div className="pt-12 text-center text-sm text-zinc-500">
          <Receipt className="mx-auto mb-2 size-10 text-zinc-300" strokeWidth={1.4} />
          No orders yet. <Link to="/shop" className="font-medium text-zinc-900 underline">Start shopping</Link>
        </div>
      )}
      <div className="space-y-2.5">
        {data.map((o) => {
          const isOpen = open === o.order_id || (open === null && o.order_id === first)
          const units = o.items.reduce((s, i) => s + i.qty, 0)
          return (
            <motion.div key={o.order_id} layout className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white">
              <button onClick={() => setOpen(isOpen ? -1 : o.order_id)} className="flex w-full items-center gap-3 p-4 text-left">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold whitespace-nowrap">Order {o.order_id}</div>
                  <Badge tone={STATUS_TONE[o.status] ?? 'zinc'} className="mt-1">{CUSTOMER_STATUS[o.status] ?? statusLabel(o.status)}</Badge>
                  <div className="mt-1 truncate text-[11px] text-zinc-500">
                    {`${o.ordered_at} · ${units} ${units > 1 ? 'items' : 'item'} · ${o.channel === 'web' ? 'web shop' : o.channel}`}
                  </div>
                </div>
                <span className="text-sm font-semibold tabular-nums">{money(o.total_amount)}</span>
                <ChevronDown className={cn('size-4 text-zinc-400 transition-transform', isOpen && 'rotate-180')} />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden">
                    <div className="grid gap-4 border-t border-zinc-100 p-4 sm:grid-cols-2">
                      <Timeline status={o.status} history={o.history} />
                      <div>
                        <ul className="space-y-1.5 text-[13px]">
                          {o.items.map((i) => (
                            <li key={i.sku} className="flex justify-between gap-3">
                              <span className="min-w-0 truncate">{i.name} <span className="text-zinc-400">×{i.qty}</span></span>
                              <span className="shrink-0 tabular-nums">{money(i.qty * i.unit_price)}</span>
                            </li>
                          ))}
                        </ul>
                        {o.discount_amount ? (
                          <div className="mt-2 text-[11px] text-rose-600">Promotion saved you {money(o.discount_amount)}</div>
                        ) : null}
                        {(o.status === 'new' || o.status === 'paid') && (
                          <div className="mt-4 flex gap-2">
                            {o.status === 'new' && (
                              <Button variant="primary" size="sm" className="flex-1" onClick={() => act(o.order_id, 'pay')}>
                                Pay (test)
                              </Button>
                            )}
                            <Button variant="ghost" size="sm" onClick={() => act(o.order_id, 'cancel')}>
                              Cancel order
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
