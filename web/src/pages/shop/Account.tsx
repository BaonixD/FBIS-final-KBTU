import { LogOut, MapPin, Sparkles } from 'lucide-react'
import { InstallApp } from '../../components/InstallApp'
import { Badge, Button, Skeleton } from '../../components/ui'
import { useApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { SEGMENT_TONE, type ShopMe } from '../../lib/shop'

export default function AccountPage() {
  const { logout } = useAuth()
  const { data } = useApi<ShopMe>('/shop/me')
  if (!data) return <Skeleton className="h-48" />
  return (
    <div>
      <h1 className="mb-3 text-xl font-semibold tracking-tight">Account</h1>
      <div className="rounded-2xl border border-zinc-200/80 bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-full bg-zinc-900 text-sm font-semibold text-white">
            {data.customer.name.slice(0, 1)}
          </div>
          <div>
            <div className="font-semibold">{data.customer.name}</div>
            <div className="flex items-center gap-1 text-xs text-zinc-500">
              <MapPin className="size-3" /> {data.customer.city}
            </div>
          </div>
          <Badge tone={SEGMENT_TONE[data.segment]} className="ml-auto">{data.segment_label}</Badge>
        </div>
        {data.promotion && (
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
            <Sparkles className="mt-0.5 size-3.5 shrink-0" />
            <span>
              <b>{data.promotion.name}</b>: −{data.promotion.discount_pct}% on everything, applied in the cart automatically.
            </span>
          </div>
        )}
      </div>
      <div className="mt-4">
        <InstallApp />
      </div>
      <Button variant="secondary" className="mt-4 w-full" onClick={logout}>
        <LogOut className="size-4" /> Sign out
      </Button>
    </div>
  )
}
