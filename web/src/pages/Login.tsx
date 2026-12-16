import { motion } from 'motion/react'
import { KeyRound, PackageCheck, ShoppingBag, UserRound } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../components/ui'
import { useAuth, type Role } from '../lib/auth'
import { cn } from '../lib/cn'

// Demo accounts from generate_data.py (auth.DEMO_USERS); synthetic data, not real secrets.
const DEMO: { role: Role; username: string; password: string; title: string; text: string; icon: typeof UserRound }[] = [
  { role: 'customer', username: 'customer', password: '123456', title: 'Customer', text: 'Shop and my orders', icon: ShoppingBag },
  { role: 'staff', username: 'staff', password: '123456', title: 'Staff', text: 'Pack queue, stock, suppliers', icon: PackageCheck },
  { role: 'manager', username: 'manager', password: '123456', title: 'Manager', text: 'Everything, dashboard, CRM', icon: UserRound },
]

export default function LoginPage() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e?: FormEvent, u = username, p = password) => {
    e?.preventDefault()
    setBusy(true)
    setError('')
    try {
      window.location.hash = '#/'
      await login(u, p)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="bg-dots grid min-h-dvh place-items-center px-4 py-10">
      <motion.div
        initial={{ opacity: 0, y: 12, filter: 'blur(4px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ type: 'spring', stiffness: 260, damping: 26 }}
        className="w-full max-w-sm"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="grid size-11 place-items-center rounded-xl bg-zinc-900 text-white shadow-sm">
            <svg viewBox="0 0 32 32" className="size-6"><path d="M9 15.5 16 9l7 6.5V23a1 1 0 0 1-1 1h-4v-5h-4v5h-4a1 1 0 0 1-1-1z" fill="currentColor" /></svg>
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight">Sign in to Home Goods</h1>
          <p className="mt-1 text-sm text-zinc-500">Kitchen and home goods, Almaty</p>
        </div>

        <form onSubmit={submit} className="rounded-2xl border border-zinc-200/80 bg-white p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
          <label className="block text-xs font-medium text-zinc-600">
            Username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100"
            />
          </label>
          <label className="mt-3 block text-xs font-medium text-zinc-600">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              className="mt-1.5 h-10 w-full rounded-xl border border-zinc-200 bg-white px-3 text-sm outline-none focus:border-zinc-400 focus:ring-4 focus:ring-zinc-100"
            />
          </label>
          {error && <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          <Button variant="primary" className="mt-4 w-full" disabled={busy || !username || !password}>
            <KeyRound className="size-4" /> Sign in
          </Button>
        </form>

        <div className="mt-6">
          <div className="mb-2 text-center text-[11px] font-medium tracking-wider text-zinc-400 uppercase">Demo accounts</div>
          <div className="grid gap-2">
            {DEMO.map((d) => (
              <button
                key={d.role}
                disabled={busy}
                onClick={() => {
                  setUsername(d.username)
                  setPassword(d.password)
                  submit(undefined, d.username, d.password)
                }}
                className={cn('flex items-center gap-3 rounded-xl border border-zinc-200 bg-white/80 px-3 py-2.5 text-left transition hover:border-zinc-300 hover:bg-white active:scale-[0.99]')}
              >
                <span className="grid size-8 place-items-center rounded-lg bg-zinc-100 text-zinc-700">
                  <d.icon className="size-4" strokeWidth={1.8} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{d.title}</span>
                  <span className="block truncate text-[11px] text-zinc-500">{d.text}</span>
                </span>
                <span className="font-mono text-[11px] text-zinc-400">{d.username}</span>
              </button>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
