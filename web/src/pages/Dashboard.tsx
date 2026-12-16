import { motion } from 'motion/react'
import { ArrowUpRight, Clock3, PackageX, Percent, Repeat2, ShoppingCart, Warehouse } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar as RBar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CustomerGroups } from '../components/CustomerGroups'
import { Badge, Bar, Card, CardHeader, ChartTip, NumberTicker, PageHeader, PageSkeleton, Segmented, Sparkline, Stagger } from '../components/ui'
import { compact, money, num, pct, useApi, type Dashboard } from '../lib/api'

const axis = { fontSize: 11, fill: '#a1a1aa' }

export default function DashboardPage() {
  const [days, setDays] = useState<'30' | '90' | 'all'>('90')
  const { data: d, reload } = useApi<Dashboard>(`/dashboard?days=${days}`)
  useEffect(() => {
    window.addEventListener('demo-reset', reload)
    return () => window.removeEventListener('demo-reset', reload)
  }, [reload])

  if (!d) return <PageSkeleton />
  const w = d.weekly
  const k = d.kpi
  const kpis = [
    { label: 'Orders', icon: ShoppingCart, value: k.orders, dec: 0, suf: '', foot: `${compact(k.revenue)} ₸ shipped revenue`, spark: w.map((x) => x.orders), decision: 'how many packers per shift' },
    { label: 'Order → dispatch', icon: Clock3, value: k.proc_hours, dec: 1, suf: ' h', foot: 'average, shipped orders', spark: w.map((x) => x.proc_hours), target: 'target < 6 h', decision: 'which orders to pack first' },
    { label: 'Lost to stock-outs', icon: PackageX, value: k.stockout_pct, dec: 1, suf: '%', foot: 'orders cancelled, no stock', spark: w.map((x) => x.stockout_pct), bad: true, target: 'target < 1%', decision: 'what to reorder, how much' },
    { label: 'Gross margin', icon: Percent, value: k.margin_pct, dec: 1, suf: '%', foot: 'after goods, commission, delivery', spark: w.map((x) => x.margin_pct ?? 0), decision: 'which prices to change' },
    { label: 'Repeat customers', icon: Repeat2, value: k.repeat_pct, dec: 1, suf: '%', foot: 'of customers in period', spark: null, decision: 'which group gets a promotion' },
    { label: 'At reorder point', icon: Warehouse, value: k.low_stock, dec: 0, suf: '', foot: 'products', spark: null, link: '/reorder', decision: "this week's purchase order" },
  ]
  const maxTop = Math.max(...d.top.map((t) => t.margin))
  const chTotal = d.channels.reduce((s, c) => s + c.revenue, 0)
  const startWeek = w.find((x) => x.week >= d.start)?.week

  return (
    <div>
      <PageHeader
        eyebrow="Overview"
        title="Dashboard"
        right={
          <div className="flex items-center gap-3">
            <span className="hidden text-xs text-zinc-500 tabular-nums md:block">
              {d.start} → {d.end}
            </span>
            <Segmented
              value={days}
              onChange={setDays}
              options={[
                { value: '30', label: '30 days' },
                { value: '90', label: '90 days' },
                { value: 'all', label: 'All' },
              ]}
            />
          </div>
        }
      >
        Six KPIs straight from the SQLite database. Every number is a SQL query over orders, stock movements and the
        margin view.
      </PageHeader>

      <Today t={d.today} />

      <Stagger key={days} className="grid grid-cols-2 gap-4 lg:grid-cols-3 xl:grid-cols-6">
        {kpis.map((x, i) => (
          <Card key={x.label} whileHover={{ y: -3 }} className={i === 2 ? 'border-beam flex flex-col p-4' : 'flex flex-col p-4'}>
            <div className="flex items-center justify-between text-xs text-zinc-500">
              <span className="font-medium">{x.label}</span>
              <x.icon className="size-3.5" strokeWidth={1.8} />
            </div>
            <div className={`mt-3 text-[28px] leading-none font-semibold tracking-tight ${x.bad ? 'text-rose-600' : ''}`}>
              <NumberTicker value={x.value ?? 0} decimals={x.dec} suffix={x.suf} />
            </div>
            <div className="mt-auto pt-3">
              {x.spark ? (
                <Sparkline data={x.spark} color={x.bad ? '#e11d48' : '#18181b'} />
              ) : x.link ? (
                <Link to={x.link} className="inline-flex items-center gap-1 text-xs font-medium text-zinc-900 hover:underline">
                  Open reorder list <ArrowUpRight className="size-3" />
                </Link>
              ) : (
                <div className="h-10" />
              )}
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="truncate">{x.foot}</span>
                {x.target && <span className="shrink-0 text-zinc-500">{x.target}</span>}
              </div>
              <div className="mt-2 border-t border-zinc-100 pt-2 text-[11px] leading-snug text-zinc-500">
                <span className="font-medium text-indigo-600">Supports:</span> {x.decision}
              </div>
            </div>
          </Card>
        ))}
      </Stagger>

      <Stagger className="mt-4 grid gap-4 lg:grid-cols-3" delay={0.15}>
        <Card className="lg:col-span-2">
          <CardHeader
            title="Weekly revenue"
            hint="Shipped and delivered orders, ₸. The shaded band is the selected period; spikes are promotion weeks."
          />
          <div className="h-72 px-2 pt-4 pb-2">
            <ResponsiveContainer>
              <AreaChart data={w} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#18181b" stopOpacity={0.16} />
                    <stop offset="100%" stopColor="#18181b" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} stroke="#f4f4f5" />
                {startWeek && <ReferenceArea x1={startWeek} x2={w[w.length - 1].week} fill="#6366f1" fillOpacity={0.05} />}
                <XAxis dataKey="week" tick={axis} tickLine={false} axisLine={false} tickFormatter={(v: string) => v.slice(5)} minTickGap={24} />
                <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={compact} width={44} />
                <Tooltip content={<ChartTip fmt={(v) => money(v)} />} cursor={{ stroke: '#d4d4d8' }} />
                <Area type="monotone" name="Revenue" dataKey="revenue" stroke="#18181b" strokeWidth={2} fill="url(#rev)" animationDuration={1400} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Revenue per channel" hint="Margin after all Kaspi costs" />
          <div className="space-y-5 px-5 pt-6 pb-5">
            {d.channels.map((c) => (
              <div key={c.channel}>
                <div className="mb-1.5 flex items-baseline justify-between text-sm">
                  <span className="font-medium capitalize">{c.channel}</span>
                  <span className="text-zinc-900 tabular-nums">{money(c.revenue)}</span>
                </div>
                <Bar value={c.revenue} max={chTotal} tone={c.channel === 'kaspi' ? 'dark' : 'green'} />
                <div className="mt-1.5 flex justify-between text-[11px] text-zinc-500">
                  <span>{num(c.orders)} orders · {pct((100 * c.revenue) / chTotal)} of revenue</span>
                  <span className="font-medium text-zinc-700">margin {pct(c.margin_pct)}</span>
                </div>
              </div>
            ))}
            <p className="rounded-xl bg-zinc-50 p-3 text-xs leading-relaxed text-zinc-600">
              Kaspi brings most of the sales but the lowest margin: commission and delivery carry 16% VAT on top.
            </p>
          </div>
        </Card>
      </Stagger>

      <Stagger className="mt-4 grid gap-4 lg:grid-cols-3" delay={0.25}>
        <Card>
          <CardHeader title="Orders lost to stock-outs" hint="Share of orders cancelled because the item was not there" />
          <div className="h-60 px-2 pt-4 pb-2">
            <ResponsiveContainer>
              <BarChart data={d.stockout} margin={{ top: 20, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#f4f4f5" />
                <XAxis dataKey="month" tick={axis} tickLine={false} axisLine={false} />
                <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip content={<ChartTip fmt={(v, n) => (n === 'Lost' ? pct(v) : money(v))} />} cursor={{ fill: '#fafafa' }} />
                <RBar dataKey="pct" name="Lost" radius={[6, 6, 0, 0]} animationDuration={1100}>
                  {d.stockout.map((s) => (
                    <Cell key={s.month} fill={s.pct >= 8 ? '#e11d48' : '#18181b'} />
                  ))}
                  <LabelList dataKey="pct" position="top" formatter={(v) => pct(Number(v))} style={{ fontSize: 10, fill: '#52525b' }} />
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Order to dispatch by weekday" hint="Average hours; the TO-BE target is under 6 h" />
          <div className="h-60 px-2 pt-4 pb-2">
            <ResponsiveContainer>
              <BarChart data={d.weekday} margin={{ top: 20, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#f4f4f5" />
                <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} />
                <YAxis tick={axis} tickLine={false} axisLine={false} domain={[0, (m: number) => Math.ceil(m) + 2]} allowDecimals={false} />
                <Tooltip content={<ChartTip fmt={(v) => `${num(v, 1)} h`} />} cursor={{ fill: '#fafafa' }} />
                <ReferenceLine y={6} stroke="#059669" strokeDasharray="4 4" label={{ value: 'target 6 h', position: 'insideBottomRight', fontSize: 10, fill: '#059669' }} />
                <RBar dataKey="hours" name="Hours" fill="#a1a1aa" radius={[6, 6, 0, 0]} animationDuration={1100}>
                  <LabelList dataKey="hours" position="top" formatter={(v) => num(Number(v), 1)} style={{ fontSize: 10, fill: '#52525b' }} />
                </RBar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="flex flex-col">
          <CardHeader title="Top products by margin" hint="In the selected period" right={<Badge tone="red" dot>{d.low_margin} below 5%</Badge>} />
          <div className="flex-1 space-y-2.5 px-5 pt-4 pb-4">
            {d.top.slice(0, 6).map((t, i) => (
              <motion.div key={t.sku} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.05 }}>
                <Link to={`/products/${t.sku}`} className="group block">
                  <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                    <span className="truncate font-medium text-zinc-800 group-hover:underline">{t.name}</span>
                    <span className="shrink-0 text-zinc-900 tabular-nums">{compact(t.margin)} ₸</span>
                  </div>
                  <Bar value={t.margin} max={maxTop} />
                </Link>
              </motion.div>
            ))}
          </div>
          <Link to="/products?flag=low" className="flex items-center justify-between border-t border-zinc-100 px-5 py-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
            Review low-margin prices <ArrowUpRight className="size-3.5" />
          </Link>
        </Card>
      </Stagger>

      <Stagger className="mt-4 grid gap-4 lg:grid-cols-3" delay={0.35}>
        <CustomerGroups refreshKey={days} />
        <div className="grid gap-4 lg:col-span-2">
          <Card className="p-5">
            <div className="flex items-center gap-2"><Badge tone="dark">Operational · structured</Badge></div>
            <h4 className="mt-3 text-sm font-semibold">What to reorder this week, and how much?</h4>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              Rule: expected sales over lead time + 1 week, plus 25% safety stock, minus stock and open orders. The system
              proposes, the owner confirms.
            </p>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2"><Badge tone="indigo">Managerial · semi-structured</Badge></div>
            <h4 className="mt-3 text-sm font-semibold">Which prices should change?</h4>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              The system shows margin and the break-even price; the owner judges how rivals on the same Kaspi card and buyers
              will react.
            </p>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-2"><Badge tone="indigo">Managerial · semi-structured</Badge></div>
            <h4 className="mt-3 text-sm font-semibold">Which customer group gets a promotion?</h4>
            <p className="mt-1 text-xs leading-relaxed text-zinc-500">
              CRM groups customers by recency, frequency and money spent. The owner picks the group and the discount; the web
              shop applies it in the cart automatically.
            </p>
          </Card>
        </div>
      </Stagger>
    </div>
  )
}

