import { useSyncExternalStore } from 'react'
import type { HistoryRow } from './api'

/* ---------- web shop and CRM types (shop.py, crm.py) ---------- */
export type Promotion = { promo_id: number; name: string; segment: Segment; discount_pct: number }
export type ShopProduct = {
  product_id: number
  sku: string
  name: string
  category: string
  price: number
  promo_price: number
  available: number
  low: boolean
  sold_90d: number
  image: string | null
}
export type Recommendation = ShopProduct & { reason: string; together: number; lift: number | null }
export type Catalog = { rows: ShopProduct[]; categories: { category: string; n: number }[]; promotion: Promotion | null }
export type QuoteLine = Partial<ShopProduct> & {
  sku: string
  qty: number
  unit_price?: number
  list_total?: number
  line_total?: number
  problem: string | null
}
export type Quote = {
  lines: QuoteLine[]
  list_total: number
  discount: number
  total: number
  delivery: number
  promotion: Promotion | null
  ok: boolean
  recommendations: Recommendation[]
}
export type MyOrder = {
  order_id: number
  channel: string
  ordered_at: string
  status: string
  total_amount: number
  discount_amount: number | null
  items: { sku: string; name: string; category: string; qty: number; unit_price: number }[]
  history: HistoryRow[]
}
export type ShopMe = {
  customer: { customer_id: number; name: string; city: string }
  segment: Segment
  segment_label: string
  promotion: Promotion | null
  cities: string[]
}

export type Segment = 'vip' | 'regular' | 'new' | 'sleeping'
export const SEGMENT_TONE: Record<Segment, 'dark' | 'green' | 'indigo' | 'amber'> = {
  vip: 'dark',
  regular: 'green',
  new: 'indigo',
  sleeping: 'amber',
}
export const SEGMENT_LABEL: Record<Segment, string> = { vip: 'VIP', regular: 'Regular', new: 'New', sleeping: 'Sleeping' }

export type CrmGroup = { segment: Segment; label: string; rule: string; customers: number; share: number; revenue: number; avg_orders: number }
export type CrmPromotion = Promotion & { active: boolean; rule: string; used: { orders: number; discount: number; revenue: number } }
export type CrmSummary = { customers: number; repeat_pct: number; groups: CrmGroup[]; promotion: CrmPromotion; web_orders: number }
export type CrmCustomer = {
  customer_id: number
  name: string
  city: string
  orders: number
  spent: number
  last_order: string
  days: number
  segment: Segment
}

/* ---------- cart: kept in localStorage, shared by every component that reads it ---------- */
export type CartLine = { sku: string; qty: number }
const KEY = 'hg-cart'
const listeners = new Set<() => void>()
let cache: CartLine[] = JSON.parse(localStorage.getItem(KEY) ?? '[]')

function save(lines: CartLine[]) {
  cache = lines.filter((l) => l.qty > 0)
  localStorage.setItem(KEY, JSON.stringify(cache))
  listeners.forEach((f) => f())
}

export const cart = {
  add: (sku: string, qty = 1) => {
    const has = cache.find((l) => l.sku === sku)
    save(has ? cache.map((l) => (l.sku === sku ? { ...l, qty: l.qty + qty } : l)) : [...cache, { sku, qty }])
  },
  set: (sku: string, qty: number) => save(cache.map((l) => (l.sku === sku ? { ...l, qty } : l))),
  clear: () => save([]),
}

export function useCart() {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    () => cache,
  )
}

export const CATEGORY_TILE: Record<string, string> = {
  Cookware: 'from-orange-50 to-zinc-50',
  Storage: 'from-sky-50 to-zinc-50',
  'Kitchen tools': 'from-emerald-50 to-zinc-50',
  Tableware: 'from-violet-50 to-zinc-50',
  Cleaning: 'from-cyan-50 to-zinc-50',
  Textiles: 'from-rose-50 to-zinc-50',
}
