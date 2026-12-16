import { ArrowLeft, Sparkles } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Badge, Bar, Card, CardHeader, PageHeader, PageSkeleton, Stagger } from '../components/ui'
import { money, STATUS_TONE, statusLabel, useApi } from '../lib/api'
import { SEGMENT_TONE, type Promotion, type Segment } from '../lib/shop'

type Detail = {
  customer: { customer_id: number; name: string; phone: string; city: string; first_order_date: string }
  rfm: { orders: number; spent: number; last_order: string | null; days: number | null }
  segment: Segment
  segment_label: string
  rule: string
  promotion: Promotion | null
  categories: { category: string; units: number }[]
  orders: {
    order_id: number
    kaspi_order_no: string | null
    channel: string
    ordered_at: string
    status: string
    total_amount: number
    discount_amount: number | null
    units: number
  }[]
}

export default function CustomerPage() {
  const { id } = useParams()
  const { data: d, error } = useApi<Detail>(`/crm/customers/${id}`)
  if (error) return <p className="text-sm text-zinc-500">{error}</p>
  if (!d) return <PageSkeleton />
  const maxCat = Math.max(1, ...d.categories.map((c) => c.units))
  const stats = [
    { label: 'Recency', value: d.rfm.days == null ? '–' : `${d.rfm.days} days`, foot: d.rfm.last_order ? `last order ${d.rfm.last_order.slice(0, 10)}` : 'no paid order' },
    { label: 'Frequency', value: `${d.rfm.orders} orders`, foot: `customer since ${d.customer.first_order_date}` },
    { label: 'Monetary', value: money(d.rfm.spent), foot: 'paid orders in total' },
  ]

  return (
    <div>
      <Link to="/customers" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="size-3.5" /> Customers
      </Link>
      <PageHeader eyebrow={`Customer ${d.customer.customer_id}`} title={d.customer.name} right={<Badge tone={SEGMENT_TONE[d.segment]}>{d.segment_label}</Badge>}>
        {d.customer.city} · {d.customer.phone} · group rule: {d.rule}
      </PageHeader>

      <Stagger className="grid gap-3 sm:grid-cols-3">
        {stats.map((s) => (
          <Card key={s.label} className="p-4">
            <div className="text-xs font-medium text-zinc-500">{s.label}</div>
            <div className="mt-2 text-xl font-semibold tracking-tight tabular-nums">{s.value}</div>
            <div className="mt-1 text-[11px] text-zinc-400">{s.foot}</div>
          </Card>
        ))}
      </Stagger>

      {d.promotion && (
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
          <Sparkles className="size-3.5" /> Gets “{d.promotion.name}” −{d.promotion.discount_pct}% in the web shop right now.
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Order history" hint="Every order of this customer, newest first" />
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead className="text-left text-[11px] text-zinc-500">
                <tr className="border-b border-zinc-100">
                  <th className="px-5 py-2 font-medium">Order</th>
                  <th className="px-2 py-2 font-medium">Date</th>
                  <th className="px-2 py-2 font-medium">Channel</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-5 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {d.orders.map((o) => (
                  <tr key={o.order_id} className="border-b border-zinc-50 hover:bg-zinc-50">
                    <td className="px-5 py-2">
                      <Link to={`/orders/${o.order_id}`} className="font-medium hover:underline">{o.kaspi_order_no ?? `#${o.order_id}`}</Link>
                    </td>
                    <td className="px-2 py-2 text-xs text-zinc-500 tabular-nums">{o.ordered_at}</td>
                    <td className="px-2 py-2 text-xs capitalize">{o.channel}</td>
                    <td className="px-2 py-2">
                      <Badge tone={STATUS_TONE[o.status] ?? 'zinc'}>{statusLabel(o.status)}</Badge>
                    </td>
                    <td className="px-5 py-2 text-right tabular-nums">
                      {money(o.total_amount)}
                      {o.discount_amount ? <div className="text-[10px] text-rose-600">promo −{money(o.discount_amount)}</div> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card>
          <CardHeader title="What they buy" hint="Units per category, paid orders" />
          <div className="space-y-3 px-5 pt-4 pb-5">
            {d.categories.map((c) => (
              <div key={c.category}>
                <div className="mb-1 flex justify-between text-xs">
                  <span className="font-medium">{c.category}</span>
                  <span className="tabular-nums">{c.units}</span>
                </div>
                <Bar value={c.units} max={maxCat} />
              </div>
            ))}
            {d.categories.length === 0 && <p className="text-xs text-zinc-500">No paid orders yet.</p>}
          </div>
        </Card>
      </div>
    </div>
  )
}
