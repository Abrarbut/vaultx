import { supabase } from "@/lib/supabase"

const BUCKET = "vault"
const safeName = (n) => n.replace(/[^a-zA-Z0-9._-]/g, "_")

export async function listDocuments() {
  const { data, error } = await supabase
    .from("documents")
    .select("*")
    .order("created_at", { ascending: false })
  if (error) throw error
  return data
}

export async function uploadDocument(file, userId, onProgress) {
  const path = `${userId}/${crypto.randomUUID()}-${safeName(file.name)}`
  const {
    data: { session },
  } = await supabase.auth.getSession()

  // XHR is used because supabase-js has no upload progress events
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
    })
    .select()
    .single()

  if (error) {
    await supabase.storage.from(BUCKET).remove([path]) // roll back orphan file
    throw error
  }
  return data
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