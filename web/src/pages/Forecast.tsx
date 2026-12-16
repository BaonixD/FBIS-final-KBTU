import { motion } from 'motion/react'
import { BrainCircuit, Gauge, Megaphone, Scale, UserCheck } from 'lucide-react'
import {
  Bar as RBar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AskAi } from '../components/AiChat'
import { Bar, Card, CardHeader, ChartTip, NumberTicker, PageHeader, PageSkeleton, Stagger } from '../components/ui'
import { num, useApi } from '../lib/api'

type F = {
  metrics: { method: string; wape_all: number; wape_top50: number; mae: number; bias_pct: number }[]
  weeks: { week: string; actual: number; naive: number; ma4: number; ml: number; promo: boolean }[]
  next_total: number
  top: { sku: string; name: string; units: number; stock: number }[]
}

const axis = { fontSize: 11, fill: '#a1a1aa' }

export default function ForecastPage() {
  const { data } = useApi<F>('/forecast')
  if (!data) return <PageSkeleton />
  const ml = data.metrics.find((m) => m.method.startsWith('Gradient'))!
  const ma = data.metrics.find((m) => m.method.startsWith('4-week'))!
  const promo = data.weeks.find((w) => w.promo)
  const errs = data.metrics.map((m) => ({
    name: m.method.replace(' (last week)', '').replace('4-week moving average', '4-week avg').replace('Gradient boosting', 'Gradient boosting'),
    all: +(m.wape_all * 100).toFixed(1),
    top: +(m.wape_top50 * 100).toFixed(1),
  }))
  const maxTop = Math.max(...data.top.map((t) => t.units))

  const cards = [
    { icon: Gauge, label: 'WAPE, 50 best sellers', value: ml.wape_top50 * 100, dec: 1, suf: '%', note: `vs ${num(ma.wape_top50 * 100, 1)}% for the 4-week average` },
    { icon: Scale, label: 'Bias', value: ml.bias_pct, dec: 1, suf: '%', note: `vs ${num(ma.bias_pct, 1)}% — the average keeps ordering too little` },
    { icon: Megaphone, label: 'Promotion week forecast', value: promo?.ml ?? 0, dec: 0, suf: ' units', note: `${num(promo?.actual)} sold · 4-week avg expected ${num(promo?.ma4)}` },
    { icon: BrainCircuit, label: 'Next 4 weeks', value: data.next_total, dec: 0, suf: ' units', note: 'forecast for all 300 products' },
  ]

  return (
    <div>
      <PageHeader eyebrow="Part 4 · AI component" title="Demand forecast">
        Gradient boosting (scikit-learn, Poisson loss) trained on weekly sales of all 300 products: lags of 1–4 weeks, 4-
        and 8-week averages, category, price, month and announced promotion weeks. Tested one week ahead on the last 8
        weeks, against two simple baselines.
      </PageHeader>

      <AskAi title="Ask the AI assistant about this forecast" questions={['How much can I trust the forecast?', 'What should I reorder this week, and why?']} />

      <Stagger className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {cards.map((c, i) => (
          <Card key={c.label} className={i === 2 ? 'border-beam p-5' : 'p-5'} whileHover={{ y: -3 }}>
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-500">
              <c.icon className="size-3.5" /> {c.label}
            </div>
            <div className="mt-3 text-3xl font-semibold tracking-tight">
              <NumberTicker value={c.value} decimals={c.dec} suffix={c.suf} />
            </div>
            <div className="mt-2 text-xs text-zinc-500">{c.note}</div>
          </Card>
        ))}
      </Stagger>

      <Stagger className="mt-4 grid gap-4 lg:grid-cols-3" delay={0.15}>
        <Card className="lg:col-span-2">
          <CardHeader title="Test weeks: units sold vs. forecast" hint="Each week is forecast only with data from before it. The shaded week is the November promotion." />
          <div className="h-80 px-2 pt-4 pb-2">
            <ResponsiveContainer>
              <LineChart data={data.weeks} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#f4f4f5" />
                {promo && <ReferenceArea x1={data.weeks[data.weeks.length - 2].week} x2={promo.week} fill="#4f46e5" fillOpacity={0.06} />}
                <XAxis dataKey="week" tick={axis} tickLine={false} axisLine={false} />
                <YAxis tick={axis} tickLine={false} axisLine={false} width={40} />
                <Tooltip content={<ChartTip fmt={(v) => num(v)} />} cursor={{ stroke: '#d4d4d8' }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <Line dataKey="actual" name="Actual" stroke="#18181b" strokeWidth={2.5} dot={{ r: 3 }} animationDuration={1200} />
                <Line dataKey="ml" name="Gradient boosting" stroke="#4f46e5" strokeWidth={2} strokeDasharray="6 4" dot={false} animationDuration={1500} />
                <Line dataKey="ma4" name="4-week average" stroke="#a1a1aa" strokeWidth={1.5} strokeDasharray="2 4" dot={false} animationDuration={1800} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <CardHeader title="Forecast error (WAPE)" hint="Lower is better" />
          <div className="h-80 px-2 pt-4 pb-2">
            <ResponsiveContainer>
              <BarChart data={errs} margin={{ top: 10, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#f4f4f5" />
                <XAxis dataKey="name" tick={{ ...axis, fontSize: 10 }} tickLine={false} axisLine={false} interval={0} />
                <YAxis tick={axis} tickLine={false} axisLine={false} tickFormatter={(v) => `${v}%`} />
                <Tooltip content={<ChartTip fmt={(v) => `${v}%`} />} cursor={{ fill: '#fafafa' }} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                <RBar dataKey="all" name="All 300" fill="#d4d4d8" radius={[6, 6, 0, 0]} />
                <RBar dataKey="top" name="Top 50" fill="#18181b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </Stagger>

      <Stagger className="mt-4 grid gap-4 lg:grid-cols-3" delay={0.25}>
        <Card className="lg:col-span-2">
          <CardHeader title="Expected demand, next 4 weeks" hint="Top 10 products; these numbers drive the reorder quantities" />
          <div className="space-y-3 px-5 pt-5 pb-5">
            {data.top.map((t, i) => (
              <motion.div key={t.sku} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.04 }} className="grid grid-cols-[1fr_90px_90px] items-center gap-4 text-sm">
                <div className="min-w-0">
                  <div className="mb-1 truncate">{t.name}</div>
                  <Bar value={t.units} max={maxTop} />
                </div>
                <span className="text-right font-medium tabular-nums">{num(t.units)} units</span>
                <span className={`text-right text-xs tabular-nums ${t.stock < t.units ? 'text-rose-600' : 'text-zinc-500'}`}>{num(t.stock)} in stock</span>
              </motion.div>
            ))}
          </div>
        </Card>

        <Card className="flex flex-col p-5">
          <div className="grid size-10 place-items-center rounded-xl bg-zinc-900 text-white">
            <UserCheck className="size-5" />
          </div>
          <h3 className="mt-4 text-sm font-semibold">Human in the loop</h3>
          <p className="mt-1 text-xs leading-relaxed text-zinc-500">
            The forecast only drafts purchase orders. The owner reviews, edits quantities and approves each one, and marks
            promotion weeks in advance.
          </p>
          <h3 className="mt-5 text-sm font-semibold">Honest limits</h3>
          <ul className="mt-1 space-y-1 text-xs leading-relaxed text-zinc-500">
            <li>· Across all products it ties with the 4-week average ({num(ml.wape_all * 100, 1)}% vs {num(ma.wape_all * 100, 1)}%).</li>
            <li>· Six months of synthetic data, no December history.</li>
            <li>· Weak on slow movers that sell 0–2 units a week.</li>
          </ul>
        </Card>
      </Stagger>
    </div>
  )
}
