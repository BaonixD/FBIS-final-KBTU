import { motion } from 'motion/react'
import { ArrowLeft, CheckCircle2, PackagePlus, Phone, Truck, XCircle } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { useMeta } from '../components/Layout'
import { Badge, Button, Card, CardHeader, PageHeader, PageSkeleton, Stagger } from '../components/ui'
import { money, num, post, useApi, type PurchaseOrder, type Result, type Supplier } from '../lib/api'
import { cn } from '../lib/cn'

export default function SuppliersPage() {
  const { id } = useParams()
  return id ? <SupplierDetail id={Number(id)} /> : <SupplierList />
}

function SupplierList() {
  const { data } = useApi<Supplier[]>('/suppliers')
  if (!data) return <PageSkeleton />
  return (
    <div>
      <PageHeader eyebrow="Supply chain" title="Suppliers">
        Who delivers what and how fast. The agreed lead time feeds the reorder rule; the actual average and the on-time share
        come from received purchase orders.
      </PageHeader>
      <Stagger className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {data.map((s) => {
          const late = s.actual_lead_days != null && s.actual_lead_days > s.lead_time_days + 0.5
          return (
            <Card key={s.supplier_id} whileHover={{ y: -3 }} className="p-0">
              <Link to={`/suppliers/${s.supplier_id}`} className="flex h-full flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{s.name}</div>
                    <div className="text-xs text-zinc-500">{s.city}</div>
                  </div>
                  <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 text-zinc-600">
                    <Truck className="size-4" strokeWidth={1.8} />
                  </div>
                </div>
                <div className="mt-4 flex items-end gap-1">
                  <span className="text-[28px] leading-none font-semibold tracking-tight tabular-nums">{s.lead_time_days}</span>
                  <span className="pb-0.5 text-xs text-zinc-500">days agreed</span>
                </div>
                <div className={cn('mt-1 text-xs tabular-nums', late ? 'text-amber-700' : 'text-zinc-500')}>
                  actually {s.actual_lead_days != null ? num(s.actual_lead_days, 1) : '–'} days · {s.on_time_pct != null ? num(s.on_time_pct) : '–'}% on time
                </div>
                <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                  <Badge>{s.products} products</Badge>
                  {s.low_stock > 0 && <Badge tone="red" dot>{s.low_stock} low</Badge>}
                  {s.open_pos > 0 && <Badge tone="indigo">{s.open_pos} on the way</Badge>}
                  {s.drafts > 0 && <Badge tone="amber">{s.drafts} draft</Badge>}
                </div>
              </Link>
            </Card>
          )
        })}
      </Stagger>
    </div>
  )
}

type Prod = {
  product_id: number
  sku: string
  name: string
  category: string
  stock_qty: number
  reorder_point: number
  available: number
  purchase_cost: number
  low: boolean
}
type D = { supplier: Supplier; products: Prod[]; purchase_orders: PurchaseOrder[] }

const PO_TONE = { draft: 'amber', ordered: 'indigo', received: 'green', rejected: 'zinc' } as const

function SupplierDetail({ id }: { id: number }) {
  const { data, reload } = useApi<D>(`/suppliers/${id}`)
  const { refresh } = useMeta()
  if (!data) return <PageSkeleton />
  const s = data.supplier

  const act = async (po: number, action: 'approve' | 'reject' | 'receive') => {
    const r = await post<Result>(`/po/${po}/${action}`)
    ;(r.ok ? toast.success : toast.error)(r.message)
    reload()
    refresh()
  }

  return (
    <div>
      <Link to="/suppliers" className="mb-4 inline-flex items-center gap-1 text-xs font-medium text-zinc-500 hover:text-zinc-900">
        <ArrowLeft className="size-3.5" /> Suppliers
      </Link>
      <PageHeader
        eyebrow={`Supplier · ${s.city}`}
        title={s.name}
        right={
          <Badge tone="dark">
            {s.lead_time_days} days lead time
          </Badge>
        }
      >
        <span className="inline-flex items-center gap-1">
          <Phone className="size-3" /> {s.phone}
        </span>{' '}
        · actual average {s.actual_lead_days != null ? num(s.actual_lead_days, 1) : '–'} days ·{' '}
        {s.on_time_pct != null ? num(s.on_time_pct) : '–'}% of deliveries on time
      </PageHeader>

      <Stagger className="grid items-start gap-4 lg:grid-cols-[1fr_1.1fr]">
        <Card className="overflow-hidden">
          <CardHeader title="Purchase orders" hint="Approve a draft, then receive the delivery when it arrives: stock goes up and alerts close" />
          <div className="mt-3 divide-y divide-zinc-100 border-t border-zinc-100">
            {data.purchase_orders.map((po) => (
              <motion.div key={po.po_id} layout className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-3 text-sm">
                <span className="font-mono text-xs text-zinc-500">PO {po.po_id}</span>
                <Badge tone={PO_TONE[po.status]} dot>
                  {po.status}
                </Badge>
                <span className="ml-auto flex gap-1.5">
                  {po.status === 'draft' && (
                    <>
                      <Button size="sm" variant="primary" onClick={() => act(po.po_id, 'approve')}>
                        <CheckCircle2 className="size-3.5" /> Approve
                      </Button>
                      <Button size="sm" variant="ghost" aria-label="Reject" onClick={() => act(po.po_id, 'reject')}>
                        <XCircle className="size-3.5" />
                      </Button>
                    </>
                  )}
                  {po.status === 'ordered' && (
                    <Button size="sm" variant="success" onClick={() => act(po.po_id, 'receive')}>
                      <PackagePlus className="size-3.5" /> Receive
                    </Button>
                  )}
                </span>
                <div className="basis-full">
                  <span className="tabular-nums">
                    {po.units} units · {money(po.value)}
                  </span>
                  <span className="ml-2 text-xs text-zinc-500 tabular-nums">
                    {po.created_at.slice(0, 10)} → expected {po.expected_date}
                    {po.received_at && ` · arrived ${po.received_at.slice(0, 10)}`}
                  </span>
                </div>
              </motion.div>
            ))}
            {data.purchase_orders.length === 0 && <div className="px-5 py-8 text-center text-sm text-zinc-500">No purchase orders yet.</div>}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <CardHeader
            title="Products"
            hint="Lowest stock against the reorder point first"
            right={
              <Link to="/reorder" className="text-xs font-medium text-zinc-900 hover:underline">
                Reorder →
              </Link>
            }
          />
          <div className="mt-3 divide-y divide-zinc-100 border-t border-zinc-100">
            {data.products.map((p) => (
              <Link key={p.sku} to={`/products/${p.sku}`} className="flex items-center gap-3 px-5 py-2.5 text-sm hover:bg-zinc-50">
                <div className="min-w-0 flex-1">
                  <div className="truncate">{p.name}</div>
                  <div className="font-mono text-[11px] text-zinc-500">{p.sku}</div>
                </div>
                <div className="w-24 text-right text-xs tabular-nums">
                  <span className={p.low ? 'font-medium text-rose-600' : ''}>{p.stock_qty}</span>
                  <span className="text-zinc-400"> / ROP {p.reorder_point}</span>
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </Stagger>
    </div>
  )
}
