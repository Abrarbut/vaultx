import { supabase } from "@/lib/supabase"
import { getMyStorage, roomError } from "@/lib/storage"

const BUCKET = "vault"
const safeName = (n) => n.replace(/[^a-zA-Z0-9._-]/g, "_")

// ---------- Documents ----------
export async function listDocuments() {
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .order("created_at", { ascending: false })
  if (error) throw error
  return data
}

export async function uploadDocument(file, userId, folderId, onProgress) {
  const full = roomError(await getMyStorage().catch(() => null), file.size)
  if (full) throw new Error(full)
  const path = `${userId}/${crypto.randomUUID()}-${safeName(file.name)}`
  const {
    data: { session },
  } = await supabase.auth.getSession()

  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`)
    xhr.setRequestHeader("Authorization", `Bearer ${session.access_token}`)
    xhr.setRequestHeader("apikey", import.meta.env.VITE_SUPABASE_ANON_KEY)
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream")
    xhr.setRequestHeader("x-upsert", "false")
    xhr.upload.onprogress = (e) =>
      e.lengthComputable && onProgress?.(Math.round((e.loaded / e.total) * 100))
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status})`))
    xhr.onerror = () => reject(new Error("Network error during upload"))
    xhr.send(file)
  })

  const { data, error } = await supabase
    .from("documents")
    .insert({
      name: file.name,
      storage_path: path,
      mime_type: file.type || null,
      size_bytes: file.size,
      folder_id: folderId ?? null,
    })
    .select()
    .single()

  if (error) {
    await supabase.storage.from(BUCKET).remove([path])
    throw error
  }
  return data
}

export async function updateDocument(id, patch) {
  const { data, error } = await supabase
    .from("documents")
    .update(patch)
    .eq("id", id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteDocument(doc) {
  const { error: sErr } = await supabase.storage.from(BUCKET).remove([doc.storage_path])
  if (sErr) throw sErr
  const { error } = await supabase.from("documents").delete().eq("id", doc.id)
  if (error) throw error
}

export async function getPreviewUrl(doc) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.storage_path, 300)
  if (error) throw error
  return data.signedUrl
}

export async function downloadDocument(doc) {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(doc.storage_path, 60, { download: doc.name })
  if (error) throw error
  await supabase.rpc("record_download", { doc_id: doc.id })
  const a = document.createElement("a")
  a.href = data.signedUrl
  a.click()
}

// ---------- Folders ----------
export async function listFolders() {
  const { data, error } = await supabase.from("folders").select("*").order("name")
  if (error) throw error
  return data
}

export async function createFolder(name, parentId) {
  const { data, error } = await supabase
    .from("folders")
    .insert({ name, parent_id: parentId ?? null })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function renameFolder(id, name) {
  const { data, error } = await supabase
    .from("folders")
    .update({ name })
    .eq("id", id)
    .select()
    .single()
  if (error) throw error
  return data
}

export async function deleteFolder(id) {
  const { error } = await supabase.from("folders").delete().eq("id", id)
  if (error) throw error
}

// ---------- Tags ----------
export async function listTags() {
  const { data, error } = await supabase.from("tags").select("*").order("name")
  if (error) throw error
  return data
}

export async function listDocumentTags() {
  const { data, error } = await supabase.from("document_tags").select("document_id, tag_id")
  if (error) throw error
  return data
}

export async function addTagToDocument(docId, name, userId) {
  const clean = name.trim().toLowerCase().slice(0, 50)
  if (!clean) throw new Error("Tag is empty")
  const { data: tag, error } = await supabase
    .from("tags")
    .upsert({ user_id: userId, name: clean }, { onConflict: "user_id,name" })
    .select()
    .single()
  if (error) throw error
  const { error: e2 } = await supabase
    .from("document_tags")
    .upsert(
      { document_id: docId, tag_id: tag.id },
      { onConflict: "document_id,tag_id", ignoreDuplicates: true }
    )
  if (e2) throw e2
  return tag
}

export async function removeTagFromDocument(docId, tagId) {
  const { error } = await supabase
    .from("document_tags")
    .delete()
    .eq("document_id", docId)
    .eq("tag_id", tagId)
  if (error) throw error
}