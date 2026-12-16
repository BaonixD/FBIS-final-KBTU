import { ArrowUpRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { compact, num, pct, useApi } from '../lib/api'
import type { CrmSummary } from '../lib/shop'
import { Bar, Card, CardHeader } from './ui'

const TONE = { vip: 'dark', regular: 'green', new: 'dark', sleeping: 'amber' } as const

/** Dashboard card: CRM groups, repeat customers and how the promotion is doing (crm.summary). */
export function CustomerGroups({ refreshKey }: { refreshKey?: string }) {
  const { data: s } = useApi<CrmSummary>(`/crm/summary?k=${refreshKey ?? ''}`)
  if (!s) return <Card className="h-full min-h-60" />
  const max = Math.max(...s.groups.map((g) => g.customers))
  const p = s.promotion
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Customer groups (CRM)"
        hint={`${num(s.customers)} buying customers · ${pct(s.repeat_pct)} bought more than once`}
      />
      <div className="flex-1 space-y-3 px-5 pt-4 pb-4">
        {s.groups.map((g) => (
          <div key={g.segment}>
            <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
              <span className="font-medium text-zinc-800">{g.label}</span>
              <span className="text-zinc-500 tabular-nums">
                {num(g.customers)} · {compact(g.revenue)} ₸
              </span>
            </div>
            <Bar value={g.customers} max={max} tone={TONE[g.segment]} />
          </div>
        ))}
        <div className="text-[11px] text-zinc-500">
          <span className="font-medium text-indigo-600">Supports:</span> which group gets a promotion, and how big
        </div>
        <div className="flex items-start gap-2 rounded-xl bg-zinc-50 p-3 text-[11px] leading-relaxed text-zinc-600">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-rose-600" />
          <span>
            “{p.name}” {p.active ? `−${p.discount_pct}% for ${s.groups.find((g) => g.segment === p.segment)?.label}` : 'is off'}:{' '}
            {num(p.used.orders)} orders, {compact(p.used.discount)} ₸ discount. Web shop orders: {num(s.web_orders)}.
          </span>
        </div>
      </div>
      <Link to="/customers" className="flex items-center justify-between border-t border-zinc-100 px-5 py-3 text-xs font-medium text-zinc-700 hover:bg-zinc-50">
        Open CRM <ArrowUpRight className="size-3.5" />
      </Link>
    </Card>
  )
}
