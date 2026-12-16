import { motion } from 'motion/react'
import { CreditCard, Minus, Plus, ShoppingBag, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ProductTile } from '../../components/shop'
import { Button, Skeleton } from '../../components/ui'
import { money, post, useApi, type Result } from '../../lib/api'
import { cn } from '../../lib/cn'
import { cart, useCart, type Quote, type ShopMe } from '../../lib/shop'
import { Recommendations } from './ShopProduct'

export default function CartPage() {
  const lines = useCart()
  const nav = useNavigate()
  const { data: me } = useApi<ShopMe>('/shop/me')
  const [quote, setQuote] = useState<Quote | null>(null)
  const [city, setCity] = useState('')
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState<{ order_id: number; total: number } | null>(null)

  useEffect(() => {
    if (!lines.length) return
    let live = true
    post<Quote>('/shop/quote', { lines }).then((q) => live && setQuote(q)).catch((e) => toast.error(String(e.message ?? e)))
    return () => {
      live = false
    }
  }, [lines])

  const place = async () => {
    setBusy(true)
    try {
      const r = await post<Result & { order_id: number }>('/shop/orders', { lines, city: city || me?.customer.city })
      setPlaced({ order_id: r.order_id, total: quote?.total ?? 0 })
      cart.clear()
      toast.success(r.message)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const pay = async () => {
    if (!placed) return
    setBusy(true)
    const r = await post<Result>(`/shop/orders/${placed.order_id}/pay`).catch((e) => ({ ok: false, message: String(e.message ?? e) }))
    setBusy(false)
    if (r.ok) {
      toast.success(r.message)
      nav('/my-orders')
    } else toast.error(r.message)
  }

  if (placed)
    return (
      <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto max-w-sm pt-6 text-center">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-zinc-900 text-white">
          <CreditCard className="size-6" />
        </div>
        <h1 className="mt-4 text-lg font-semibold">Order {placed.order_id} is waiting for payment</h1>
        <p className="mt-1 text-sm text-zinc-500">
          Total <span className="font-semibold text-zinc-900 tabular-nums">{money(placed.total)}</span>. This is a test payment: no card is
          charged.
        </p>
        <Button variant="primary" shimmer className="mt-5 h-12 w-full" disabled={busy} onClick={pay}>
          Pay (test) {money(placed.total)}
        </Button>
        <Link to="/my-orders" className="mt-3 block text-xs font-medium text-zinc-500 hover:text-zinc-900">Pay later in My orders</Link>
      </motion.div>
    )

  if (!lines.length)
    return (
      <div className="pt-16 text-center">
        <ShoppingBag className="mx-auto size-10 text-zinc-300" strokeWidth={1.4} />
        <h1 className="mt-3 text-base font-semibold">Your cart is empty</h1>
        <Link to="/shop" className="mt-4 inline-block">
          <Button variant="primary">Go shopping</Button>
        </Link>
      </div>
    )

  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold tracking-tight">Cart</h1>
      {!quote ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-200/80 bg-white">
            {quote.lines.map((l) => (
              <div key={l.sku} className="flex gap-3 p-3">
                <Link to={`/shop/${l.sku}`}>
                  <ProductTile category={l.category ?? ''} image={l.image} className="size-16 shrink-0 [&_svg]:size-6" />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/shop/${l.sku}`} className="line-clamp-2 text-[13px] leading-tight font-medium hover:underline">{l.name ?? l.sku}</Link>
                  <div className="mt-0.5 text-[11px] text-zinc-500 tabular-nums">
                    {money(l.unit_price)} each
                    {l.unit_price != null && l.price != null && l.unit_price < l.price && <span className="ml-1 text-zinc-400 line-through">{money(l.price)}</span>}
                  </div>
                  {l.problem && <div className="mt-0.5 text-[11px] font-medium text-rose-600">{l.problem}</div>}
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex h-8 items-center rounded-lg border border-zinc-200">
                      <button aria-label="Less" className="grid size-8 place-items-center text-zinc-600" onClick={() => cart.set(l.sku, l.qty - 1)}>
                        {l.qty === 1 ? <Trash2 className="size-3.5" /> : <Minus className="size-3.5" />}
                      </button>
                      <span className="w-6 text-center text-xs font-medium tabular-nums">{l.qty}</span>
                      <button aria-label="More" className="grid size-8 place-items-center text-zinc-600 disabled:opacity-30" disabled={l.qty >= (l.available ?? 0)} onClick={() => cart.set(l.sku, l.qty + 1)}>
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{money(l.line_total)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-2xl border border-zinc-200/80 bg-white p-4 text-sm">
            <Row label="Goods" value={money(quote.list_total)} />
            {quote.promotion && quote.discount > 0 && (
              <Row
                label={
                  <span className="inline-flex items-center gap-1 text-rose-600">
                    <Sparkles className="size-3.5" /> {quote.promotion.name} −{quote.promotion.discount_pct}%
                  </span>
                }
                value={<span className="text-rose-600">−{money(quote.discount)}</span>}
              />
            )}
            <Row label="Delivery" value="Free" />
            <div className="mt-2 flex items-baseline justify-between border-t border-zinc-100 pt-3">
              <span className="font-medium">Total</span>
              <span className="text-xl font-semibold tabular-nums">{money(quote.total)}</span>
            </div>
            {quote.promotion && quote.discount > 0 && (
              <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-[11px] leading-relaxed text-rose-700">
                Applied automatically: a special offer for customers we have not seen for a while.
              </p>
            )}
            <label className="mt-4 block text-xs font-medium text-zinc-600">
              Deliver to
              <select
                value={city || me?.customer.city || ''}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400"
              >
                {(me?.cities ?? []).map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <Button variant="primary" className={cn('mt-4 h-12 w-full')} disabled={busy || !quote.ok} onClick={place}>
              Place order · {money(quote.total)}
            </Button>
            {!quote.ok && <p className="mt-2 text-center text-[11px] text-rose-600">Change the lines marked in red first.</p>}
          </div>

          <Recommendations items={quote.recommendations} title="Customers also added" />
        </>
      )}
    </div>
  )
}

function Row({ label, value }: { label: React.ReactNode; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between py-1 text-zinc-600">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  )
}
