import { Search, Sparkles, X } from 'lucide-react'
import { useDeferredValue, useState } from 'react'
import { ProductCard } from '../../components/shop'
import { Skeleton } from '../../components/ui'
import { useApi } from '../../lib/api'
import { cn } from '../../lib/cn'
import type { Catalog } from '../../lib/shop'

export default function CatalogPage() {
  const [q, setQ] = useState('')
  const [cat, setCat] = useState('')
  const query = useDeferredValue(q.trim())
  const { data } = useApi<Catalog>(`/shop/products?q=${encodeURIComponent(query)}&category=${encodeURIComponent(cat)}`)
  const [shown, setShown] = useState(24)

  return (
    <div>
      {data?.promotion && (
        <div className="mb-4 flex items-center gap-3 rounded-2xl bg-zinc-900 px-4 py-3 text-white">
          <Sparkles className="size-5 shrink-0 text-amber-300" />
          <div className="min-w-0 text-sm">
            <div className="font-semibold">{data.promotion.name}: −{data.promotion.discount_pct}% for you</div>
            <div className="text-xs text-zinc-300">Applied to every product automatically, no code needed.</div>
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
            {data.rows.length} product{data.rows.length === 1 ? '' : 's'}{cat && ` in ${cat}`} · most popular first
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
