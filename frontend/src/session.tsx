import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { request } from './api'
import type { User } from './types'

interface Session {
  token: string | null
  user: User | null
  signIn: (email: string, password: string) => Promise<void>
  signOut: () => void
}

const SessionContext = createContext<Session | null>(null)

/**
 * Holds the JWT and current user in memory only, so a page refresh requires logging in again.
 * Clears cached queries on sign-in and sign-out so no data leaks between accounts.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const cache = useQueryClient()

  function signOut() {
    setToken(null)
    setUser(null)
    cache.clear()
  }

  useEffect(() => {
    window.addEventListener('session-expired', signOut)
    return () => window.removeEventListener('session-expired', signOut)
  })

  async function signIn(email: string, password: string) {
    const result = await request<{ access_token: string }>('/auth/login', null, {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    const profile = await request<User>('/auth/me', result.access_token)
    cache.clear()
    setToken(result.access_token)
    setUser(profile)
  }

  return (
    <SessionContext.Provider value={{ token, user, signIn, signOut }}>
      {children}
    </SessionContext.Provider>
  )
}

/** Access the current session; must be used inside SessionProvider. */
export function useSession() {
  const session = useContext(SessionContext)
  if (!session) throw new Error('SessionProvider is required')
  return session
}