/** Today on the demo clock: moves as soon as an order is imported, packed or an alert appears. */
function Today({ t }: { t: Dashboard['today'] }) {
  const items = [
    { label: 'Orders today', value: t.orders, to: '/orders' },
    { label: 'Shipped today', value: t.shipped, to: '/orders' },
    { label: 'Revenue shipped today', value: t.revenue, money: true, to: '/orders' },
    { label: 'Waiting to pack', value: t.to_pack, to: '/queue' },
    { label: 'Low-stock alerts', value: t.alerts, to: '/reorder', bad: t.alerts > 0 },
  ]
  return (
    <Card className="mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex shrink-0 items-center gap-2 text-xs font-medium text-zinc-500 sm:w-28">
        <span className="relative flex size-2">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
          <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
        </span>
        Today · {t.date.slice(5)}
      </div>
      <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-5">
        {items.map((x) => (
          <Link key={x.label} to={x.to} className="group">
            <div className={`text-lg font-semibold tabular-nums ${x.bad ? 'text-rose-600' : ''}`}>
              <NumberTicker value={x.value} suffix={x.money ? ' ₸' : ''} />
            </div>
            <div className="text-[11px] text-zinc-500 group-hover:text-zinc-900">{x.label}</div>
          </Link>
        ))}
      </div>
    </Card>
  )
}
