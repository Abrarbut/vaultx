import { supabase } from "@/lib/supabase"
import { newKey } from "@/lib/vaultCrypto"

async function one(query) {
  const { data, error } = await query.maybeSingle()
  if (error) throw error
  return data
}
const readKeys = () => one(supabase.from("account_keys").select("key, old_key"))

/** The account's encryption key. Created the first time it is needed, and never replaced. */
export async function getAccountKeys() {
  const found = await readKeys()
  if (found) return found
  const { error } = await supabase.from("account_keys").insert({ key: newKey() })
  if (error && error.code !== "23505") throw error // 23505: another tab was first
  const saved = await readKeys()
  if (!saved) throw new Error("Could not prepare your account key")
  return saved
}

export async function saveOldKey(oldKey, userId) {
  const { error } = await supabase.from("account_keys").update({ old_key: oldKey }).eq("user_id", userId)
  if (error) throw error
}

/** Exists only for accounts that once had a master password. */
export const getOldRecord = () => one(supabase.from("vault_settings").select("*"))
