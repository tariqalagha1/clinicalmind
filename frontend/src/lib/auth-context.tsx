'use client'
import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { supabase } from './supabase'

interface User {
  id: string
  email: string
  role: string
  name_ar: string
  name_en: string
  tenant_id: string
  access_token: string
}

interface AuthContextType {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  error: string | null
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser]       = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState<string | null>(null)

  useEffect(() => {
    // Check existing session on mount
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) {
        setUser({
          id:           session.user.id,
          email:        session.user.email!,
          role:         session.user.user_metadata?.role || 'nurse',
          name_ar:      session.user.user_metadata?.name_ar || '',
          name_en:      session.user.user_metadata?.name_en || '',
          tenant_id:    session.user.user_metadata?.tenant_id || '',
          access_token: session.access_token
        })
      }
      setLoading(false)
    })

    // Listen for auth state changes + auto token refresh
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        if (session) {
          setUser({
            id:           session.user.id,
            email:        session.user.email!,
            role:         session.user.user_metadata?.role || 'nurse',
            name_ar:      session.user.user_metadata?.name_ar || '',
            name_en:      session.user.user_metadata?.name_en || '',
            tenant_id:    session.user.user_metadata?.tenant_id || '',
            access_token: session.access_token
          })
        } else {
          setUser(null)
        }
      }
    )
    return () => subscription.unsubscribe()
  }, [])

  const login = async (email: string, password: string) => {
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setError('البريد الإلكتروني أو كلمة المرور غير صحيحة')
      throw error
    }
  }

  const logout = async () => {
    await supabase.auth.signOut()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, error }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
