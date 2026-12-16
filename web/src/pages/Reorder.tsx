import { AnimatePresence, motion } from 'motion/react'
import { BrainCircuit, Check, FileText, Minus, Search, Sparkles, Truck, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useMeta } from '../components/Layout'
import { Badge, Button, Card, PageHeader, PageSkeleton, Segmented } from '../components/ui'
import { money, num, post, useApi, type Result } from '../lib/api'
import { cn } from '../lib/cn'

type Row = {
  product_id: number
  sku: string
  name: string
  category: string
  supplier: string
  purchase_cost: number
  per_day: number
  avg28: number
  source: string
  available: number
  on_order: number
  horizon: number
  suggest: number
}
type DraftItem = { sku: string; name: string; qty: number; unit_cost: number }
type Draft = { po_id: number; supplier: string; created_at: string; expected_date: string; lines: number; value: number; items: DraftItem[] }
type R = { rows: Row[]; drafts: Draft[]; has_forecast: boolean }
type Show = 'all' | 'out' | 'up' | 'picked'

const trendOf = (r: Row) => (r.avg28 ? r.per_day / r.avg28 - 1 : 0)

export default function ReorderPage() {
  const { data, reload } = useApi<R>('/reorder')
  const { refresh } = useMeta()
  const focus = useSearchParams()[0].get('sku') // opened from a low-stock alert
  const [qty, setQty] = useState<Record<number, number>>({})
  const [use, setUse] = useState<Record<number, boolean>>({})
  const [term, setTerm] = useState('')
  const [show, setShow] = useState<Show>('all')
  const [supplier, setSupplier] = useState('')
  const [category, setCategory] = useState('')
  useEffect(() => {
    if (!data) return
    setQty(Object.fromEntries(data.rows.map((r) => [r.product_id, r.suggest])))
    // nothing is selected at the start; a product opened from a low-stock alert is selected for you
    setUse(Object.fromEntries(data.rows.map((r) => [r.product_id, r.sku === focus])))
  }, [data, focus])

  const picked = useMemo(() => (data?.rows ?? []).filter((r) => use[r.product_id] && (qty[r.product_id] ?? 0) > 0), [data, use, qty])
  const suppliers = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.supplier))].sort(), [data])
  const categories = useMemo(() => [...new Set((data?.rows ?? []).map((r) => r.category))].sort(), [data])
  const rows = useMemo(() => {
    const t = term.trim().toLowerCase()
    return (data?.rows ?? []).filter(
      (r) =>
        (!t || `${r.name} ${r.sku} ${r.supplier}`.toLowerCase().includes(t)) &&
        (!supplier || r.supplier === supplier) &&
        (!category || r.category === category) &&
        (show === 'all' ||
          (show === 'out' && r.available <= 0) ||
          (show === 'up' && r.source === 'forecast' && trendOf(r) > 0.05) ||
          (show === 'picked' && use[r.product_id])),
    )
  }, [data, term, supplier, category, show, use])
  const allShown = rows.length > 0 && rows.every((r) => use[r.product_id])
  const someShown = rows.some((r) => use[r.product_id])
  const toggleShown = () => setUse((u) => ({ ...u, ...Object.fromEntries(rows.map((r) => [r.product_id, !allShown])) }))
  const filtered = term || supplier || category || show !== 'all'
  const clearFilters = () => {
    setTerm('')
    setSupplier('')
    setCategory('')
    setShow('all')
  }
  const value = picked.reduce((s, r) => s + r.purchase_cost * (qty[r.product_id] ?? 0), 0)

  const draft = async () => {
    const r = await post<Result>('/reorder/draft', { lines: Object.fromEntries(picked.map((p) => [p.product_id, qty[p.product_id]])) })
    ;(r.ok ? toast.success : toast.error)(r.message)
    reload()
    refresh()
  }
  const act = async (id: number, action: 'approve' | 'reject') => {
    const r = await post<Result>(`/po/${id}/${action}`)
    ;(r.ok ? toast.success : toast.error)(r.message)
    reload()
    refresh()
  }

  const draftOne = async (pid: number) => {
    const r = await post<Result>('/reorder/draft', { lines: { [pid]: qty[pid] } })
    ;(r.ok ? toast.success : toast.error)(r.message)
    reload()
    refresh()
  }

  if (!data) return <PageSkeleton />
  const f = focus ? data.rows.find((r) => r.sku === focus) : undefined
  return (
    <div>
      <PageHeader eyebrow="Feature 4" title="Reorder suggestions">
        Suggested quantity = expected sales until the next delivery (lead time + 1 week) + 25% safety stock − available
        stock − units already on order. Expected sales come from the AI forecast. The system only drafts purchase orders —
        the owner approves each one.
      </PageHeader>

      {focus && (
        <Card initial="hidden" animate="show" className="mb-6 border-indigo-200 p-5 shadow-[0_0_0_4px_rgb(238_242_255)]">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="red" dot>Low-stock alert</Badge>
            {f?.source === 'forecast' ? (
              <Badge tone="indigo"><BrainCircuit className="size-3" /> quantity calculated by the AI forecast</Badge>
            ) : f ? (
              <Badge>quantity from the 28-day average (no forecast for this item)</Badge>
            ) : null}
          </div>
          {f ? (
            <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <div className="text-base font-semibold">{f.name}</div>
                <div className="text-xs text-zinc-500">{f.sku} · {f.supplier} · {num(f.available)} available · {num(f.on_order)} on order</div>
                <div className="mt-3 rounded-xl bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-700 tabular-nums">
                  {num(f.per_day, 2)} units/day × {f.horizon} days × 1.25 safety − {num(f.available)} available − {num(f.on_order)} on order ={' '}
                  <b className="text-zinc-950">{num(f.suggest)} units</b>
                </div>
                <p className="mt-2 text-[11px] text-zinc-500">
                  {f.horizon} days = supplier lead time + 1 week until the next check.
                  {f.source === 'forecast' && ' Units per day come from the gradient boosting forecast for the next 4 weeks.'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  to={`/assistant?q=${encodeURIComponent(`Should I reorder ${f.name} (${f.sku}) now, and is ${num(f.suggest)} units right?`)}`}
                  className="flex h-10 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3.5 text-sm font-medium text-zinc-700 hover:text-zinc-950"
                >
                  <Sparkles className="size-4" /> Ask AI
                </Link>
                <Button variant="primary" shimmer onClick={() => draftOne(f.product_id)} disabled={!(qty[f.product_id] > 0)}>
                  <Truck className="size-4" /> Draft order for {num(qty[f.product_id] ?? f.suggest)} units
                </Button>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-600">
              {focus}: no new order needed — stock and open purchase orders already cover the expected sales, or a draft exists.
            </p>
          )}
        </Card>
      )}

      <AnimatePresence>
        {data.drafts.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mb-6">
            <h3 className="text-sm font-medium">
              Purchase orders waiting for the owner <span className="text-zinc-400">· {data.drafts.length}</span>
            </h3>
            <p className="mt-0.5 mb-3 text-xs text-zinc-500">
              One order per supplier. <b className="font-medium text-zinc-700">Approve</b> sends it to the supplier (it then shows as “on the way” on{' '}
              <Link to="/suppliers" className="underline underline-offset-2 hover:text-zinc-900">Suppliers</Link>, where the goods are received).{' '}
              <b className="font-medium text-zinc-700">Reject</b> cancels it and its products come back to the list below.
            </p>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              <AnimatePresence initial={false}>
                {data.drafts.map((d, i) => (
                  <motion.div
                    key={d.po_id}
                    layout
                    initial={{ opacity: 0, y: 10, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1, transition: { delay: i * 0.05 } }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="border-beam rounded-2xl border border-zinc-200 bg-white p-4"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="grid size-9 place-items-center rounded-xl bg-zinc-100">
                          <FileText className="size-4 text-zinc-600" />
                        </div>
                        <div>
                          <div className="text-sm font-medium">PO-{d.po_id} · {d.supplier}</div>
                          <div className="text-xs text-zinc-500">
                            {d.lines} lines · expected {d.expected_date}
                          </div>
                        </div>
                      </div>
                      <Badge tone="amber" dot>draft</Badge>
                    </div>
                    <DraftItems items={d.items} />
                    <div className="mt-4 flex items-center justify-between">
                      <span className="text-lg font-semibold tabular-nums">{money(d.value)}</span>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={() => act(d.po_id, 'reject')}>
                          <X className="size-3.5" /> Reject
                        </Button>
                        <Button size="sm" variant="primary" onClick={() => act(d.po_id, 'approve')}>
                          <Check className="size-3.5" /> Approve
                        </Button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Card initial="hidden" animate="show" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            Suggested lines <span className="text-zinc-400">· {filtered ? `${rows.length} of ${data.rows.length}` : data.rows.length}</span>
            {data.has_forecast && (
              <Link to="/forecast">
                <Badge tone="indigo">
                  <BrainCircuit className="size-3" /> from AI forecast
                </Badge>
              </Link>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 px-5 pt-3 pb-4">
          <label className="relative w-full sm:w-64">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
            <input
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="Search name, SKU, supplier"
              className="h-9 w-full rounded-xl border border-zinc-200 bg-white pr-3 pl-9 text-sm outline-none focus:border-zinc-400"
            />
          </label>
          <div className="max-w-full overflow-x-auto">
            <Segmented<Show>
              value={show}
              onChange={setShow}
              options={[
                { value: 'all', label: 'All' },
                { value: 'out', label: 'Out of stock' },
                { value: 'up', label: 'Demand growing' },
                { value: 'picked', label: `Selected${picked.length ? ` · ${picked.length}` : ''}` },
              ]}
            />
          </div>
          <Select value={supplier} onChange={setSupplier} all="All suppliers" options={suppliers} />
          <Select value={category} onChange={setCategory} all="All categories" options={categories} />
          {filtered && (
            <button onClick={clearFilters} className="flex h-9 items-center gap-1 rounded-xl px-2.5 text-xs font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900">
              <X className="size-3.5" /> Clear filters
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
        <div className="min-w-[1000px]">
        <div className="grid grid-cols-[32px_120px_1fr_110px_130px_80px_80px_70px_110px] gap-3 border-y border-zinc-100 px-5 py-2.5 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
          <button
            onClick={toggleShown}
            disabled={!rows.length}
            title={allShown ? 'Unselect the products shown' : 'Select the products shown'}
            className={cn('grid size-5 place-items-center rounded-md border transition-colors', someShown ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-300 bg-white')}
          >
            {allShown ? <Check className="size-3" strokeWidth={3} /> : someShown ? <Minus className="size-3" strokeWidth={3} /> : null}
          </button>
          <span>Supplier</span>
          <span>Product</span>
          <span className="text-right" title="Units a day the AI forecast expects">AI sales / day</span>
          <span title="Compared with the real sales of the last 4 weeks">vs last 4 weeks</span>
          <span className="text-right" title="On the shelf and not reserved by paid orders">In stock</span>
          <span className="text-right" title="Already ordered from the supplier, drafts included">On order</span>
          <span className="text-right" title="Supplier lead time + 1 week until the next check">Days to cover</span>
          <span className="text-right">Order qty</span>
        </div>
        <div className="max-h-[52vh] divide-y divide-zinc-100 overflow-y-auto">
          {rows.map((r, i) => {
            const on = use[r.product_id]
            const trend = trendOf(r)
            return (
              <motion.div
                key={r.product_id}
                initial={{ opacity: 0 }}
                animate={{ opacity: on ? 1 : 0.7 }}
                transition={{ delay: Math.min(i, 20) * 0.025 }}
                className={cn(
                  'grid grid-cols-[32px_120px_1fr_110px_130px_80px_80px_70px_110px] items-center gap-3 px-5 py-2.5 text-sm',
                  r.sku === focus && 'bg-indigo-50/70',
                )}
              >
                <button
                  onClick={() => setUse((u) => ({ ...u, [r.product_id]: !u[r.product_id] }))}
                  className={cn('grid size-5 place-items-center rounded-md border transition-colors', on ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-300 bg-white')}
                >
                  {on && <Check className="size-3" strokeWidth={3} />}
                </button>
                <span className="truncate text-xs text-zinc-500">{r.supplier}</span>
                <Link to={`/products/${r.sku}`} className="min-w-0 hover:underline">
                  <span className="block truncate font-medium">{r.name}</span>
                  <span className="font-mono text-[11px] text-zinc-400">{r.sku}</span>
                </Link>
                <span className="text-right tabular-nums">{num(r.per_day, 2)}</span>
                <span className="text-xs">
                  {r.source === 'forecast' ? (
                    <span className="block leading-tight">
                      <span className={cn('block font-medium tabular-nums', trend > 0.05 ? 'text-indigo-600' : trend < -0.05 ? 'text-amber-700' : 'text-zinc-600')}>
                        {Math.abs(trend) <= 0.05 ? '≈ same' : `${trend > 0 ? '▲' : '▼'} ${num(Math.abs(trend * 100), 0)}% ${trend > 0 ? 'more' : 'less'}`}
                      </span>
                      <span className="text-[11px] text-zinc-400 tabular-nums">was {num(r.avg28, 2)} / day</span>
                    </span>
                  ) : (
                    <span className="text-[11px] leading-tight text-zinc-400">no forecast, uses the last 4 weeks</span>
                  )}
                </span>
                <span className={cn('text-right tabular-nums', r.available <= 0 && 'font-medium text-rose-600')}>{num(r.available)}</span>
                <span className="text-right text-zinc-500 tabular-nums">{num(r.on_order)}</span>
                <span className="text-right text-zinc-500 tabular-nums">{r.horizon}</span>
                <span className="flex justify-end">
                  <input
                    type="number"
                    min={0}
                    value={qty[r.product_id] ?? 0}
                    onChange={(e) => setQty((q) => ({ ...q, [r.product_id]: Number(e.target.value) }))}
                    className="h-8 w-20 rounded-lg border border-zinc-200 px-2 text-right text-sm tabular-nums outline-none focus:border-zinc-400"
                  />
                </span>
              </motion.div>
            )
          })}
          {data.rows.length > 0 && rows.length === 0 && (
            <div className="px-5 py-10 text-center">
              <div className="text-sm font-medium text-zinc-900">No products match the filters</div>
              <button onClick={clearFilters} className="mt-2 text-xs font-medium text-zinc-700 underline underline-offset-2 hover:text-zinc-950">
                Clear filters
              </button>
            </div>
          )}
          {data.rows.length === 0 && (
            <div className="px-5 py-10 text-center">
              <div className="text-sm font-medium text-zinc-900">Nothing to order right now</div>
              <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-zinc-500">
                Stock plus what is already ordered covers the forecast for every product.
                {data.drafts.length > 0 && ' Products in the draft orders above count as ordered; reject a draft to put its products back here.'}
              </p>
              <Link to="/products?flag=reorder" className="mt-3 inline-block text-xs font-medium text-zinc-700 underline underline-offset-2 hover:text-zinc-950">
                See all products at their reorder point
              </Link>
            </div>
          )}
        </div>
        </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50/60 px-5 py-4">
          <span className="text-sm text-zinc-600">
            {picked.length === 0 ? 'Tick the products to order' : <>{picked.length} lines · </>}
            {picked.length > 0 && <span className="font-semibold text-zinc-900 tabular-nums">{money(value)}</span>}
            {picked.length > 0 && ' at purchase cost'}
          </span>
          <Button variant="primary" shimmer onClick={draft} disabled={!picked.length}>
            <Truck className="size-4" /> Create draft purchase orders
          </Button>
        </div>
      </Card>
    </div>
  )
}

/** The products inside a draft purchase order: the first 3, the rest behind a tap. */
function DraftItems({ items }: { items: DraftItem[] }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, 3)
  return (
    <div className="mt-3 rounded-xl bg-zinc-50 px-3 py-2">
      {shown.map((it) => (
        <div key={it.sku} className="flex items-center justify-between gap-3 py-0.5 text-xs">
          <Link to={`/products/${it.sku}`} className="min-w-0 truncate text-zinc-700 hover:underline">{it.name}</Link>
          <span className="shrink-0 text-zinc-500 tabular-nums">
            {num(it.qty)} × {money(it.unit_cost)}
          </span>
        </div>
      ))}
      {items.length > 3 && (
        <button onClick={() => setAll(!all)} className="mt-0.5 text-[11px] font-medium text-zinc-500 hover:text-zinc-900">
          {all ? 'Show less' : `+ ${items.length - 3} more products`}
        </button>
      )}
    </div>
  )
}

/** A small dropdown filter in the same style as the search field. */
function Select({ value, onChange, all, options }: { value: string; onChange: (v: string) => void; all: string; options: string[] }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        'h-9 max-w-[200px] rounded-xl border bg-white px-3 text-sm outline-none focus:border-zinc-400',
        value ? 'border-zinc-900 font-medium text-zinc-900' : 'border-zinc-200 text-zinc-600',
      )}
    >
      <option value="">{all}</option>
      {options.map((o) => (
        <option key={o} value={o}>{o}</option>
      ))}
    </select>
  )
}
