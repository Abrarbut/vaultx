import { supabase } from "@/lib/supabase"

export async function getVaultRecord() {
  const { data, error } = await supabase.from("vault_settings").select("*").maybeSingle()
  if (error) throw error
  return data
}

export async function insertVaultRecord(record) {
  const { error } = await supabase.from("vault_settings").insert(record)
  if (error) throw error
}

export async function updateVaultRecord(record, userId) {
  const { error } = await supabase.from("vault_settings").update(record).eq("user_id", userId)
  if (error) throw error
}