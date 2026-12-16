import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [aal, setAal] = useState(null)

  const refreshAal = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setAal(error || !data ? { currentLevel: "aal1", nextLevel: "aal1" } : data)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setReady(true)
    })
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!session) return setAal(null)
    refreshAal()
  }, [session?.user?.id, refreshAal])

  const loading = !ready || (!!session && aal === null)
  const needsMfa = !!aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2"

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, loading, aal, needsMfa, refreshAal }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
