import { Search, X } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { ProductCard } from '../../components/shop'
import { Skeleton } from '../../components/ui'
import { useApi } from '../../lib/api'
import { useUser } from '../../lib/auth'
import { cn } from '../../lib/cn'
import type { Catalog } from '../../lib/shop'

export default function CatalogPage() {
  const user = useUser()
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const query = useDeferredValue(q.trim())
  const { data } = useApi<Catalog>(`/shop/products?q=${encodeURIComponent(query)}&category=${encodeURIComponent(cat)}`)
  const [shown, setShown] = useState(24)

  return (
    <div>
      {data?.promotion && (
        // a plain coupon: the discount on the left stub, a short note on the right
        <div className="relative mb-4 flex overflow-hidden rounded-2xl border border-zinc-200 bg-white">
          <div className="grid w-24 shrink-0 place-items-center bg-rose-50 py-3 text-rose-600">
            <div className="text-center leading-none">
              <div className="text-2xl font-bold tracking-tight tabular-nums">−{data.promotion.discount_pct}%</div>
              <div className="mt-1 text-[10px] font-medium tracking-wide uppercase">off</div>
            </div>
          </div>
          <div className="relative border-l border-dashed border-zinc-300">
            <span className="absolute -top-2 -left-2 size-4 rounded-full border border-zinc-200 bg-zinc-50" />
            <span className="absolute -bottom-2 -left-2 size-4 rounded-full border border-zinc-200 bg-zinc-50" />
          </div>
          <div className="min-w-0 px-4 py-3">
            <div className="text-sm font-semibold text-zinc-950">Welcome back, {user.display_name}</div>
            <div className="mt-0.5 text-xs leading-relaxed text-zinc-500">
              Your discount is already in the prices below. No code needed.
            </div>
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-zinc-400" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setShown(24)
          }}
          placeholder="Search pans, jars, knives…"
          className="h-11 w-full rounded-xl border border-zinc-200 bg-white pr-9 pl-9 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100"
        />
        {q && (
          <button onClick={() => setQ('')} aria-label="Clear search" className="absolute top-1/2 right-2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-zinc-400 hover:bg-zinc-100">
            <X className="size-4" />
          </button>
        )}
      </div>

      <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {[{ category: '', n: 0 }, ...(data?.categories ?? [])].map((c) => (
          <button
            key={c.category || 'all'}
            onClick={() => {
              setCat(c.category)
              setShown(24)
            }}
            className={cn(
              'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition',
              cat === c.category ? 'border-zinc-900 bg-zinc-900 text-white' : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300',
            )}
          >
            {c.category || 'All'}
          </button>
        ))}
      </div>

      {!data ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-60" />
          ))}
        </div>
      ) : (
        <>
          <div className="mt-4 mb-2 text-xs text-zinc-500">
            {`${data.rows.length} ${data.rows.length === 1 ? 'product' : 'products'}${cat ? ` in ${cat}` : ''} · most popular first`}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {data.rows.slice(0, shown).map((p) => (
              <ProductCard key={p.sku} p={p} />
            ))}
          </div>
          {shown < data.rows.length && (
            <button onClick={() => setShown((s) => s + 24)} className="mt-4 h-10 w-full rounded-xl border border-zinc-200 bg-white text-sm font-medium text-zinc-700 hover:bg-zinc-50">
              Show more ({data.rows.length - shown})
            </button>
          )}
          {data.rows.length === 0 && <p className="mt-10 text-center text-sm text-zinc-500">Nothing found. Try another word.</p>}
        </>
      )}
    </div>
  )
}
