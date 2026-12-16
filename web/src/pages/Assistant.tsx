import { AnimatePresence, motion } from 'motion/react'
import { AlertTriangle, ArrowUp, Check, Copy, PackageSearch, RotateCcw, ShieldQuestion, Sparkles, TrendingUp, UsersRound } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ask, clearChat, retry, Rich, useChat, type Msg } from '../components/AiChat'

const IDEAS = [
  { icon: PackageSearch, title: 'Reorder', q: 'What should I reorder this week, and why?' },
  { icon: AlertTriangle, title: 'Stock risk', q: 'Which products may run out before the next delivery?' },
  { icon: ShieldQuestion, title: 'Forecast', q: 'How much can I trust the forecast?' },
  { icon: UsersRound, title: 'Customers', q: 'Which customer group should get the promotion?' },
]
const SEES = ['Gradient boosting forecast', 'Reorder list', 'Low-stock alerts', 'Dashboard KPIs', 'Customer groups']

/** Manager's AI assistant, a full chat page. The model and its data are in ai_chat.py. */
export default function AssistantPage() {
  const { msgs, busy } = useChat()
  const [text, setText] = useState('')
  const box = useRef<HTMLTextAreaElement>(null)
  const [params, setParams] = useSearchParams()

  // other pages link here with ?q=… : ask it straight away
  const q = params.get('q')
  useEffect(() => {
    if (!q) return
    ask(q)
    setParams({}, { replace: true })
  }, [q, setParams])

  // keep the newest message in view (scrollTo returns a Promise in new Chrome: never return it)
  useEffect(() => {
    if (msgs.length) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' })
  }, [msgs.length, busy])

  // the box grows with the text, up to about 6 lines
  useEffect(() => {
    const el = box.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`
  }, [text])

  const send = (value = text) => {
    if (!value.trim() || busy) return
    ask(value)
    setText('')
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      send()
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-140px)] max-w-3xl flex-col sm:min-h-[calc(100dvh-160px)] lg:min-h-[calc(100dvh-80px)]">
      {/* header */}
      <div className="mb-4 flex items-center gap-3">
        <div className="relative grid size-10 shrink-0 place-items-center rounded-2xl bg-zinc-900 text-white">
          <Sparkles className="size-4.5" />
          <span className="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-white bg-emerald-500" />
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <h1 className="text-lg font-semibold tracking-tight">AI assistant</h1>
          <div className="truncate text-xs text-zinc-500">Gemini 2.5 Flash · reads the shop's live data</div>
        </div>
        {msgs.length > 0 && (
          <button
            onClick={clearChat}
            disabled={busy}
            className="flex h-9 items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 text-xs font-medium text-zinc-600 transition hover:text-zinc-950 disabled:opacity-40"
          >
            <RotateCcw className="size-3.5" /> New chat
          </button>
        )}
      </div>

      {/* conversation */}
      <div className="flex-1">
        {msgs.length === 0 ? (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="pt-4 pb-6 sm:pt-10">
            <div className="text-center">
              <div className="mx-auto mb-4 grid size-14 place-items-center rounded-3xl bg-gradient-to-b from-zinc-800 to-zinc-950 text-white shadow-lg shadow-zinc-900/20">
                <TrendingUp className="size-6" />
              </div>
              <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">What do you want to decide today?</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-zinc-500">
                Ask in English, Russian or Kazakh. The assistant gives an opinion with numbers and one risk. The decision stays yours.
              </p>
            </div>
            <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {IDEAS.map((i, n) => (
                <motion.button
                  key={i.q}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 + n * 0.04 }}
                  onClick={() => send(i.q)}
                  className="group flex items-start gap-3 rounded-2xl border border-zinc-200 bg-white p-3.5 text-left transition hover:border-zinc-300 hover:shadow-sm active:scale-[0.99]"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-zinc-100 text-zinc-700 transition group-hover:bg-zinc-900 group-hover:text-white">
                    <i.icon className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium text-zinc-500">{i.title}</span>
                    <span className="block text-sm text-zinc-900">{i.q}</span>
                  </span>
                </motion.button>
              ))}
            </div>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 text-[11px] text-zinc-500">
              <span>Sees right now:</span>
              {SEES.map((s) => (
                <span key={s} className="rounded-full bg-zinc-100 px-2 py-0.5 text-zinc-600">{s}</span>
              ))}
            </div>
          </motion.div>
        ) : (
          <div className="space-y-5 pb-4">
            <AnimatePresence initial={false}>
              {msgs.map((m, i) => (
                <Bubble key={`${m.at}-${i}`} m={m} />
              ))}
            </AnimatePresence>
            {busy && <Typing />}
          </div>
        )}
      </div>

      {/* composer: stays above the phone tab bar */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-10 -mx-4 -mb-12 lg:mb-0 bg-gradient-to-t from-zinc-50 via-zinc-50/95 to-transparent px-4 pt-4 pb-2 sm:mx-0 sm:px-0 lg:bottom-0 lg:pb-4">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
          className="flex items-end gap-2 rounded-2xl border border-zinc-200 bg-white p-2 shadow-sm transition focus-within:border-zinc-400 focus-within:shadow-md"
        >
          <textarea
            ref={box}
            rows={1}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            placeholder="Ask a question…"
            className="max-h-40 min-h-10 flex-1 resize-none bg-transparent px-2 py-2.5 text-[15px] leading-5 outline-none placeholder:text-zinc-400 sm:text-sm"
          />
          <button
            disabled={busy || !text.trim()}
            aria-label="Send"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-zinc-900 text-white transition active:scale-95 disabled:bg-zinc-200 disabled:text-zinc-400"
          >
            <ArrowUp className="size-4.5" />
          </button>
        </form>
        <div className="mt-1.5 text-center text-[11px] text-zinc-400">
          <span className="hidden sm:inline">Enter to send · Shift + Enter for a new line · </span>AI can be wrong: check the numbers on the Reorder page
        </div>
      </div>
    </div>
  )
}

function Bubble({ m }: { m: Msg }) {
  const [copied, setCopied] = useState(false)
  const time = new Date(m.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  if (m.role === 'user')
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-end">
        <div translate="no" className="max-w-[85%] rounded-2xl rounded-br-md bg-zinc-900 px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-white sm:text-sm">{m.content}</div>
        <div className="mt-1 pr-1 text-[10.5px] text-zinc-400 tabular-nums">{time}</div>
      </motion.div>
    )
  const copy = () => {
    navigator.clipboard?.writeText(m.content).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    })
  }
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2.5">
      <Avatar />
      <div className="min-w-0 flex-1">
        {m.error ? (
          <div className="rounded-2xl rounded-tl-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <div className="font-medium">The assistant could not answer</div>
            <div className="mt-0.5 text-xs text-rose-700/80">{m.content}</div>
            <button onClick={retry} className="mt-2 flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-medium text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">
              <RotateCcw className="size-3" /> Try again
            </button>
          </div>
        ) : (
          <div translate="no" className="w-fit max-w-full rounded-2xl rounded-tl-md border border-zinc-200/80 bg-white px-4 py-3 text-[15px] leading-relaxed text-zinc-800 shadow-sm sm:text-sm">
            <Rich text={m.content} />
          </div>
        )}
        <div className="mt-1 flex items-center gap-2 pl-1 text-[10.5px] text-zinc-400 tabular-nums">
          {time}
          {!m.error && (
            <button onClick={copy} className="flex items-center gap-1 rounded px-1 py-0.5 hover:bg-zinc-100 hover:text-zinc-700">
              {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
      </div>
    </motion.div>
  )
}

function Avatar() {
  return (
    <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-zinc-900 text-white">
      <Sparkles className="size-3.5" />
    </div>
  )
}

function Typing() {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2.5">
      <Avatar />
      <div className="flex items-center gap-2.5 rounded-2xl rounded-tl-md border border-zinc-200/80 bg-white px-4 py-3 shadow-sm">
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="size-1.5 rounded-full bg-zinc-400"
              animate={{ opacity: [0.3, 1, 0.3], y: [0, -2, 0] }}
              transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }}
            />
          ))}
        </span>
        <span className="text-xs text-zinc-500">Reading the forecast and stock…</span>
      </div>
    </motion.div>
  )
}
