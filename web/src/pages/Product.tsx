import { motion } from 'motion/react'
import { ArrowLeft, Info } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  Bar as RBar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Badge, Card, CardHeader, ChartTip, PageHeader, PageSkeleton, Stagger } from '../components/ui'
import { compact, money, num, pct, useApi } from '../lib/api'
import { cn } from '../lib/cn'

type P = {
  product: {
    sku: string
    name: string
    category: string
    supplier: string
    supplier_id: number
    lead_time_days: number
    purchase_cost: number
    sale_price: number
    commission_pct: number
    stock_qty: number
    reorder_point: number
  }
  price: number
  break_even: number | null
  current: { margin: number; pct: number }
  what_if: { margin: number; pct: number }
  history: { month: string; units: number; revenue: number; margin: number }[]
  curve: { price: number; margin: number }[]
  tariff: { old: number; new: number }
}

const axis = { fontSize: 11, fill: '#a1a1aa' }

export default function ProductPage() {
  const { sku } = useParams()
  const [price, setPrice] = useState<number | null>(null)
  const [debounced, setDebounced] = useState<number | null>(null)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(price), 120)
    return () => clearTimeout(t)
  }, [price])
  const { data } = useApi<P>(`/products/${sku}${debounced ? `?price=${debounced}` : ''}`)
  if (!data) return <PageSkeleton />

  const p = data.product
  const cur = price ?? p.sale_price
  const lo = data.curve[0].price
  const hi = data.curve[data.curve.length - 1].price
  const diff = data.what_if.margin - data.current.margin
  const tariffJump = data.tariff.new !== data.tariff.old

  return (
    <div>
      <Link to="/products" className="mb-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="size-3.5" /> All products
      </Link>
      <PageHeader
        eyebrow={`${p.category} · ${p.sku}`}
        title={p.name}
        right={
          <div className="flex gap-2">
            <Link to={`/suppliers/${p.supplier_id}`}>
              <Badge>{p.supplier} · {p.lead_time_days} days lead time</Badge>
            </Link>
            <Badge tone={p.stock_qty <= p.reorder_point ? 'amber' : 'green'} dot>
              {num(p.stock_qty)} in stock
            </Badge>
          </div>
        }
      />

      <Stagger className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-1">
          <h3 className="text-sm font-medium">Price check</h3>
          <p className="mt-0.5 text-xs text-zinc-500">Move the price and see the margin of one Kaspi order.</p>

          <div className="mt-6 text-center">
            <div className="text-xs text-zinc-500">New price</div>
            <div className="mt-1 text-4xl font-semibold tracking-tight tabular-nums">{money(cur)}</div>
          </div>
          <input
            type="range"
            min={lo}
            max={hi}
            step={10}
            value={cur}
            onChange={(e) => setPrice(Number(e.target.value))}
            className="mt-5 w-full"
          />
          <div className="mt-1 flex justify-between text-[11px] text-zinc-400 tabular-nums">
            <span>{money(lo)}</span>
            <button onClick={() => setPrice(null)} className="hover:text-zinc-900">reset to {money(p.sale_price)}</button>
            <span>{money(hi)}</span>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-zinc-50 p-3">
              <div className="text-[11px] text-zinc-500">Now · {money(p.sale_price)}</div>
              <div className="mt-1 text-lg font-semibold tabular-nums">{money(data.current.margin)}</div>
              <div className="text-xs text-zinc-500 tabular-nums">{pct(data.current.pct)}</div>
            </div>
            <motion.div
              key={Math.sign(diff)}
              initial={{ scale: 0.96 }}
              animate={{ scale: 1 }}
              className={cn('rounded-xl p-3', data.what_if.margin < 0 ? 'bg-rose-50' : diff >= 0 ? 'bg-emerald-50' : 'bg-amber-50')}
            >
              <div className="text-[11px] text-zinc-500">At new price</div>
              <div className={cn('mt-1 text-lg font-semibold tabular-nums', data.what_if.margin < 0 && 'text-rose-600')}>{money(data.what_if.margin)}</div>
              <div className="text-xs text-zinc-500 tabular-nums">
                {pct(data.what_if.pct)} · {diff >= 0 ? '+' : ''}
                {num(diff)} ₸
              </div>
            </motion.div>
          </div>

          <div className="mt-4 space-y-2 text-xs">
            <Row k="Purchase cost" v={money(p.purchase_cost)} />
            <Row k={`Kaspi commission ${p.commission_pct}% + VAT`} v={money((cur * p.commission_pct * 1.16) / 100)} />
            <Row k="Delivery tariff + VAT" v={money(data.tariff.new * 1.16)} />
            <Row k="Break-even price" v={data.break_even ? money(data.break_even) : '–'} strong />
          </div>
          {tariffJump && (
            <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              This price moves the order into another Kaspi delivery tariff: {data.tariff.old} → {data.tariff.new} ₸ before VAT.
            </motion.div>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader
            title="Margin per order vs. price"
            hint="The steps are Kaspi delivery tariffs: crossing 3,000, 5,000 or 10,000 ₸ raises delivery cost, so a price rise can cut the margin."
          />
          <div className="h-[380px] px-2 pt-4 pb-3">
            <ResponsiveContainer>
              <LineChart data={data.curve} margin={{ top: 16, right: 24, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#f4f4f5" />
                <XAxis dataKey="price" type="number" domain={[lo, hi]} tick={axis} tickLine={false} axisLine={false} tickFormatter={compact} />
                <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={compact} width={48} />
                <Tooltip content={<ChartTip fmt={(v) => money(v)} />} labelFormatter={(v) => `Price ${money(Number(v))}`} cursor={{ stroke: '#d4d4d8' }} />
                <ReferenceLine y={0} stroke="#e11d48" strokeDasharray="4 4" />
                {[3000, 5000, 10000]
                  .filter((x) => x > lo && x < hi)
                  .map((x) => (
                    <ReferenceLine key={x} x={x} stroke="#d97706" strokeDasharray="2 4" label={{ value: `${compact(x)} tariff`, position: 'insideTopRight', fontSize: 10, fill: '#b45309' }} />
                  ))}
                {data.break_even && data.break_even > lo && (
                  <ReferenceLine x={data.break_even} stroke="#a1a1aa" strokeDasharray="4 4" label={{ value: 'break-even', position: 'insideBottomRight', fontSize: 10, fill: '#71717a' }} />
                )}
                <Line type="stepAfter" dataKey="margin" name="Margin" stroke="#18181b" strokeWidth={2} dot={false} animationDuration={1200} />
                <ReferenceDot x={p.sale_price} y={data.current.margin} r={5} fill="#fff" stroke="#18181b" strokeWidth={2} />
                <ReferenceDot x={cur} y={data.what_if.margin} r={6} fill="#4f46e5" stroke="#fff" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader title="Sales history" hint="Delivered orders per month: revenue and margin after all costs" />
          <div className="h-56 px-2 pt-4 pb-2">
            <ResponsiveContainer>
              <BarChart data={data.history} margin={{ top: 8, right: 16, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#f4f4f5" />
                <XAxis dataKey="month" tick={axis} tickLine={false} axisLine={false} />
                <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={compact} width={48} />
                <Tooltip content={<ChartTip fmt={(v) => money(v)} />} cursor={{ fill: '#fafafa' }} />
                <RBar dataKey="revenue" name="Revenue" fill="#e4e4e7" radius={[6, 6, 0, 0]} />
                <RBar dataKey="margin" name="Margin" fill="#18181b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </Stagger>
    </div>
  )
}

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className={cn('flex justify-between border-b border-dashed border-zinc-100 pb-2', strong && 'font-semibold text-zinc-900')}>
      <span className={strong ? '' : 'text-zinc-500'}>{k}</span>
      <span className="tabular-nums">{v}</span>
    </div>
  )
}
