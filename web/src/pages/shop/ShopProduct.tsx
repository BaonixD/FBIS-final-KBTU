import { ArrowLeft, BrainCircuit, Minus, Plus, ShoppingBag, Truck } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { addToCart, Price, ProductCard, ProductTile } from '../../components/shop'
import { Badge, Button, Skeleton } from '../../components/ui'
import { useApi } from '../../lib/api'
import type { Promotion, Recommendation, ShopProduct } from '../../lib/shop'

type Detail = { product: ShopProduct; promotion: Promotion | null; recommendations: Recommendation[] }

export default function ShopProductPage() {
  const { sku } = useParams()
  const nav = useNavigate()
  const { data, error } = useApi<Detail>(`/shop/products/${sku}`)
  const [qty, setQty] = useState(1)

  if (error) return <p className="mt-10 text-center text-sm text-zinc-500">{error}</p>
  if (!data) return <Skeleton className="h-96" />
  const p = data.product
  const out = p.available === 0

  return (
    <div>
      <button onClick={() => nav(-1)} className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="size-3.5" /> Back
      </button>
      <div className="grid gap-5 sm:grid-cols-2">
        <ProductTile category={p.category} image={p.image} big className="aspect-[4/3] w-full rounded-2xl sm:aspect-square" />
        <div className="flex flex-col">
          <div className="text-xs text-zinc-500">{p.category} · {p.sku}</div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">{p.name}</h1>
          <Price p={p} className="mt-3 text-2xl" />
          {data.promotion && p.promo_price < p.price && (
            <div className="mt-1 text-xs text-rose-600">{data.promotion.name}: −{data.promotion.discount_pct}% for you</div>
          )}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {out ? <Badge tone="red" dot>Out of stock</Badge> : p.low ? <Badge tone="amber" dot>Only {p.available} left</Badge> : <Badge tone="green" dot>In stock · {p.available}</Badge>}
            {p.sold_90d > 0 && <Badge>{p.sold_90d} sold in 3 months</Badge>}
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-zinc-500">
            <Truck className="size-3.5" /> Free delivery by our courier, leaves within 24 h
          </div>

          <div className="mt-5 flex items-center gap-2 sm:mt-auto">
            <div className="flex h-11 items-center rounded-xl border border-zinc-200 bg-white">
              <button aria-label="Less" className="grid size-11 place-items-center text-zinc-600 disabled:opacity-30" disabled={qty <= 1} onClick={() => setQty(qty - 1)}>
                <Minus className="size-4" />
              </button>
              <span className="w-6 text-center text-sm font-medium tabular-nums">{qty}</span>
              <button aria-label="More" className="grid size-11 place-items-center text-zinc-600 disabled:opacity-30" disabled={qty >= p.available} onClick={() => setQty(qty + 1)}>
                <Plus className="size-4" />
              </button>
            </div>
            <Button variant="primary" className="h-11 flex-1" disabled={out} onClick={() => addToCart(p, qty)}>
              <ShoppingBag className="size-4" /> Add to cart
            </Button>
          </div>
        </div>
      </div>

      <Recommendations items={data.recommendations} />
      <Link to="/cart" className="mt-6 block text-center text-xs font-medium text-zinc-500 hover:text-zinc-900">Go to cart →</Link>
    </div>
  )
}

/** AI: "Bought together", from the orders of other customers (association rules in shop.py). */
export function Recommendations({ items, title = 'Often bought together' }: { items: Recommendation[]; title?: string }) {
  if (!items.length) return null
  return (
    <section className="mt-8">
      <div className="mb-3 flex items-center gap-2">
        <span className="grid size-6 place-items-center rounded-md bg-indigo-50 text-indigo-600">
          <BrainCircuit className="size-3.5" />
        </span>
        <h2 className="text-sm font-semibold">{title}</h2>
        <span className="text-[11px] text-zinc-400">from {'>'}4,000 past orders</span>
      </div>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] after:w-1 after:shrink-0 sm:mx-0 sm:grid sm:grid-cols-4 sm:px-0 sm:after:hidden">
        {items.map((r) => (
          <div key={r.sku} className="w-40 shrink-0 snap-start sm:w-auto">
            <ProductCard p={r} reason={r.reason} />
          </div>
        ))}
      </div>
    </section>
  )
}
