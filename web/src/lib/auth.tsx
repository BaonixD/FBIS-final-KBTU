import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, post } from './api'

export type Role = 'customer' | 'staff' | 'manager'
export type User = { user_id: number; username: string; role: Role; display_name: string; customer_id: number | null }

/** Pages only the manager opens; the API checks the same split (auth.RULES in auth.py). */
const MANAGER_ONLY = ['/reorder', '/forecast', '/assistant', '/sql', '/customers']

export function canSee(role: Role, path: string) {
  if (role === 'manager') return true
  if (role === 'customer') return false // customers use the shop, not the back office
  return path !== '/' && !MANAGER_ONLY.some((p) => path === p || path.startsWith(`${p}/`))
}

export const ROLE_LABEL: Record<Role, string> = { customer: 'Customer', staff: 'Staff · warehouse', manager: 'Manager · owner' }

type Ctx = {
  user: User | null | undefined // undefined while loading
  login: (username: string, password: string) => Promise<User>
  logout: () => Promise<void>
}
const AuthCtx = createContext<Ctx>({ user: undefined, login: async () => Promise.reject(), logout: async () => {} })
export const useAuth = () => useContext(AuthCtx)
/** Only call inside the signed-in part of the app. */
export const useUser = () => useContext(AuthCtx).user as User

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  useEffect(() => {
    api<User>('/auth/me').then(setUser).catch(() => setUser(null))
    const expired = () => setUser(null)
    window.addEventListener('auth-expired', expired)
    return () => window.removeEventListener('auth-expired', expired)
  }, [])
  const login = useCallback(async (username: string, password: string) => {
    const u = await post<User>('/auth/login', { username, password })
    setUser(u)
    return u
  }, [])
  const logout = useCallback(async () => {
    await post('/auth/logout').catch(() => {})
    setUser(null)
    window.location.hash = '#/'
  }, [])
  return <AuthCtx.Provider value={{ user, login, logout }}>{children}</AuthCtx.Provider>
}
