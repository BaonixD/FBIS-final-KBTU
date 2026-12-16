import { motion } from 'motion/react'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge, Card, PageHeader, PageSkeleton } from '../components/ui'
import { STATUS_TONE, STEPS, money, statusLabel, useApi, type OrderRow } from '../lib/api'
import { cn } from '../lib/cn'

type O = { rows: OrderRow[]; counts: Record<string, number> }

const FILTERS = ['', 'paid', 'packing', 'shipped', 'delivered', 'needs_attention', 'cancelled_no_stock'] as const

export default function OrdersPage() {
  const [status, setStatus] = useState<string>('')
  const { data } = useApi<O>(`/orders${status ? `?status=${status}` : ''}`)
  const total = data ? Object.values(data.counts).reduce((a, b) => a + b, 0) : 0

  return (
    <div>
      <PageHeader eyebrow="Order process" title="Orders">
        Every order moves step by step: new → paid → packing → shipped → delivered. Each change is logged with who made it
        and when; open an order to see its history.
      </PageHeader>

      {/* the process with how many orders sit at each step */}
      <Card className="mb-4 overflow-x-auto p-4">
        <div className="flex min-w-[560px] items-center">
          {STEPS.map((s, i) => (
            <div key={s} className="flex flex-1 items-center">
              <button
                onClick={() => setStatus(status === s ? '' : s)}
                className={cn(
                  'flex flex-1 flex-col items-center rounded-xl px-2 py-2 transition-colors',
                  status === s ? 'bg-zinc-900 text-white' : 'hover:bg-zinc-50',
                )}
              >
                <span className="text-lg font-semibold tabular-nums">{data?.counts[s] ?? 0}</span>
                <span className={cn('text-[11px] capitalize', status === s ? 'text-zinc-300' : 'text-zinc-500')}>{s}</span>
              </button>
              {i < STEPS.length - 1 && <ChevronRight className="mx-1 size-4 shrink-0 text-zinc-300" />}
            </div>
          ))}
        </div>
      </Card>

      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f || 'all'}
            onClick={() => setStatus(f)}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors',
              status === f ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300',
            )}
          >
            {f ? statusLabel(f) : 'All'}
            <span className={cn('ml-1.5 tabular-nums', status === f ? 'text-zinc-400' : 'text-zinc-400')}>
              {f ? data?.counts[f] ?? 0 : total}
            </span>
          </button>
        ))}
      </div>

      {!data ? (
        <PageSkeleton />
      ) : (
        <Card className="overflow-hidden">
          <div className="hidden grid-cols-[120px_1fr_130px_110px_110px] gap-4 border-b border-zinc-100 px-5 py-2.5 text-[11px] font-medium tracking-wide text-zinc-400 uppercase md:grid">
            <span>Order</span>
            <span>Customer</span>
            <span>Placed</span>
            <span className="text-right">Total</span>
            <span className="text-right">Status</span>
          </div>
          <div className="divide-y divide-zinc-100">
            {data.rows.map((o, i) => (
              <motion.div key={o.order_id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(i, 20) * 0.015 }}>
                <Link
                  to={`/orders/${o.order_id}`}
                  className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 px-5 py-3 text-sm hover:bg-zinc-50 md:grid-cols-[120px_1fr_130px_110px_110px] md:items-center"
                >
                  <span className="font-mono text-xs text-zinc-600">{o.kaspi_order_no ?? `#${o.order_id}`}</span>
                  <span className="truncate md:order-none">
                    {o.customer} <span className="text-zinc-400">· {o.city} · {o.channel}</span>
                  </span>
                  <span className="text-xs text-zinc-500 tabular-nums">{o.ordered_at}</span>
                  <span className="text-right tabular-nums">{money(o.total_amount)}</span>
                  <span className="col-span-2 md:col-span-1 md:text-right">
                    <Badge tone={STATUS_TONE[o.status] ?? 'zinc'} dot>
                      {statusLabel(o.status)}
                    </Badge>
                  </span>
                </Link>
              </motion.div>
            ))}
            {data.rows.length === 0 && <div className="px-5 py-10 text-center text-sm text-zinc-500">No orders with this status.</div>}
          </div>
          {data.rows.length === 150 && <div className="border-t border-zinc-100 px-5 py-2.5 text-xs text-zinc-400">Showing the latest 150.</div>}
        </Card>
      )}
    </div>
  )
}
