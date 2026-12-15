import { supabase } from "@/lib/supabase"

export const SECRET_TYPES = [
  "api_key", "token", "github_pat", "database", "ssh_key", "env", "cloud", "certificate", "other",
]
export const ENVIRONMENTS = ["development", "staging", "production"]
const aad = (id) => `secrets:${id}`

export async function listSecrets() {
  const { data, error } = await supabase.from("developer_secrets").select("*").order("name")
  if (error) throw error
  return data
}

export async function saveSecret(vault, meta, value) {
  const id = meta.id ?? crypto.randomUUID()
  const payload = await vault.encrypt(JSON.stringify({ value }), aad(id))
  const fields = {
    name: meta.name,
    provider: meta.provider || null,
    secret_type: meta.secret_type,
    environment: meta.environment,
    project: meta.project || null,
    description: meta.description || null,
    expires_at: meta.expires_at || null,
    tags: meta.tags,
    payload,
  }
  const q = meta.id
    ? supabase.from("developer_secrets").update(fields).eq("id", id)
    : supabase.from("developer_secrets").insert({ id, ...fields })
  const { data, error } = await q.select().single()
  if (error) throw error
  return data
}

export async function revealSecret(vault, row) {
  return JSON.parse(await vault.decrypt(row.payload, aad(row.id))).value
}

export async function setSecretFavorite(id, value) {
  const { data, error } = await supabase
    .from("developer_secrets").update({ is_favorite: value }).eq("id", id).select().single()
  if (error) throw error
  return data
}

export async function deleteSecret(id) {
  const { error } = await supabase.from("developer_secrets").delete().eq("id", id)
  if (error) throw error
}