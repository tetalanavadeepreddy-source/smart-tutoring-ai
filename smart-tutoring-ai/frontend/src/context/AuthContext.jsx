import { createContext, useContext, useEffect, useState } from 'react'
import { onAuthStateChanged, signOut } from 'firebase/auth'
import { auth } from '../services/firebase'
import api from '../services/api'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => onAuthStateChanged(auth, async (u) => {
    setUser(u)
    if (u) {
      try { await api.post('/auth/init') } catch { /* backend may be offline; pages show errors */ }
    }
    setLoading(false)
  }), [])

  return (
    <Ctx.Provider value={{ user, loading, logout: () => signOut(auth) }}>{children}</Ctx.Provider>
  )
}