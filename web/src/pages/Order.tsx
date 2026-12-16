import { motion } from 'motion/react'
import { ArrowLeft, Check, PackageCheck, Truck } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useMeta } from '../components/Layout'
import { Badge, Button, Card, CardHeader, PageHeader, PageSkeleton, Stagger } from '../components/ui'
import { STATUS_TONE, STEPS, money, pct, post, statusLabel, useApi, type HistoryRow, type Result } from '../lib/api'
import { cn } from '../lib/cn'

type Line = { sku: string; name: string; qty: number; unit_price: number; revenue: number; goods: number; commission: number; delivery: number; margin: number }
type O = {
  order: {
    order_id: number
    kaspi_order_no: string | null
    channel: string
    ordered_at: string
    shipped_at: string | null
    delivered_at: string | null
    status: string
    customer: string
    city: string
    delivery_fee: number
  }
  lines: Line[]
  total: { revenue: number; goods: number; commission: number; delivery: number; margin: number }
  history: HistoryRow[]
  next: string[]
}

export default function OrderPage() {
  const { id } = useParams()
  const { data, error, reload } = useApi<O>(`/orders/${id}`)
  const { refresh } = useMeta()
  const nav = useNavigate()
  if (error) return <p className="text-sm text-rose-600">{error}</p>
  if (!data) return <PageSkeleton />
  const { order: o, total: t } = data
  const kaspi = o.channel === 'kaspi'

  // waterfall: revenue, minus each cost, ends at margin
  const steps = [
    { label: 'Revenue', value: t.revenue, kind: 'total' },
    { label: 'Goods cost', value: -t.goods, kind: 'cost' },
    { label: kaspi ? 'Kaspi commission + VAT' : 'Commission', value: -t.commission, kind: 'cost' },
    { label: kaspi ? 'Kaspi Delivery + VAT' : 'Own courier', value: -t.delivery, kind: 'cost' },
    { label: 'Margin', value: t.margin, kind: 'result' },
  ]
  let run = 0
  const bars = steps.map((s) => {
    let from: number, to: number
    if (s.kind === 'total') (from = 0), (to = s.value), (run = s.value)
    else if (s.kind === 'cost') (from = run + s.value), (to = run), (run = run + s.value)
    else (from = Math.min(0, s.value)), (to = Math.max(0, s.value))
    return { ...s, from, to }
  })
  const max = t.revenue || 1

  return (
    <div>
      <Link to="/orders" className="mb-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="size-3.5" /> Orders
      </Link>
      <PageHeader
        eyebrow={`Order · ${o.channel}`}
        title={o.kaspi_order_no ? `Kaspi order ${o.kaspi_order_no}` : `Order #${o.order_id}`}
        right={<Badge tone={STATUS_TONE[o.status] ?? 'zinc'} dot>{statusLabel(o.status)}</Badge>}
      >
        {o.customer}, {o.city} · placed {o.ordered_at}
        {o.shipped_at && ` · shipped ${o.shipped_at}`}
        {o.delivered_at && ` · delivered ${o.delivered_at}`}
      </PageHeader>

      <Process data={data} onChange={() => (reload(), refresh())} onPack={() => nav('/queue')} />

      <Stagger className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader title="Where the money goes" hint="From the price the customer paid to what the shop keeps" />
          <div className="space-y-4 px-5 pt-6 pb-6">
            {bars.map((b, i) => (
              <div key={b.label} className="grid grid-cols-[96px_1fr_84px] items-center gap-3 text-sm sm:grid-cols-[170px_1fr_110px] sm:gap-4">
                <span className={b.kind === 'cost' ? 'text-zinc-500' : 'font-medium'}>{b.label}</span>
                <div className="relative h-7 rounded-md bg-zinc-50">
                  <motion.div
                    className={`absolute inset-y-0 rounded-md ${b.kind === 'cost' ? 'bg-rose-200' : b.kind === 'result' ? (b.value >= 0 ? 'bg-emerald-500' : 'bg-rose-500') : 'bg-zinc-900'}`}
                    style={{ left: `${(100 * b.from) / max}%` }}
                    initial={{ width: 0 }}
                    animate={{ width: `${(100 * (b.to - b.from)) / max}%` }}
                    transition={{ delay: 0.15 + i * 0.18, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                  />
                </div>
                <span className={`text-right tabular-nums ${b.kind === 'result' ? 'font-semibold' : ''}`}>{money(b.value)}</span>
              </div>
            ))}
            <div className="flex justify-end text-xs text-zinc-500">
              margin {pct((100 * t.margin) / (t.revenue || 1))} of revenue
            </div>
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader title="Order lines" />
          <div className="mt-3 divide-y divide-zinc-100 border-t border-zinc-100">
            {data.lines.map((l) => (
              <Link key={l.sku} to={`/products/${l.sku}`} className="block px-5 py-3 hover:bg-zinc-50">
                <div className="flex justify-between text-sm">
                  <span className="font-medium">{l.name}</span>
                  <span className="tabular-nums">{money(l.revenue)}</span>
                </div>
                <div className="mt-0.5 flex justify-between text-xs text-zinc-500">
                  <span className="font-mono">
                    {l.sku} · {l.qty} × {money(l.unit_price)}
                  </span>
                  <span className={l.margin < 0 ? 'text-rose-600' : 'text-emerald-700'}>margin {money(l.margin)}</span>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </Stagger>
    </div>
  )
}

/** The order's way through the process: steps, who did each one and when, and the next action. */
function Process({ data, onChange, onPack }: { data: O; onChange: () => void; onPack: () => void }) {
  const o = data.order
  const when: Record<string, HistoryRow> = {}
  data.history.forEach((h) => (when[h.new_status] = h))
  const off = !STEPS.includes(o.status as (typeof STEPS)[number])   // cancelled, returned, needs attention
  const reached = STEPS.filter((s) => when[s]).length

  const act = async (path: string) => {
    const r = await post<Result>(path)
    ;(r.ok ? toast.success : toast.error)(r.message)
    onChange()
  }

  return (
    <Card className="mb-4">
      <CardHeader
        title="Order process"
        hint="Each step is written to the status history with who made it and when"
        right={
          <div className="flex gap-2">
            {data.next.includes('packing') && (
              <Button size="sm" variant="primary" onClick={() => act(`/orders/${o.order_id}/start-packing`)}>
                <PackageCheck className="size-3.5" /> Start packing
              </Button>
            )}
            {o.status === 'packing' && (
              <Button size="sm" variant="primary" onClick={onPack}>
                <PackageCheck className="size-3.5" /> Scan in pack queue
              </Button>
            )}
            {data.next.includes('delivered') && (
              <Button size="sm" variant="success" onClick={() => act(`/orders/${o.order_id}/deliver`)}>
                <Truck className="size-3.5" /> Mark delivered
              </Button>
            )}
          </div>
        }
      />
      <div className="overflow-x-auto px-5 pt-5 pb-2">
        <div className="flex min-w-[520px]">
          {STEPS.map((s, i) => {
            const h = when[s]
            const current = o.status === s
            return (
              <div key={s} className="relative flex flex-1 flex-col items-center text-center">
                {i > 0 && (
                  <div className="absolute top-3.5 right-1/2 left-[-50%] h-0.5 bg-zinc-100">
                    <motion.div
                      className="h-full bg-zinc-900"
                      initial={{ width: 0 }}
                      animate={{ width: h ? '100%' : 0 }}
                      transition={{ delay: 0.1 + i * 0.12, duration: 0.35 }}
                    />
                  </div>
                )}
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: 0.15 + i * 0.12 }}
                  className={cn(
                    'relative z-10 grid size-7 place-items-center rounded-full border text-[11px] font-semibold',
                    h ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-400',
                    current && 'ring-4 ring-zinc-900/10',
                  )}
                >
                  {h ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </motion.div>
                <div className={cn('mt-2 text-xs font-medium capitalize', h ? 'text-zinc-900' : 'text-zinc-400')}>{s}</div>
                <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">{h ? h.changed_at.slice(5) : '—'}</div>
                <div className="text-[11px] text-zinc-400">{h ? `by ${h.changed_by}` : ''}</div>
              </div>
            )
          })}
        </div>
      </div>
      {off && (
        <div className="mx-5 mb-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Left the normal process after step {reached}: <span className="font-medium">{statusLabel(o.status)}</span>.
        </div>
      )}
      <details className="group border-t border-zinc-100 px-5 py-3 text-xs">
        <summary className="cursor-pointer list-none text-zinc-500 hover:text-zinc-900">Full status history · {data.history.length}</summary>
        <div className="mt-2 space-y-1">
          {data.history.map((h, i) => (
            <div key={i} className="flex gap-3 tabular-nums">
              <span className="w-32 shrink-0 text-zinc-500">{h.changed_at}</span>
              <span className="flex-1">
                {h.old_status ? `${statusLabel(h.old_status)} → ` : 'created as '}
                <span className="font-medium">{statusLabel(h.new_status)}</span>
              </span>
              <span className="text-zinc-400">{h.changed_by}</span>
            </div>
          ))}
        </div>
      </details>
    </Card>
  )
}
