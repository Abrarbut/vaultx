import { createClient } from "npm:@supabase/supabase-js@2"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  })

function aalOf(token: string) {
  try {
    const p = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")
    return JSON.parse(atob(p)).aal ?? "aal1"
  } catch { return "aal1" }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "")
  if (!token) return json({ error: "Unauthorized" }, 401)

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  )
  const { data: { user }, error } = await admin.auth.getUser(token)
  if (error || !user) return json({ error: "Unauthorized" }, 401)

  let body: { confirm?: string } = {}
  try { body = await req.json() } catch { /* empty body */ }
  if (!user.email || body.confirm?.trim().toLowerCase() !== user.email.toLowerCase())
    return json({ error: "Confirmation does not match" }, 400)

  const hasMfa = (user.factors ?? []).some((f) => f.status === "verified")
  if (hasMfa && aalOf(token) !== "aal2")
    return json({ error: "Two-factor verification required" }, 403)

  // Storage objects must go first, otherwise deleting the user fails
  for (let i = 0; i < 50; i++) {
    const { data: files, error: le } = await admin.storage.from("vault").list(user.id, { limit: 1000 })
    if (le) return json({ error: "Could not delete files" }, 500)
    if (!files || files.length === 0) break
    const { error: re } = await admin.storage
      .from("vault")
      .remove(files.map((f) => `${user.id}/${f.name}`))
    if (re) return json({ error: "Could not delete files" }, 500)
  }

  const { error: de } = await admin.auth.admin.deleteUser(user.id) // cascades all table rows
  if (de) return json({ error: "Could not delete account" }, 500)
  return json({ ok: true })
})
