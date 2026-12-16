import { ArrowRight, Sparkles } from 'lucide-react'
import { useSyncExternalStore, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { post } from '../lib/api'
import { tr } from '../lib/i18n'
import { Card } from './ui'

/* ---------- conversation store: kept for the browser tab, so leaving the page does not lose the chat ---------- */

export type Msg = { role: 'user' | 'assistant'; content: string; at: number; error?: boolean }
type Chat = { msgs: Msg[]; busy: boolean }

const KEY = 'ai-chat'
let chat: Chat = { msgs: load(), busy: false }
const subs = new Set<() => void>()

function load(): Msg[] {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
  } catch {
    return []
  }
}
function set(next: Partial<Chat>) {
  chat = { ...chat, ...next }
  sessionStorage.setItem(KEY, JSON.stringify(chat.msgs))
  subs.forEach((f) => f())
}

export function useChat() {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => chat,
  )
}

/** Sends the question with the earlier turns; Gemini 2.5 Flash answers from live shop data (ai_chat.py). */
export async function ask(question: string) {
  const q = tr(question.trim())
  if (!q || chat.busy) return
  const msgs: Msg[] = [...chat.msgs.filter((m) => !m.error), { role: 'user', content: q, at: Date.now() }]
  set({ msgs, busy: true })
  try {
    const r = await post<{ reply: string }>('/ai/chat', { messages: msgs.map(({ role, content }) => ({ role, content })) })
    set({ msgs: [...msgs, { role: 'assistant', content: r.reply, at: Date.now() }], busy: false })
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err)
    set({ msgs: [...msgs, { role: 'assistant', content: text, at: Date.now(), error: true }], busy: false })
  }
}

/** Ask the last question again after an error. */
export function retry() {
  const last = [...chat.msgs].reverse().find((m) => m.role === 'user')
  if (!last) return
  set({ msgs: chat.msgs.filter((m) => !m.error && m !== last) })
  ask(last.content)
}

export function clearChat() {
  if (!chat.busy) set({ msgs: [] })
}

/* ---------- small card that leads to the assistant from other pages ---------- */

export function AskAi({ title, questions }: { title: string; questions: string[] }) {
  return (
    <Card initial="hidden" animate="show" className="mb-6 p-4 sm:p-5">
      <div className="flex items-center gap-3">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-900 text-white">
          <Sparkles className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">{title}</div>
          <div className="text-xs text-zinc-500">Gemini 2.5 Flash reads this forecast, stock and KPIs and gives its opinion. You decide.</div>
        </div>
        <Link to="/assistant" className="hidden items-center gap-1 text-xs font-medium text-zinc-600 hover:text-zinc-950 sm:flex">
          Open chat <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {questions.map((q) => (
          <Link
            key={q}
            to={`/assistant?q=${encodeURIComponent(q)}`}
            className="rounded-full border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900"
          >
            {q}
          </Link>
        ))}
      </div>
    </Card>
  )
}

/* ---------- just enough markdown for the answers: paragraphs, "- " bullets, "1." lists and **bold** ---------- */

export function Rich({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let list: string[] = []
  let ordered = false
  const flush = () => {
    if (list.length) {
      const items = list.map((l, i) => <li key={i}>{bold(l)}</li>)
      blocks.push(
        ordered ? (
          <ol key={blocks.length} className="my-1.5 list-decimal space-y-1 pl-5 marker:text-zinc-400">{items}</ol>
        ) : (
          <ul key={blocks.length} className="my-1.5 list-disc space-y-1 pl-5 marker:text-zinc-400">{items}</ul>
        ),
      )
    }
    list = []
  }
  for (const line of text.split('\n')) {
    const t = line.trim()
    const bullet = /^[-*•]\s+/.test(t)
    const num = /^\d+[.)]\s+/.test(t)
    if (bullet || num) {
      if (list.length && ordered !== num) flush()
      ordered = num
      list.push(t.replace(/^([-*•]|\d+[.)])\s+/, ''))
    } else {
      flush()
      if (t) blocks.push(<p key={blocks.length} className="my-1.5 first:mt-0 last:mb-0">{bold(t.replace(/^#+\s*/, ''))}</p>)
    }
  }
  flush()
  return <>{blocks}</>
}

function bold(s: string) {
  return s.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i} className="font-semibold text-zinc-950">{part}</strong> : part))
}
