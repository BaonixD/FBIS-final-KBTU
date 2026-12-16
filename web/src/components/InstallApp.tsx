import { Download, Share, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

// Chrome / Android send 'beforeinstallprompt' once, often before React mounts: keep it here
let saved: PromptEvent | null = null
const subs = new Set<() => void>()
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  saved = e as PromptEvent
  subs.forEach((f) => f())
})
window.addEventListener('appinstalled', () => {
  saved = null
  subs.forEach((f) => f())
})

const standalone = () => window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent)

/** "Install the app" row: a real install button where the browser allows it, the Share-menu hint on iPhone. */
export function InstallApp() {
  const [, tick] = useState(0)
  useEffect(() => {
    const f = () => tick((n) => n + 1)
    subs.add(f)
    return () => {
      subs.delete(f)
    }
  }, [])
  if (standalone()) return null // already opened from the home screen
  if (saved)
    return (
      <button
        onClick={async () => {
          await saved?.prompt()
          saved = null
          tick((n) => n + 1)
        }}
        className="flex w-full items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3 text-left active:bg-zinc-50"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-900 text-white">
          <Download className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-sm font-medium">Install the app</span>
          <span className="block text-xs text-zinc-500">Opens from the home screen, full screen, no browser bar</span>
        </span>
      </button>
    )
  if (ios())
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-zinc-100 text-zinc-700">
          <Smartphone className="size-4" />
        </span>
        <span className="min-w-0 text-xs text-zinc-500">
          <span className="block text-sm font-medium text-zinc-900">Install the app</span>
          Tap <Share className="inline size-3.5 align-[-2px]" /> Share, then “Add to Home Screen”
        </span>
      </div>
    )
  return null
}
