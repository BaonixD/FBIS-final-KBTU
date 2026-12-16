import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, BrainCircuit, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { post } from '../lib/api'
import { cn } from '../lib/cn'
import { Card } from './ui'

type Msg = { role: 'user' | 'assistant'; content: string }

const IDEAS = [
  'What should I reorder this week, and why?',
  'Which products may run out before the next delivery?',
  'How much can I trust the forecast?',
  'Which customer group should get the promotion?',
]

/** Manager's AI assistant: Gemini 2.5 Flash reads the forecast, stock and KPIs (ai_chat.py) and gives an opinion. */
export function AiChat() {
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) // returns a Promise in new Chrome: never return it
  }, [msgs, busy])

  const send = async (q: string, e?: FormEvent) => {
    e?.preventDefault()
    const question = q.trim()
    if (!question || busy) return
    const next: Msg[] = [...msgs, { role: 'user', content: question }]
    setMsgs(next)
    setText('')
    setBusy(true)
    try {
      const r = await post<{ reply: string }>('/ai/chat', { messages: next })
      setMsgs([...next, { role: 'assistant', content: r.reply }])
    } catch (err) {
      setMsgs([...next, { role: 'assistant', content: `⚠ ${err instanceof Error ? err.message : String(err)}` }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card initial="hidden" animate="show" className="mb-6 flex flex-col overflow-hidden">
      <div className="flex items-center gap-3 border-b border-zinc-100 px-5 py-4">
        <div className="grid size-9 place-items-center rounded-xl bg-zinc-900 text-white">
          <BrainCircuit className="size-4.5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">Ask the AI assistant</div>
          <div className="truncate text-xs text-zinc-500">
            Gemini 2.5 Flash reads the gradient boosting forecast, stock, alerts and KPIs, and gives its opinion. You decide.
          </div>
        </div>
        {msgs.length > 0 && (
          <button onClick={() => setMsgs([])} title="New conversation" className="grid size-8 place-items-center rounded-lg text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900">
            <RotateCcw className="size-3.5" />
          </button>
        )}
      </div>

      <div className="max-h-[420px] min-h-[140px] space-y-3 overflow-y-auto px-5 py-4">
        {msgs.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {IDEAS.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
              >
                {q}
              </button>
            ))}
          </div>
        )}
        <AnimatePresence initial={false}>
          {msgs.map((m, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}
            >
              <div
                className={cn(
                  'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
                  m.role === 'user' ? 'rounded-br-md bg-zinc-900 text-white' : 'rounded-bl-md bg-zinc-100 text-zinc-800',
                )}
              >
                {m.role === 'user' ? m.content : <Rich text={m.content} />}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {busy && (
          <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-zinc-100 px-3.5 py-3 w-fit">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="size-1.5 rounded-full bg-zinc-400"
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 1, repeat: Infinity, delay: i * 0.15 }}
              />
            ))}
          </div>
        )}
        <div ref={end} />
      </div>

      <form onSubmit={(e) => send(text, e)} className="flex items-center gap-2 border-t border-zinc-100 px-4 py-3">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask about stock, reorders, the forecast or customers…"
          className="h-10 min-w-0 flex-1 rounded-xl border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100"
        />
        <button
          disabled={busy || !text.trim()}
          aria-label="Send"
          className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-900 text-white transition active:scale-95 disabled:opacity-30"
        >
          <ArrowUp className="size-4" />
        </button>
      </form>
    </Card>
  )
}

/** Just enough markdown for the answers: paragraphs, "- " bullets and **bold**. */
function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  const flush = () => {
    if (list.length)
      blocks.push(
        <ul key={blocks.length} className="my-1 list-disc space-y-0.5 pl-4">
          {list.map((l, i) => (
            <li key={i}>{bold(l)}</li>
          ))}
        </ul>,
      )
    list = []
  }
  for (const line of text.split('\n')) {
    const t = line.trim()
    if (/^[-*•]\s+/.test(t)) list.push(t.replace(/^[-*•]\s+/, ''))
    else {
      flush()
      if (t) blocks.push(<p key={blocks.length} className="my-1">{bold(t)}</p>)
    }
  }
  flush()
  return <>{blocks}</>
}

function bold(s: string) {
  return s.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-zinc-950">{part}</strong> : part))
}
