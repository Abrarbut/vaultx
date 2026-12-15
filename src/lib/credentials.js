import { supabase } from "@/lib/supabase"

export const CATEGORIES = ["social", "email", "finance", "shopping", "work", "dev", "other"]
const aad = (id) => `credentials:${id}`

export async function listCredentials() {
  const { data, error } = await supabase.from("credentials").select("*").order("name")
  if (error) throw error
  return data
}

// vault = { encrypt, decrypt } from useVault()
export async function saveCredential(vault, meta, secrets) {
  const id = meta.id ?? crypto.randomUUID()
  const payload = await vault.encrypt(JSON.stringify(secrets), aad(id))
  const fields = {
    name: meta.name,
    url: meta.url || null,
    category: meta.category,
    tags: meta.tags,
    payload,
  }
  const q = meta.id
    ? supabase.from("credentials").update(fields).eq("id", id)
    : supabase.from("credentials").insert({ id, ...fields })
  const { data, error } = await q.select().single()
  if (error) throw error
  return data
}

export async function revealSecrets(vault, row) {
  return JSON.parse(await vault.decrypt(row.payload, aad(row.id)))
}

export async function setFavorite(id, value) {
  const { data, error } = await supabase
    .from("credentials")
    .update({ is_favorite: value })
    .eq("id", id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteCredential(id) {
  const { error } = await supabase.from("credentials").delete().eq("id", id)
  if (error) throw error
}