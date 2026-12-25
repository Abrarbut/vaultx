import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react"
import { useAuth } from "@/context/AuthContext"
import { getAccountKeys, getOldRecord, saveOldKey } from "@/lib/vault"
import { decryptText, encryptText, importKey, unwrapOldKey } from "@/lib/vaultCrypto"

const VaultContext = createContext(null)
const EMPTY = { status: "loading", keys: [], raw: null, oldRecord: null }

export function VaultProvider({ children }) {
  const { user, loading, needsMfa } = useAuth()
  const userId = loading || needsMfa ? null : user?.id
  const [state, setState] = useState(EMPTY)
  const [attempt, setAttempt] = useState(0)

  const load = useCallback(async () => {
    const [raw, oldRecord] = await Promise.all([getAccountKeys(), getOldRecord()])
    const keys = await Promise.all([raw.key, raw.old_key].filter(Boolean).map(importKey))
    return { status: "ready", keys, raw, oldRecord }
  }, [])

  useEffect(() => {
    let cancelled = false
    // eslint-disable-next-line react-hooks/set-state-in-effect -- keys of the previous user must go at once
    setState(EMPTY)
    if (userId)
      load()
        .then((s) => { if (!cancelled) setState(s) })
        .catch(() => { if (!cancelled) setState({ ...EMPTY, status: "error" }) })
    return () => { cancelled = true }
  }, [userId, attempt, load])

  const value = useMemo(() => {
    const { status, keys, raw, oldRecord } = state
    const hasOldItems = status === "ready" && !!oldRecord && !raw.old_key
    return {
      status,
      hasOldItems,
      raw,
      retry: () => setAttempt((n) => n + 1),
      openOldItems: async (secret, isRecovery) => {
        await saveOldKey(await unwrapOldKey(oldRecord, secret, isRecovery), userId)
        setState(await load())
      },
      encrypt: (text, aad) => {
        if (!keys.length) throw new Error("Still loading. Try again in a moment.")
        return encryptText(keys[0], text, aad)
      },
      decrypt: async (payload, aad) => {
        for (const k of keys) {
          try { return await decryptText(k, payload, aad) } catch { /* try the next key */ }
        }
        throw new Error(hasOldItems
          ? "This was saved with your old vault password. Go to Security Center to bring it back."
          : "This item could not be opened")
      },
    }
  }, [state, userId, load])

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
}

export const useVault = () => useContext(VaultContext)
