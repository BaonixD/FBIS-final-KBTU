import { motion } from 'motion/react'
import { ChevronRight, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Badge, Card, PageHeader, PageSkeleton, Segmented } from '../components/ui'
import { money, num, pct, useApi, type Product } from '../lib/api'
import { cn } from '../lib/cn'

export default function ProductsPage() {
  const [params, setParams] = useSearchParams()
  const flag = (params.get('flag') ?? '') as '' | 'low' | 'reorder'
  const { data } = useApi<Product[]>(`/products?flag=${flag}`)
  const [term, setTerm] = useState('')
  const nav = useNavigate()

  const rows = useMemo(() => {
    const t = term.toLowerCase()
    return (data ?? []).filter((p) => !t || p.name.toLowerCase().includes(t) || p.sku.toLowerCase().includes(t) || p.category.toLowerCase().includes(t))
  }, [data, term])

  return (
    <div>
      <PageHeader eyebrow="Feature 3" title="Products & margin">
        Margin per unit after purchase cost, Kaspi commission and delivery, each with 16% VAT on top — for a single-item
        order outside Almaty, the most expensive case. Sorted from the weakest margin.
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented
          value={flag}
          onChange={(v) => setParams(v ? { flag: v } : {})}
          options={[
            { value: '', label: 'All products' },
            { value: 'low', label: 'Below 5% margin' },
            { value: 'reorder', label: 'At reorder point' },
          ]}
        />
        <label className="relative w-full sm:w-auto">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
          <input
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search name, SKU, category"
            className="h-10 w-full rounded-xl sm:w-72 border border-zinc-200 bg-white pr-3 pl-9 text-sm outline-none focus:border-zinc-400"
          />
        </label>
      </div>

      {!data ? (
        <PageSkeleton />
      ) : (
        <>
        {/* phone: one compact card per product */}
        <Card initial="hidden" animate="show" className="divide-y divide-zinc-100 overflow-hidden sm:hidden">
          {rows.slice(0, 80).map((p) => (
            <button key={p.sku} onClick={() => nav(`/products/${p.sku}`)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-zinc-50">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{p.name}</span>
                <span className="block truncate text-xs text-zinc-400">
                  <span className="font-mono">{p.sku}</span> · {p.category}
                </span>
                <span className="mt-1 flex items-center gap-2 text-xs text-zinc-500">
                  Stock{' '}
                  {p.stock_qty <= p.reorder_point ? <Badge tone={p.stock_qty <= 0 ? 'red' : 'amber'}>{num(p.stock_qty)}</Badge> : <span className="tabular-nums text-zinc-700">{num(p.stock_qty)}</span>}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-sm tabular-nums">{money(p.sale_price)}</span>
                <span className={cn('block text-xs font-medium tabular-nums', p.unit_margin_pct < 0 ? 'text-rose-600' : p.unit_margin_pct < 5 ? 'text-amber-700' : 'text-emerald-700')}>
                  {pct(p.unit_margin_pct)} margin
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-zinc-300" />
            </button>
          ))}
          <div className="px-4 py-3 text-xs text-zinc-500">{rows.length} products{rows.length > 80 ? ' · search to narrow down' : ''}</div>
        </Card>
        <Card initial="hidden" animate="show" className="hidden overflow-hidden sm:block">
          <div className="grid grid-cols-[110px_1fr_100px_100px_90px_180px_24px] gap-4 border-b border-zinc-100 px-5 py-3 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
            <span>SKU</span>
            <span>Product</span>
            <span className="text-right">Price</span>
            <span className="text-right">Cost</span>
            <span className="text-right">Stock</span>
            <span>Unit margin</span>
            <span />
          </div>
          <div className="max-h-[65vh] divide-y divide-zinc-100 overflow-y-auto">
            {rows.map((p, i) => (
              <motion.button
                key={p.sku}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 25) * 0.02 }}
                onClick={() => nav(`/products/${p.sku}`)}
                className="group grid w-full grid-cols-[110px_1fr_100px_100px_90px_180px_24px] items-center gap-4 px-5 py-2.5 text-left text-sm hover:bg-zinc-50"
              >
                <span className="font-mono text-xs text-zinc-500">{p.sku}</span>
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="text-xs text-zinc-400">{p.category}</span>
                </span>
                <span className="text-right tabular-nums">{money(p.sale_price)}</span>
                <span className="text-right text-zinc-500 tabular-nums">{money(p.purchase_cost)}</span>
                <span className="text-right tabular-nums">
                  {p.stock_qty <= p.reorder_point ? <Badge tone={p.stock_qty <= 0 ? 'red' : 'amber'}>{num(p.stock_qty)}</Badge> : num(p.stock_qty)}
                </span>
                <span className="flex items-center gap-3">
                  <span className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-100">
                    <span
                      className={cn('absolute inset-y-0 left-0 rounded-full', p.unit_margin_pct < 0 ? 'bg-rose-500' : p.unit_margin_pct < 5 ? 'bg-amber-500' : 'bg-emerald-500')}
                      style={{ width: `${Math.min(100, Math.abs(p.unit_margin_pct) * 2.5)}%` }}
                    />
                  </span>
                  <span className={cn('w-14 text-right text-xs font-medium tabular-nums', p.unit_margin_pct < 0 ? 'text-rose-600' : p.unit_margin_pct < 5 ? 'text-amber-700' : 'text-zinc-700')}>
                    {pct(p.unit_margin_pct)}
                  </span>
                </span>
                <ChevronRight className="size-4 text-zinc-300 transition-transform group-hover:translate-x-0.5 group-hover:text-zinc-600" />
              </motion.button>
            ))}
          </div>
          <div className="border-t border-zinc-100 px-5 py-3 text-xs text-zinc-500">{rows.length} products</div>
        </Card>
        </>
      )}
    </div>
  )
}
