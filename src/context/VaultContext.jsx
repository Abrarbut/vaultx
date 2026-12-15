import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { getVaultRecord, insertVaultRecord, updateVaultRecord } from "@/lib/vault"
import {
  createVault, decryptText, encryptText, resetWithRecovery, unlockWithPassword,
} from "@/lib/vaultCrypto"

const VaultContext = createContext(null)
const IDLE_MS = 5 * 60 * 1000

export function VaultProvider({ children }) {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [record, setRecord] = useState(null)
  const [vaultKey, setVaultKey] = useState(null)

  // Reload vault record whenever the signed-in user changes; always start locked
  useEffect(() => {
    setVaultKey(null)
    setRecord(null)
    if (!user) return setLoading(false)
    setLoading(true)
    getVaultRecord()
      .then(setRecord)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [user?.id])

  const lock = useCallback(() => setVaultKey(null), [])

  // Auto-lock after inactivity
  useEffect(() => {
    if (!vaultKey) return
    let t
    const reset = () => {
      clearTimeout(t)
      t = setTimeout(() => {
        setVaultKey(null)
        toast.info("Vault locked due to inactivity")
      }, IDLE_MS)
    }
    const events = ["mousemove", "keydown", "click", "touchstart"]
    events.forEach((e) => window.addEventListener(e, reset))
    reset()
    return () => {
      clearTimeout(t)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [vaultKey])

  const status = loading ? "loading" : !record ? "none" : vaultKey ? "unlocked" : "locked"

  const value = {
    status,
    lock,
    prepareSetup: (pw) => createVault(pw),
    commitSetup: async ({ record: r, vaultKey: k }) => {
      await insertVaultRecord(r)
      setRecord(r)
      setVaultKey(k)
    },
    unlock: async (pw) => setVaultKey(await unlockWithPassword(record, pw)),
    recover: async (code, newPw) => {
      const res = await resetWithRecovery(record, code, newPw)
      await updateVaultRecord(res.record, user.id)
      setRecord(res.record)
      setVaultKey(res.vaultKey)
    },
    encrypt: (text, aad) => {
      if (!vaultKey) throw new Error("Vault is locked")
      return encryptText(vaultKey, text, aad)
    },
    decrypt: (payload, aad) => {
      if (!vaultKey) throw new Error("Vault is locked")
      return decryptText(vaultKey, payload, aad)
    },
  }

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
}

export const useVault = () => useContext(VaultContext)