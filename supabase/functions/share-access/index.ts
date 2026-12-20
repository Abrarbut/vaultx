import { createClient } from "npm:@supabase/supabase-js@2"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  })

const enc = new TextEncoder()
const toHex = (b: ArrayBuffer) =>
  [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("")
const fromHex = (h: string) =>
  new Uint8Array(h.match(/.{2}/g)!.map((x) => parseInt(x, 16)))

async function sha256(s: string) {
  return toHex(await crypto.subtle.digest("SHA-256", enc.encode(s)))
}

async function pbkdf2(password: string, saltHex: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: fromHex(saltHex), iterations: 210000, hash: "SHA-256" },
    key,
    256
  )
  return toHex(bits)
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  let body: { token?: string; password?: string }
  try { body = await req.json() } catch { return json({ error: "Bad request" }, 400) }

  const token = body.token
  if (!token || typeof token !== "string" || token.length < 20 || token.length > 100)
    return json({ error: "Link unavailable" }, 404)

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  )

  const { data: link } = await admin
    .from("share_links")
    .select("*, documents(name, storage_path, size_bytes)")
    .eq("token_hash", await sha256(token))
    .maybeSingle()

  if (!link || link.revoked_at || new Date(link.expires_at) <= new Date() || !link.documents)
    return json({ error: "Link unavailable" }, 404)

  if (link.password_hash) {
    if (link.locked_until && new Date(link.locked_until) > new Date())
      return json({ error: "Too many attempts. Try again in 15 minutes.", needsPassword: true }, 429)
    if (!body.password) return json({ needsPassword: true })
    const [salt, hash] = link.password_hash.split(":")
    if (!safeEqual(await pbkdf2(body.password, salt), hash)) {
      const fails = (link.failed_attempts ?? 0) + 1
      await admin
        .from("share_links")
        .update(
          fails >= 5
            ? { failed_attempts: 0, locked_until: new Date(Date.now() + 15 * 60 * 1000).toISOString() }
            : { failed_attempts: fails }
        )
        .eq("id", link.id)
      return json({ error: "Wrong password", needsPassword: true }, 401)
    }
    if (link.failed_attempts)
      await admin.from("share_links").update({ failed_attempts: 0 }).eq("id", link.id)
  }

  const doc = link.documents
  const { data: signed, error } = await admin.storage
    .from("vault")
    .createSignedUrl(
      doc.storage_path,
      300,
      link.allow_download ? { download: doc.name } : undefined
    )
  if (error || !signed) return json({ error: "Link unavailable" }, 404)

  await admin
    .from("share_links")
    .update({ access_count: link.access_count + 1, last_accessed_at: new Date().toISOString() })
    .eq("id", link.id)

  return json({
    name: doc.name,
    size: doc.size_bytes,
    url: signed.signedUrl,
    allowDownload: link.allow_download,
  })
})