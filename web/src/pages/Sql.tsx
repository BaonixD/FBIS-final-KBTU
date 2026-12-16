import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Code2, Table2 } from 'lucide-react'
import { Fragment, useState } from 'react'
import { Card, PageHeader, PageSkeleton, Segmented, Stagger } from '../components/ui'
import { num, useApi } from '../lib/api'
import { cn } from '../lib/cn'

type S = { name: string; question: string; sql: string; columns: string[]; rows: (string | number | null)[][] }

const KW = /\b(SELECT|FROM|JOIN|LEFT|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT|WITH|AS|ON|USING|AND|OR|NOT|IN|IS|NULL|CASE|WHEN|THEN|ELSE|END|DESC|COUNT|SUM|AVG|MIN|MAX|ROUND|COALESCE|DISTINCT)\b/g

function highlight(sql: string) {
  return sql.split('\n').map((line, i) => {
    const parts = line.split(KW)
    return (
      <Fragment key={i}>
        {parts.map((p, j) =>
          j % 2 ? (
            <span key={j} className="text-indigo-300">{p}</span>
          ) : (
            <span key={j}>{p.split(/('[^']*')/g).map((s, k) => (k % 2 ? <span key={k} className="text-emerald-300">{s}</span> : s))}</span>
          ),
        )}
        {'\n'}
      </Fragment>
    )
  })
}

const fmt = (v: string | number | null) => (v == null ? '–' : typeof v === 'number' ? num(v, Number.isInteger(v) ? 0 : 2) : v)

export default function SqlPage() {
  const { data } = useApi<S[]>('/sql')
  const [open, setOpen] = useState<string | null>('Q1_channel_margin')
  const [view, setView] = useState<'result' | 'sql'>('result')
  if (!data) return <PageSkeleton />
  return (
    <div>
      <PageHeader eyebrow="Part 3" title="Business questions in SQL" right={<Segmented value={view} onChange={setView} options={[{ value: 'result', label: <span className="flex items-center gap-1.5"><Table2 className="size-3.5" />Result</span> }, { value: 'sql', label: <span className="flex items-center gap-1.5"><Code2 className="size-3.5" />SQL</span> }]} />}>
        Seven questions the owner asks, each answered by one query run live against the database right now.
      </PageHeader>
      <Stagger className="space-y-3">
        {data.map((q, i) => {
          const isOpen = open === q.name
          return (
            <Card key={q.name} className="overflow-hidden">
              <button onClick={() => setOpen(isOpen ? null : q.name)} className="flex w-full items-center gap-4 px-5 py-4 text-left">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-zinc-100 font-mono text-xs font-semibold">Q{i + 1}</span>
                <span className="flex-1 text-sm font-medium">{q.question}</span>
                <span className="text-xs text-zinc-400">{q.rows.length} rows</span>
                <ChevronDown className={cn('size-4 text-zinc-400 transition-transform', isOpen && 'rotate-180')} />
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}>
                    <div className="border-t border-zinc-100">
                      {view === 'sql' ? (
                        <pre className="max-h-96 overflow-auto bg-zinc-950 p-5 font-mono text-xs leading-relaxed text-zinc-300">{highlight(q.sql)}</pre>
                      ) : (
                        <div className="max-h-96 overflow-auto">
                          <table className="w-full text-sm">
                            <thead className="sticky top-0 bg-white">
                              <tr className="border-b border-zinc-100 text-left text-[11px] tracking-wide text-zinc-500 uppercase">
                                {q.columns.map((c) => (
                                  <th key={c} className="px-5 py-2.5 font-medium">{c.replace(/_/g, ' ')}</th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-50">
                              {q.rows.map((r, j) => (
                                <motion.tr key={j} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: Math.min(j, 15) * 0.02 }} className="hover:bg-zinc-50">
                                  {r.map((v, k) => (
                                    <td key={k} className={cn('px-5 py-2', typeof v === 'number' ? 'text-right tabular-nums' : '')}>{fmt(v)}</td>
                                  ))}
                                </motion.tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          )
        })}
      </Stagger>
    </div>
  )
}
