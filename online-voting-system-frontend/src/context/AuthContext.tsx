import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { api, setUnauthorizedHandler } from '../services/api'
import type { UserPublic, UserRole } from '../types/api'

interface AuthContextValue {
  user: UserPublic | null
  loading: boolean
  sessionMessage: string | null
  clearSessionMessage: () => void
  login: (email: string, password: string) => Promise<UserPublic>
  logout: () => Promise<void>
  refreshUser: () => Promise<void>
  setUser: (user: UserPublic | null) => void
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case 'admin':
      return '/admin'
    case 'auditor':
      return '/auditor'
    case 'voter':
    default:
      return '/voter'
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null)
  const [loading, setLoading] = useState(true)
  const [sessionMessage, setSessionMessage] = useState<string | null>(null)

  const clearSessionMessage = useCallback(() => {
    setSessionMessage(null)
  }, [])

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.auth.me()
      setUser(res.user)
    } catch {
      setUser(null)
    }
  }, [])

  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const res = await api.auth.me()
        if (active) setUser(res.user)
      } catch {
        if (active) setUser(null)
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null)
      setSessionMessage('Your session has expired or you are no longer signed in. Please log in again.')
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.auth.login({ email, password })
    setUser(res.user)
    setSessionMessage(null)
    return res.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.auth.logout()
    } finally {
      setUser(null)
      setSessionMessage(null)
    }
  }, [])

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionMessage,
        clearSessionMessage,
        login,
        logout,
        refreshUser,
        setUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return ctx
}
