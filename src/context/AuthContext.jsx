import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import { forgetUse, idleTooLong, markUsed } from "@/lib/session"

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [ready, setReady] = useState(false)
  const [aal, setAal] = useState(null)
  const userId = session?.user?.id

  const refreshAal = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setAal(error || !data ? { currentLevel: "aal1", nextLevel: "aal1" } : data)
  }, [])

  useEffect(() => {
    const start = async () => {
      let { data: { session: s } } = await supabase.auth.getSession()
      if (s && idleTooLong()) {
        await supabase.auth.signOut({ scope: "local" })
        toast.info("Signed out after 6 hours without use. Please sign in again.")
        s = null
      }
      setSession(s)
      setReady(true)
    }
    start()
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "INITIAL_SESSION") return // handled above
      if (!s) forgetUse()
      setSession(s)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!userId) return setAal(null)
    refreshAal()
  }, [userId, refreshAal])

  useEffect(() => {
    if (!userId) return
    let last = Date.now()
    markUsed()
    const used = () => {
      if (Date.now() - last < 60_000) return
      if (idleTooLong()) return check()
      last = Date.now()
      markUsed()
    }
    const check = () => {
      if (!idleTooLong()) return
      supabase.auth.signOut({ scope: "local" })
      toast.info("Signed out after 6 hours without use. Please sign in again.")
    }
    const events = ["mousemove", "keydown", "click", "touchstart"]
    events.forEach((e) => window.addEventListener(e, used, { passive: true }))
    document.addEventListener("visibilitychange", check)
    const timer = setInterval(check, 60_000)
    return () => {
      events.forEach((e) => window.removeEventListener(e, used))
      document.removeEventListener("visibilitychange", check)
      clearInterval(timer)
    }
  }, [userId])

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
