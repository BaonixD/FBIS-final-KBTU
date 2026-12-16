import { motion } from 'motion/react'
import { ChevronRight, Search, Sparkles } from 'lucide-react'
import { useDeferredValue, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Badge, Button, Card, CardHeader, NumberTicker, PageHeader, PageSkeleton, Stagger } from '../components/ui'
import { api, compact, money, num, pct, useApi, type Result } from '../lib/api'
import { cn } from '../lib/cn'
import { SEGMENT_LABEL, SEGMENT_TONE, type CrmCustomer, type CrmSummary, type Segment } from '../lib/shop'

export default function CustomersPage() {
  const [seg, setSeg] = useState<Segment | ''>('')
  const [q, setQ] = useState('')
  const query = useDeferredValue(q.trim())
  const { data: s, reload } = useApi<CrmSummary>('/crm/summary')
  const { data: list } = useApi<{ total: number; rows: CrmCustomer[] }>(`/crm/customers?segment=${seg}&q=${encodeURIComponent(query)}`)
  const nav = useNavigate()

  if (!s) return <PageSkeleton />
  return (
    <div>
      <PageHeader eyebrow="CRM" title="Customers">
        Customers grouped by RFM: how recently they bought, how often and how much. Click a group to filter. One promotion
        targets a group and is applied in the web shop cart automatically.
      </PageHeader>

      <Stagger className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {s.groups.map((g) => (
          <Card
            key={g.segment}
            whileHover={{ y: -3 }}
            onClick={() => setSeg(seg === g.segment ? '' : g.segment)}
            className={cn('cursor-pointer p-4 transition-shadow', seg === g.segment && 'ring-2 ring-zinc-900')}
          >
            <div className="flex items-center justify-between">
              <Badge tone={SEGMENT_TONE[g.segment]}>{g.label}</Badge>
              <span className="text-[11px] text-zinc-400 tabular-nums">{pct(g.share)}</span>
            </div>
            <div className="mt-3 text-2xl font-semibold tracking-tight">
              <NumberTicker value={g.customers} />
            </div>
            <div className="mt-1 text-[11px] text-zinc-500">{compact(g.revenue)} ₸ spent · {num(g.avg_orders, 1)} orders avg</div>
            <div className="mt-2 text-[11px] leading-snug text-zinc-400">{g.rule}</div>
          </Card>
        ))}
      </Stagger>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <PromotionCard s={s} onSaved={reload} />

        <Card className="lg:col-span-2">
          <CardHeader
            title={seg ? `${SEGMENT_LABEL[seg]} customers` : 'All customers'}
            hint={list ? `${num(list.total)} customers${list.total > list.rows.length ? `, top ${list.rows.length} by money spent` : ''}` : '…'}
            right={
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Name or city"
                  className="h-8 w-36 rounded-lg border border-zinc-200 pr-2 pl-8 text-xs outline-none focus:border-zinc-400 sm:w-48"
                />
              </div>
            }
          />
          <div className="mt-3 max-h-[560px] overflow-auto">
            <table className="hidden w-full text-sm sm:table">
              <thead className="sticky top-0 bg-white text-left text-[11px] text-zinc-500">
                <tr className="border-b border-zinc-100">
                  <th className="px-5 py-2 font-medium">Customer</th>
                  <th className="px-2 py-2 font-medium">Group</th>
                  <th className="px-2 py-2 text-right font-medium">Orders</th>
                  <th className="px-2 py-2 text-right font-medium">Spent</th>
                  <th className="px-5 py-2 text-right font-medium">Last order</th>
                </tr>
              </thead>
              <tbody>
                {list?.rows.map((c) => (
                  <tr key={c.customer_id} onClick={() => nav(`/customers/${c.customer_id}`)} className="cursor-pointer border-b border-zinc-50 hover:bg-zinc-50">
                    <td className="px-5 py-2">
                      <div className="font-medium">{c.name}</div>
                      <div className="text-[11px] text-zinc-500">{c.city}</div>
                    </td>
                    <td className="px-2 py-2">
                      <Badge tone={SEGMENT_TONE[c.segment]}>{SEGMENT_LABEL[c.segment]}</Badge>
                    </td>
                    <td className="px-2 py-2 text-right tabular-nums">{c.orders}</td>
                    <td className="px-2 py-2 text-right tabular-nums">{money(c.spent)}</td>
                    <td className="px-5 py-2 text-right text-xs text-zinc-500 tabular-nums">{c.days} days ago</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* phone: cards instead of a table */}
            <ul className="divide-y divide-zinc-100 sm:hidden">
              {list?.rows.map((c) => (
                <li key={c.customer_id}>
                  <Link to={`/customers/${c.customer_id}`} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-sm font-medium">
                        {c.name} <Badge tone={SEGMENT_TONE[c.segment]}>{SEGMENT_LABEL[c.segment]}</Badge>
                      </div>
                      <div className="text-[11px] text-zinc-500">{c.city} · {c.orders} orders · {c.days} days ago</div>
                    </div>
                    <span className="text-sm tabular-nums">{compact(c.spent)} ₸</span>
                    <ChevronRight className="size-4 text-zinc-300" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>
    </div>
  )
}

function PromotionCard({ s, onSaved }: { s: CrmSummary; onSaved: () => void }) {
  const p = s.promotion
  const [segment, setSegment] = useState<Segment>(p.segment)
  const [text, setText] = useState(String(p.discount_pct)) // what is typed; digits only, no leading zero
  const discount = Number(text)
  const valid = discount >= 1 && discount <= 50
  const [active, setActive] = useState(p.active)
  useEffect(() => {
    setSegment(p.segment)
    setText(String(p.discount_pct))
    setActive(p.active)
  }, [p.segment, p.discount_pct, p.active])
  const target = s.groups.find((g) => g.segment === segment)
  const dirty = segment !== p.segment || discount !== p.discount_pct || active !== p.active

  const save = async () => {
    try {
      const r = await api<Result>('/crm/promotion', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ segment, discount_pct: discount, active }),
      })
      if (r.ok) toast.success(r.message)
      else toast.error(r.message)
      onSaved()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <Card className="flex flex-col">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="size-3.5 text-rose-600" /> Automatic promotion
          </span>
        }
        hint={`"${p.name}": the shop applies it in the cart, no code needed`}
        right={
          <button
            role="switch"
            aria-checked={active}
            aria-label="Promotion on or off"
            onClick={() => setActive(!active)}
            className={cn('relative h-6 w-10 shrink-0 rounded-full transition-colors', active ? 'bg-emerald-500' : 'bg-zinc-300')}
          >
            <motion.span layout className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow', active ? 'right-0.5' : 'left-0.5')} />
          </button>
        }
      />
      <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-5">
        <div>
          <div className="mb-1.5 text-xs font-medium text-zinc-600">Group</div>
          <div className="grid grid-cols-2 gap-1.5">
            {s.groups.map((g) => (
              <button
                key={g.segment}
                onClick={() => setSegment(g.segment)}
                className={cn(
                  'rounded-lg border px-3 py-1.5 text-xs font-medium transition',
                  segment === g.segment ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 text-zinc-600 hover:border-zinc-300',
                )}
              >
                {g.label}
              </button>
            ))}
          </div>
          <div className="mt-1.5 text-[11px] text-zinc-500">{target && `${num(target.customers)} customers: ${target.rule}`}</div>
        </div>
        <label className="text-xs font-medium text-zinc-600">
          Discount, %
          <div className="relative mt-1.5">
            <input
              inputMode="numeric"
              value={text}
              onChange={(e) => setText(e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 2))}
              onFocus={(e) => e.target.select()} // a click selects the old value, so typing replaces it
              placeholder="10"
              className={cn(
                'h-9 w-full rounded-xl border px-3 pr-8 text-sm tabular-nums outline-none',
                valid || !text ? 'border-zinc-200 focus:border-zinc-400' : 'border-rose-300 focus:border-rose-400',
              )}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-zinc-400">%</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {[5, 10, 15, 20, 30].map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setText(String(v))}
                className={cn(
                  'rounded-lg border px-2.5 py-1 text-xs font-medium tabular-nums transition',
                  discount === v ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 text-zinc-600 hover:border-zinc-300',
                )}
              >
                {v}%
              </button>
            ))}
          </div>
          <div className={cn('mt-1.5 text-[11px] font-normal', valid || !text ? 'text-zinc-500' : 'text-rose-600')}>
            {text && !valid ? 'The discount can be from 1% to 50%.' : 'From 1% to 50%.'}
          </div>
        </label>
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-zinc-50 p-3 text-center">
          <Stat label="orders" value={num(p.used.orders)} />
          <Stat label="revenue" value={`${compact(p.used.revenue)} ₸`} />
          <Stat label="discount given" value={`${compact(p.used.discount)} ₸`} />
        </div>
        <Button variant="primary" className="mt-auto" disabled={!dirty || !valid} onClick={save}>
          Save promotion
        </Button>
      </div>
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] text-zinc-500">{label}</div>
    </div>
  )
}
