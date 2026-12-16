import { createContext, useCallback, useContext, useEffect, useState } from "react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { getVaultRecord, insertVaultRecord, updateVaultRecord } from "@/lib/vault"
import {
  changePassword, createVault, decryptText, encryptText, resetWithRecovery, unlockWithPassword,
} from "@/lib/vaultCrypto"

const VaultContext = createContext(null)
const IDLE_KEY = "vaultx_idle_min"

const readIdle = () => {
  try {
    const n = Number(localStorage.getItem(IDLE_KEY))
    return [1, 5, 15, 30].includes(n) ? n : 5
  } catch { return 5 }
}

export function VaultProvider({ children }) {
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [record, setRecord] = useState(null)
  const [vaultKey, setVaultKey] = useState(null)
  const [idleMin, setIdleMinState] = useState(readIdle)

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

  useEffect(() => {
    if (!vaultKey) return
    let t
    const reset = () => {
      clearTimeout(t)
      t = setTimeout(() => {
        setVaultKey(null)
        toast.info("Vault locked due to inactivity")
      }, idleMin * 60 * 1000)
    }
    const events = ["mousemove", "keydown", "click", "touchstart"]
    events.forEach((e) => window.addEventListener(e, reset))
    reset()
    return () => {
      clearTimeout(t)
      events.forEach((e) => window.removeEventListener(e, reset))
    }
  }, [vaultKey, idleMin])

  const status = loading ? "loading" : !record ? "none" : vaultKey ? "unlocked" : "locked"

  const value = {
    status,
    lock,
    idleMin,
    setIdleMin: (m) => {
      setIdleMinState(m)
      try { localStorage.setItem(IDLE_KEY, String(m)) } catch { /* ignore */ }
    },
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
    changeMaster: async (oldPw, newPw) => {
      const res = await changePassword(record, oldPw, newPw)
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
