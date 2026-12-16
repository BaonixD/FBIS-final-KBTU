import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { AlertTriangle, Check, CheckCircle2, Circle, Clock, PackageCheck, PackageOpen, RefreshCw, ScanBarcode, Trash2, Zap } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useMeta } from '../components/Layout'
import { Badge, Button, Card, PageHeader, PageSkeleton, Stagger } from '../components/ui'
import { money, num, post, useApi, type QueueOrder, type Result } from '../lib/api'
import { cn } from '../lib/cn'

type Q = { paid: QueueOrder[]; packing: QueueOrder[]; attention: QueueOrder[]; late_after: number }

export default function QueuePage() {
  const { data, reload } = useApi<Q>('/queue')
  const { refresh } = useMeta()
  const [sel, setSel] = useState<number | null>(null)

  // orders being packed first, then paid orders waiting, oldest first
  const pack = [...(data?.packing ?? []), ...(data?.paid ?? [])]
  const selected = pack.find((o) => o.order_id === sel) ?? null
  useEffect(() => {
    if (data && !selected && pack.length) setSel(pack[0].order_id)
  }, [data, selected, pack])

  const after = () => {
    reload()
    refresh()
  }

  const resolve = async (o: QueueOrder, action: 'retry' | 'cancel') => {
    const r = await post<Result>(`/resolve/${o.order_id}`, { action })
    ;(r.ok ? toast.success : toast.error)(r.message)
    after()
  }

  if (!data) return <PageSkeleton />
  return (
    <div>
      <PageHeader eyebrow="Feature 2" title="Pack queue">
        Paid orders, oldest first. The packer starts packing, scans every unit, and the order is confirmed only if the scan
        matches. Then stock goes down by a logged movement, the status becomes shipped and goes back to Kaspi. Orders older
        than {data.late_after} h are marked late.
      </PageHeader>

      <AnimatePresence>
        {data.attention.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mb-6">
            <Card initial="hidden" animate="show" className="overflow-hidden border-amber-200">
              <div className="flex items-center gap-2 bg-amber-50/70 px-5 py-3 text-sm font-medium text-amber-900">
                <AlertTriangle className="size-4" /> Needs the manager · {data.attention.length}
                <span className="font-normal text-amber-700">— not enough stock to reserve</span>
              </div>
              <div className="divide-y divide-zinc-100">
                <AnimatePresence initial={false}>
                  {data.attention.map((o) => (
                    <motion.div
                      key={o.order_id}
                      layout
                      exit={{ opacity: 0, x: 40 }}
                      className="flex flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3 text-sm"
                    >
                      <Link to={`/orders/${o.order_id}`} className="w-28 font-mono text-xs text-zinc-500 hover:text-zinc-900">
                        {o.kaspi_order_no ?? o.order_id}
                      </Link>
                      <span className="w-44 truncate">
                        {o.customer} <span className="text-zinc-400">· {o.city}</span>
                      </span>
                      <span className="flex flex-1 flex-wrap gap-2">
                        {o.items.map((it) => (
                          <span key={it.sku} className="font-mono text-xs">
                            {it.sku} ×{it.qty} <span className={it.stock_qty < it.qty ? 'text-rose-600' : 'text-zinc-400'}>(on hand {it.stock_qty})</span>
                          </span>
                        ))}
                      </span>
                      <span className="flex gap-2">
                        <Button size="sm" onClick={() => resolve(o, 'retry')}>
                          <RefreshCw className="size-3.5" /> Check again
                        </Button>
                        <Button size="sm" variant="danger" onClick={() => resolve(o, 'cancel')}>
                          <Trash2 className="size-3.5" /> Cancel: no stock
                        </Button>
                      </span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-medium">
              To pack <span className="text-zinc-400">· {data.packing.length} packing · {data.paid.length} paid</span>
            </h3>
            <span className="text-xs text-zinc-500">{pack.filter((o) => o.late).length} late</span>
          </div>
          <Stagger className="space-y-2">
            <AnimatePresence initial={false}>
              {pack.map((o) => (
                <motion.button
                  key={o.order_id}
                  layout
                  variants={{ hidden: { opacity: 0, y: 8 }, show: { opacity: 1, y: 0 } }}
                  exit={{ opacity: 0, scale: 0.96, x: 60, transition: { duration: 0.35 } }}
                  onClick={() => setSel(o.order_id)}
                  className={cn(
                    'relative flex w-full items-center gap-4 rounded-2xl border bg-white px-4 py-3 text-left transition-colors',
                    sel === o.order_id ? 'border-zinc-900 shadow-[0_0_0_3px_rgb(24_24_27/0.06)]' : 'border-zinc-200/80 hover:border-zinc-300',
                  )}
                >
                  <div className={cn('grid size-9 shrink-0 place-items-center rounded-xl', o.late ? 'bg-rose-50 text-rose-600' : 'bg-zinc-100 text-zinc-600')}>
                    {o.late ? <Clock className="size-4" /> : <PackageCheck className="size-4" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium">
                      <span className="font-mono">{o.kaspi_order_no ?? `#${o.order_id}`}</span>
                      <Badge tone={o.channel === 'kaspi' ? 'zinc' : 'indigo'}>{o.channel}</Badge>
                      <Badge tone={o.status === 'packing' ? 'amber' : 'indigo'} dot>{o.status}</Badge>
                      {o.late && <Badge tone="red" dot>late</Badge>}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-zinc-500">
                      {o.customer}, {o.city} · {o.items.map((i) => `${i.name} ×${i.qty}`).join(', ')}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm tabular-nums">{money(o.total_amount)}</div>
                    <div className={cn('text-xs tabular-nums', o.late ? 'text-rose-600' : 'text-zinc-400')}>{num(o.age, 1)} h waiting</div>
                  </div>
                </motion.button>
              ))}
            </AnimatePresence>
            {pack.length === 0 && (
              <div className="rounded-2xl border border-dashed border-zinc-200 p-10 text-center text-sm text-zinc-500">
                Nothing to pack. <Link to="/import" className="font-medium text-zinc-900 underline">Import new orders</Link>
              </div>
            )}
          </Stagger>
        </div>

        <div className="lg:sticky lg:top-8">
          <AnimatePresence mode="wait">
            {selected && <Scanner key={selected.order_id} order={selected} onDone={after} onStarted={after} />}
          </AnimatePresence>
        </div>
      </div>
    </div>
  )
}

function Scanner({ order, onDone, onStarted }: { order: QueueOrder; onDone: () => void; onStarted: () => void }) {
  const waiting = order.status === 'paid'    // packing has not started yet
  const need = useMemo(() => {
    const m: Record<string, number> = {}
    order.items.forEach((i) => (m[i.sku] = (m[i.sku] ?? 0) + i.qty))
    return m
  }, [order])
  const [scans, setScans] = useState<string[]>([])
  const [typed, setTyped] = useState('')
  const [scanning, setScanning] = useState(false)
  const [done, setDone] = useState(false)
  const [lastBad, setLastBad] = useState<string | null>(null)
  const shake = useAnimationControls()

  const got: Record<string, number> = {}
  scans.forEach((s) => (got[s] = (got[s] ?? 0) + 1))
  const totalNeed = Object.values(need).reduce((a, b) => a + b, 0)
  const matches = Object.keys(need).every((k) => got[k] === need[k]) && Object.keys(got).every((k) => need[k])

  const addScan = (sku: string) => {
    const s = sku.trim().toUpperCase()
    if (!s) return
    setScans((x) => [...x, s])
    if (!need[s]) {
      setLastBad(s)
      shake.start({ x: [0, -8, 8, -6, 6, 0], transition: { duration: 0.4 } })
    } else setLastBad(null)
  }

  const simulate = async () => {
    setScans([])
    setLastBad(null)
    setScanning(true)
    for (const [sku, q] of Object.entries(need)) {
      for (let i = 0; i < q; i++) {
        await new Promise((r) => setTimeout(r, 550))
        setScans((x) => [...x, sku])
      }
    }
    setScanning(false)
  }

  const start = async () => {
    const r = await post<Result>(`/orders/${order.order_id}/start-packing`)
    ;(r.ok ? toast.success : toast.error)(r.message)
    onStarted()
  }

  const confirm = async () => {
    const r = await post<Result>(`/pack/${order.order_id}`, { scanned: scans.join(' ') })
    if (!r.ok) {
      toast.error(r.message)
      shake.start({ x: [0, -8, 8, -6, 6, 0], transition: { duration: 0.4 } })
      return
    }
    setDone(true)
    toast.success(r.message)
    setTimeout(onDone, 1100)
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
    >
      <motion.div animate={shake} className="border-beam overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl shadow-zinc-900/[0.04]">
        <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
          <div>
            <div className="text-xs text-zinc-500">Packing order</div>
            <div className="font-mono text-sm font-semibold">{order.kaspi_order_no ?? `#${order.order_id}`}</div>
          </div>
          <Link to={`/orders/${order.order_id}`} className="text-xs font-medium text-zinc-500 hover:text-zinc-900">
            Margin →
          </Link>
        </div>

        {/* scanner viewport */}
        <div className="relative mx-5 mt-5 h-28 overflow-hidden rounded-xl bg-zinc-950">
          <div className="absolute inset-0 opacity-30 [background-image:repeating-linear-gradient(90deg,#fff_0_2px,transparent_2px_5px,#fff_5px_6px,transparent_6px_10px)] [mask-image:linear-gradient(to_bottom,transparent,black_30%,black_70%,transparent)]" />
          {scanning && <div className="laser absolute inset-x-4 h-0.5 rounded-full bg-rose-500 shadow-[0_0_14px_3px_rgb(244_63_94/0.7)]" />}
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between px-4 py-2 font-mono text-[11px] text-zinc-400">
            <span className="flex items-center gap-1.5">
              <ScanBarcode className="size-3.5" /> {scanning ? 'scanning…' : 'ready'}
            </span>
            <span className="tabular-nums">
              {scans.length}/{totalNeed} units
            </span>
          </div>
          <AnimatePresence>
            {waiting && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 grid place-items-center bg-zinc-950/70 backdrop-blur-[2px]">
                <Button variant="secondary" onClick={start}>
                  <PackageOpen className="size-4" /> Start packing
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence>
            {done && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 grid place-items-center bg-emerald-600">
                <motion.div initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}>
                  <CheckCircle2 className="size-12 text-white" strokeWidth={1.6} />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="space-y-2 px-5 pt-5">
          {order.items.map((it) => {
            const ok = (got[it.sku] ?? 0) >= it.qty
            return (
              <div key={it.sku} className={cn('flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors', ok ? 'border-emerald-200 bg-emerald-50/50' : 'border-zinc-200')}>
                <AnimatePresence mode="wait">
                  {ok ? (
                    <motion.span key="ok" initial={{ scale: 0 }} animate={{ scale: 1 }} className="grid size-5 place-items-center rounded-full bg-emerald-500 text-white">
                      <Check className="size-3" strokeWidth={3} />
                    </motion.span>
                  ) : (
                    <motion.span key="no">
                      <Circle className="size-5 text-zinc-300" />
                    </motion.span>
                  )}
                </AnimatePresence>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{it.name}</div>
                  <div className="font-mono text-[11px] text-zinc-500">{it.sku}</div>
                </div>
                <div className="text-sm tabular-nums">
                  <span className={ok ? 'text-emerald-700' : ''}>{Math.min(got[it.sku] ?? 0, 99)}</span>
                  <span className="text-zinc-400">/{it.qty}</span>
                </div>
              </div>
            )
          })}
          <AnimatePresence>
            {lastBad && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700">
                <span className="font-mono">{lastBad}</span> is not in this order — wrong item picked.
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <form
          className="flex gap-2 px-5 pt-4"
          onSubmit={(e) => {
            e.preventDefault()
            addScan(typed)
            setTyped('')
          }}
        >
          <input
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Scan or type a SKU, press Enter"
            disabled={waiting}
            className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-zinc-50 px-3 font-mono text-sm outline-none placeholder:font-sans placeholder:text-zinc-400 focus:border-zinc-400 focus:bg-white"
          />
          <Button type="button" variant="ghost" onClick={() => (setScans([]), setLastBad(null))} disabled={!scans.length}>
            Clear
          </Button>
        </form>

        <div className="grid grid-cols-2 gap-2 p-5">
          <Button onClick={simulate} disabled={waiting || scanning || done}>
            <Zap className="size-4" /> Simulate scanner
          </Button>
          <Button variant={matches ? 'success' : 'primary'} shimmer={matches} onClick={confirm} disabled={waiting || !scans.length || scanning || done}>
            <PackageCheck className="size-4" /> Confirm packed
          </Button>
        </div>
      </motion.div>
    </motion.div>
  )
}
