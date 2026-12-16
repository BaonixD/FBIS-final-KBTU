import { motion } from 'motion/react'
import { Archive, Check, Coffee, CookingPot, Package, Plus, Shirt, SprayCan, UtensilsCrossed } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { money, STEPS, statusLabel, type HistoryRow } from '../lib/api'
import { cn } from '../lib/cn'
import { cart, CATEGORY_TILE, type ShopProduct } from '../lib/shop'

const ICONS: Record<string, typeof Package> = {
  Cookware: CookingPot,
  Storage: Archive,
  'Kitchen tools': UtensilsCrossed,
  Tableware: Coffee,
  Cleaning: SprayCan,
  Textiles: Shirt,
}

/** No product photos in the dataset: a soft tile with the category icon stands in for one. */
export function ProductTile({ category, image, className, big }: { category: string; image?: string | null; className?: string; big?: boolean }) {
  const Icon = ICONS[category] ?? Package
  if (image)
    return (
      <div className={cn('overflow-hidden rounded-xl bg-zinc-100 ring-1 ring-zinc-200/70 ring-inset', className)}>
        <img src={image} alt="" loading="lazy" className="size-full object-cover" />
      </div>
    )
  return (
    <div className={cn('grid place-items-center rounded-xl bg-gradient-to-br ring-1 ring-zinc-200/70 ring-inset', CATEGORY_TILE[category] ?? 'from-zinc-50 to-white', className)}>
      <Icon className={cn('text-zinc-700', big ? 'size-16' : 'size-8')} strokeWidth={1.25} />
    </div>
  )
}

export function Price({ p, className }: { p: Pick<ShopProduct, 'price' | 'promo_price'>; className?: string }) {
  const promo = p.promo_price < p.price
  return (
    <div className={cn('flex flex-wrap items-baseline gap-x-1.5', className)}>
      <span className={cn('font-semibold tabular-nums', promo && 'text-rose-600')}>{money(p.promo_price)}</span>
      {promo && <span className="text-[11px] text-zinc-400 tabular-nums line-through">{money(p.price)}</span>}
    </div>
  )
}

export function addToCart(p: ShopProduct, qty = 1) {
  cart.add(p.sku, qty)
  toast.success(`${p.name} added to cart`)
}

export function ProductCard({ p, reason }: { p: ShopProduct; reason?: string }) {
  const out = p.available === 0
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="group flex flex-col rounded-2xl border border-zinc-200/80 bg-white p-2.5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]"
    >
      <Link to={`/shop/${p.sku}`} className="block">
        <div className="relative">
          <ProductTile category={p.category} image={p.image} className={cn('aspect-square w-full', out && 'opacity-50')} />
          {p.promo_price < p.price && (
            <span className="absolute top-2 left-2 rounded-full bg-rose-600 px-1.5 py-px text-[10px] font-semibold text-white">
              −{Math.round(100 - (100 * p.promo_price) / p.price)}%
            </span>
          )}
        </div>
        <div className="mt-2.5 line-clamp-2 min-h-[2.5em] text-[13px] leading-tight font-medium text-zinc-900 group-hover:underline">{p.name}</div>
      </Link>
      {reason && <div className="mt-1 truncate text-[10.5px] text-indigo-600">{reason}</div>}
      <div className="mt-auto flex items-end justify-between gap-1 pt-2">
        <div className="min-w-0">
          <Price p={p} className="text-sm" />
          <div className={cn('text-[10.5px]', out ? 'text-rose-600' : p.low ? 'text-amber-700' : 'text-zinc-400')}>
            {out ? 'Out of stock' : p.low ? `Only ${p.available} left` : 'In stock'}
          </div>
        </div>
        <button
          aria-label={`Add ${p.name} to cart`}
          disabled={out}
          onClick={() => addToCart(p)}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-zinc-900 text-white transition active:scale-90 disabled:bg-zinc-200"
        >
          <Plus className="size-4" />
        </button>
      </div>
    </motion.div>
  )
}

/** Order progress for the customer: the five steps of the process with the time of each. */
export function Timeline({ status, history }: { status: string; history: HistoryRow[] }) {
  const when: Record<string, string> = {}
  history.forEach((h) => (when[h.new_status] = h.changed_at))
  const off = !STEPS.includes(status as (typeof STEPS)[number])
  const label: Record<string, string> = {
    new: 'Order placed',
    paid: 'Paid',
    packing: 'Packing',
    shipped: 'On the way',
    delivered: 'Delivered',
  }
  return (
    <ol className="relative space-y-3 pl-6">
      <span className="absolute top-1.5 bottom-1.5 left-[7px] w-px bg-zinc-200" />
      {STEPS.map((s) => {
        const done = !!when[s]
        return (
          <li key={s} className="relative">
            <span className={cn('absolute top-0.5 -left-6 grid size-[15px] place-items-center rounded-full ring-4 ring-white', done ? 'bg-zinc-900 text-white' : 'border border-zinc-300 bg-white')}>
              {done && <Check className="size-2.5" strokeWidth={3} />}
            </span>
            <div className={cn('text-[13px] font-medium', done ? 'text-zinc-900' : 'text-zinc-400')}>{label[s]}</div>
            {done && <div className="text-[11px] text-zinc-500 tabular-nums">{when[s]}</div>}
          </li>
        )
      })}
      {off && (
        <li className="relative">
          <span className="absolute top-0.5 -left-6 size-[15px] rounded-full bg-rose-500 ring-4 ring-white" />
          <div className="text-[13px] font-medium text-rose-700 capitalize">{statusLabel(status)}</div>
          <div className="text-[11px] text-zinc-500 tabular-nums">{when[status]}</div>
        </li>
      )}
    </ol>
  )
}
