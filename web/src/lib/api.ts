import { useCallback, useEffect, useState } from 'react'

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init)
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('auth-expired'))
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail ?? `${res.status} ${res.statusText}`)
  }
  return res.json()
}

export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, {
    method: 'POST',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

export type Result = { ok: boolean; message: string }

/** Fetch on mount and whenever `path` changes; `reload` refetches without clearing data. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!path) return
    let live = true
    api<T>(path)
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(String(e.message ?? e)))
    return () => {
      live = false
    }
  }, [path, tick])
  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, error, reload }
}

/* ---------- formatting ---------- */
const nf = (d = 0) => new Intl.NumberFormat('en-US', { maximumFractionDigits: d, minimumFractionDigits: d })

export const num = (v: number | null | undefined, d = 0) => (v == null ? '–' : nf(d).format(v))
export const money = (v: number | null | undefined) => (v == null ? '–' : `${nf(0).format(v)} ₸`)
export const compact = (v: number) =>
  Math.abs(v) >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${Math.round(v / 1e3)}k` : Math.abs(v) >= 1e3 ? `${+(v / 1e3).toFixed(1)}k` : `${Math.round(v)}`
export const pct = (v: number | null | undefined, d = 1) => (v == null ? '–' : `${nf(d).format(v)}%`)

/* ---------- shared types ---------- */
export type Meta = { clock: string; to_pack: number; attention: number; alerts: number; low_stock: number; drafts: number }

export type Weekly = {
  week: string
  orders: number
  revenue: number
  stockout_pct: number
  proc_hours: number
  margin_pct: number | null
}

export type Dashboard = {
  days: string
  start: string
  end: string
  kpi: {
    orders: number
    proc_hours: number
    stockout_pct: number
    revenue: number
    margin_pct: number
    repeat_pct: number
    low_stock: number
  }
  weekly: Weekly[]
  channels: { channel: string; revenue: number; orders: number; margin_pct: number }[]
  stockout: { month: string; pct: number; lost: number }[]
  weekday: { day: string; hours: number }[]
  top: { sku: string; name: string; units: number; revenue: number; margin: number }[]
  low_margin: number
  today: { date: string; orders: number; shipped: number; revenue: number; to_pack: number; alerts: number }
}

export type QueueItem = { order_id: number; sku: string; name: string; qty: number; stock_qty: number }
export type QueueOrder = {
  order_id: number
  kaspi_order_no: string | null
  channel: string
  ordered_at: string
  status: string
  total_amount: number
  customer: string
  city: string
  age: number
  late: boolean
  items: QueueItem[]
}

export type Product = {
  product_id: number
  sku: string
  name: string
  category: string
  purchase_cost: number
  sale_price: number
  commission_pct: number
  stock_qty: number
  reorder_point: number
  unit_margin: number
  unit_margin_pct: number
  reserved: number
  sold_3m: number
  low: boolean
}

/* ---------- order process ---------- */
export const STATUS_TONE: Record<string, 'green' | 'amber' | 'red' | 'zinc' | 'indigo' | 'dark'> = {
  new: 'zinc',
  paid: 'indigo',
  packing: 'amber',
  shipped: 'dark',
  delivered: 'green',
  needs_attention: 'amber',
  returned: 'zinc',
  cancelled_no_stock: 'red',
  cancelled_by_customer: 'zinc',
}
export const STEPS = ['new', 'paid', 'packing', 'shipped', 'delivered'] as const
export const statusLabel = (s: string) => s.replace(/_/g, ' ')

export type HistoryRow = { old_status: string | null; new_status: string; changed_at: string; changed_by: string }

export type OrderRow = {
  order_id: number
  kaspi_order_no: string | null
  channel: string
  ordered_at: string
  shipped_at: string | null
  delivered_at: string | null
  status: string
  total_amount: number
  customer: string
  city: string
  lines: number
}

/* ---------- supply chain ---------- */
export type Alert = {
  alert_id: number
  created_at: string
  status: 'open' | 'seen'
  stock_at_alert: number
  reorder_point: number
  product_id: number
  sku: string
  name: string
  stock_qty: number
  supplier_id: number
  supplier: string
  lead_time_days: number
}

export type Supplier = {
  supplier_id: number
  name: string
  phone: string
  city: string
  lead_time_days: number
  products: number
  low_stock: number
  open_pos: number
  drafts: number
  actual_lead_days: number | null
  on_time_pct: number | null
}

export type PurchaseOrder = {
  po_id: number
  created_at: string
  expected_date: string
  received_at: string | null
  status: 'draft' | 'ordered' | 'received' | 'rejected'
  lines: number
  units: number
  value: number
}
