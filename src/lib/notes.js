import { supabase } from "@/lib/supabase"

const aad = (id) => `notes:${id}`

export async function listNotes() {
  const { data, error } = await supabase
    .from("secure_notes").select("*").order("updated_at", { ascending: false })
  if (error) throw error
  return data
}

export async function saveNote(vault, meta, body) {
  const id = meta.id ?? crypto.randomUUID()
  const payload = await vault.encrypt(JSON.stringify({ body }), aad(id))
  const fields = {
    title: meta.title,
    folder: meta.folder || null,
    tags: meta.tags,
    payload,
  }
  const q = meta.id
    ? supabase.from("secure_notes").update(fields).eq("id", id)
    : supabase.from("secure_notes").insert({ id, ...fields })
  const { data, error } = await q.select().single()
  if (error) throw error
  return data
}

export async function revealNote(vault, row) {
  return JSON.parse(await vault.decrypt(row.payload, aad(row.id))).body
}

export async function setNoteFavorite(id, value) {
  const { data, error } = await supabase
    .from("secure_notes").update({ is_favorite: value }).eq("id", id).select().single()
  if (error) throw error
  return data
}

export async function deleteNote(id) {
  const { error } = await supabase.from("secure_notes").delete().eq("id", id)
  if (error) throw error
}