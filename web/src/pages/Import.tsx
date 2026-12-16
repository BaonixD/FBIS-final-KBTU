import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowRight, CheckCircle2, FileSpreadsheet, Loader2, SkipForward, UploadCloud, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { useMeta } from '../components/Layout'
import { Badge, Button, Card, NumberTicker, PageHeader } from '../components/ui'
import { money } from '../lib/api'
import { cn } from '../lib/cn'

type Row = { no: string; order_id?: number; status: string; customer: string; city: string; total: number; items: string; note: string }

export default function ImportPage() {
  const [file, setFile] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rows, setRows] = useState<Row[] | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const { refresh } = useMeta()

  const run = async () => {
    setBusy(true)
    setRows(null)
    const fd = new FormData()
    if (file) fd.append('file', file)
    try {
      const [res] = await Promise.all([
        fetch('/api/import', { method: 'POST', body: fd }).then((r) => r.json()),
        new Promise((r) => setTimeout(r, 900)), // let the progress animation play
      ])
      setRows(res.results)
      const n = res.results.filter((r: Row) => r.status === 'paid').length
      const a = res.results.filter((r: Row) => r.status === 'needs_attention').length
      toast.success(`${res.results.length} orders read: ${n} reserved, ${a} sent to the manager`)
      refresh()
    } catch (e) {
      toast.error(String(e))
    } finally {
      setBusy(false)
    }
  }

  const count = (s: string) => rows?.filter((r) => r.status === s).length ?? 0

  return (
    <div>
      <PageHeader eyebrow="Feature 1" title="Import Kaspi orders">
        New orders come from the Kaspi export. Each line is checked against available stock: if everything is there,
        the stock is reserved at once; if not, the order goes to the manager instead of being forgotten.
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Card initial="hidden" animate="show" className="p-2">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDrag(true)
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDrag(false)
              if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0])
            }}
            onClick={() => input.current?.click()}
            className={cn(
              'relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed px-6 py-12 text-center transition-colors',
              drag ? 'border-indigo-400 bg-indigo-50/60' : 'border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50/60',
            )}
          >
            <input ref={input} type="file" accept=".csv" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <motion.div animate={{ y: drag ? -6 : 0 }} className="grid size-14 place-items-center rounded-2xl border border-zinc-200 bg-white shadow-sm">
              <UploadCloud className="size-6 text-zinc-700" strokeWidth={1.6} />
            </motion.div>
            <div className="mt-4 text-sm font-medium">Drop a Kaspi order export here</div>
            <div className="mt-1 text-xs text-zinc-500">CSV · or leave empty to use today's sample export (14 orders)</div>
            <AnimatePresence>
              {file && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs"
                  onClick={(e) => e.stopPropagation()}
                >
                  <FileSpreadsheet className="size-3.5 text-emerald-600" /> {file.name}
                  <button onClick={() => setFile(null)} className="text-zinc-400 hover:text-zinc-900">
                    <X className="size-3.5" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            {busy && (
              <motion.div className="absolute inset-x-0 bottom-0 h-0.5 bg-zinc-900" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} style={{ originX: 0 }} transition={{ duration: 0.9 }} />
            )}
          </div>
          <div className="flex items-center justify-between px-3 pt-3 pb-1">
            <span className="text-xs text-zinc-500">In production this runs every 5 minutes through the Kaspi interface.</span>
            <Button variant="primary" shimmer onClick={run} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Download />}
              {busy ? 'Importing…' : file ? 'Import file' : 'Import sample export'}
            </Button>
          </div>
        </Card>

        <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
          {[
            { label: 'Paid, stock reserved', s: 'paid', icon: CheckCircle2, cls: 'text-emerald-600' },
            { label: 'Sent to the manager', s: 'needs_attention', icon: AlertTriangle, cls: 'text-amber-600' },
            { label: 'Already imported', s: 'skipped', icon: SkipForward, cls: 'text-zinc-400' },
          ].map((x) => (
            <Card key={x.s} initial="hidden" animate="show" className="flex items-center gap-4 p-4">
              <x.icon className={cn('size-5', x.cls)} strokeWidth={1.8} />
              <div>
                <div className="text-2xl font-semibold tracking-tight">{rows ? <NumberTicker key={rows.length + x.s} value={count(x.s)} /> : '–'}</div>
                <div className="text-xs text-zinc-500">{x.label}</div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {rows && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-6">
            <Card initial="hidden" animate="show" className="overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4">
                <h3 className="text-sm font-medium">Import result</h3>
                <Link to="/queue" className="inline-flex items-center gap-1 text-xs font-medium hover:underline">
                  Go to pack queue <ArrowRight className="size-3.5" />
                </Link>
              </div>
              <div className="divide-y divide-zinc-100 border-t border-zinc-100">
                {rows.map((r, i) => (
                  <motion.div
                    key={r.no}
                    initial={{ opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: i * 0.07, type: 'spring', stiffness: 300, damping: 28 }}
                    className="grid grid-cols-[110px_1fr_auto] items-center gap-4 px-5 py-3 text-sm md:grid-cols-[110px_180px_1fr_110px_auto]"
                  >
                    <span className="font-mono text-xs text-zinc-500">{r.no}</span>
                    <span className="hidden truncate md:block">
                      {r.customer} <span className="text-zinc-400">· {r.city}</span>
                    </span>
                    <span className="truncate font-mono text-xs">{r.items || '—'}</span>
                    <span className="hidden text-right tabular-nums md:block">{r.total ? money(r.total) : ''}</span>
                    <span className="flex justify-end">
                      {r.status === 'paid' && <Badge tone="green" dot>paid · stock reserved</Badge>}
                      {r.status === 'needs_attention' && (
                        <Badge tone="amber" dot className="max-w-56 truncate" >
                          {r.note}
                        </Badge>
                      )}
                      {r.status === 'skipped' && <Badge>already imported</Badge>}
                    </span>
                  </motion.div>
                ))}
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Download() {
  return <UploadCloud className="size-4" />
}
