import { supabase } from "@/lib/supabase"
import { hashPassword, randomToken, sha256Hex } from "@/lib/crypto"

export async function createShare(docId, { hours, allowDownload, password }) {
  const token = randomToken()
  const { data, error } = await supabase
    .from("share_links")
    .insert({
      document_id: docId,
      token_hash: await sha256Hex(token),
      password_hash: password ? await hashPassword(password) : null,
      allow_download: allowDownload,
      expires_at: new Date(Date.now() + hours * 3600 * 1000).toISOString(),
    })
    .select()
    .single()
  if (error) throw error
  return { share: data, url: `${window.location.origin}/s/${token}` }
}

export async function listShares(docId) {
  const { data, error } = await supabase
    .from("share_links")
    .select("*")
    .eq("document_id", docId)
    .order("created_at", { ascending: false })
  if (error) throw error
  return data
}

export async function revokeShare(id) {
  const { error } = await supabase
    .from("share_links")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
  if (error) throw error
}

export async function accessShare(token, password) {
  const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/share-access`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    },
    body: JSON.stringify({ token, password }),
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, ...data }
}