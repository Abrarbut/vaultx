// Admin only: open, warn about, or remove a user's file. Every action is written to admin_audit.
import { createClient } from "npm:@supabase/supabase-js@2"
import nodemailer from "npm:nodemailer@7"

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } })
const env = (k: string) => Deno.env.get(k) ?? ""
const SITE = env("SITE_URL_PUBLIC") || "https://myvaultx.pages.dev"

async function sendMail(to: string, subject: string, text: string) {
  const user = env("GMAIL_USER"), pass = env("GMAIL_APP_PASSWORD").replace(/\s/g, "")
  if (!user || !pass) return false
  try {
    const port = Number(env("MAIL_PORT") || 465)
    const mail = nodemailer.createTransport({
      host: env("MAIL_HOST") || "smtp.gmail.com", port, secure: port === 465,
      ...(env("MAIL_HOST") ? {} : { auth: { user, pass } }),
      connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    })
    await mail.sendMail({ from: { name: "VaultX", address: user }, to, subject, text })
    return true
  } catch (e) {
    console.error("mail failed:", (e as Error).message)
    return false
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors })
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405)

  const auth = req.headers.get("Authorization") ?? ""
  const service = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"))
  const { data: { user: me } } = await service.auth.getUser(auth.replace(/^Bearer\s+/i, ""))
  if (!me) return json({ error: "Unauthorized" }, 401)
  // The database decides who is admin, including the 2FA check.
  const caller = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), { global: { headers: { Authorization: auth } } })
  const { data: isAdmin } = await caller.rpc("is_admin")
  if (isAdmin !== true) return json({ error: "Not allowed" }, 403)

  let body: { action?: string; user_id?: string; document_id?: string; message?: string }
  try { body = await req.json() } catch { return json({ error: "Bad request" }, 400) }
  const { action } = body
  if (!["preview", "warning", "delete"].includes(action ?? "")) return json({ error: "Bad request" }, 400)

  let doc = null
  if (body.document_id) {
    const { data } = await service.from("documents").select("id, user_id, name, storage_path").eq("id", body.document_id).maybeSingle()
    if (!data || !data.storage_path.startsWith(`${data.user_id}/`)) return json({ error: "File not found" }, 404)
    doc = data
  } else if (action !== "warning") return json({ error: "Bad request" }, 400)

  const { data: found } = await service.auth.admin.getUserById(doc?.user_id ?? body.user_id ?? "")
  const target = found?.user
  if (!target) return json({ error: "User not found" }, 404)
  const { data: accepted } = await service.from("notice_acceptance").select("user_id").eq("user_id", target.id).maybeSingle()
  const shownName = doc ? (accepted ? doc.name : "(name hidden)") : null
  const audit = () => service.from("admin_audit").insert({
    admin_id: me.id, user_email: target.email, action, file_name: shownName,
  })

  if (action === "preview") {
    if (!accepted) return json({ error: "This user has not accepted the notice yet" }, 403)
    const { error: logError } = await audit() // no log, no preview
    if (logError) return json({ error: "Could not write the log" }, 500)
    const { data, error } = await service.storage.from("vault").createSignedUrl(doc!.storage_path, 300)
    if (error) return json({ error: "Could not open the file" }, 500)
    return json({ url: data.signedUrl })
  }

  const message = String(body.message ?? "").trim().slice(0, 2000)
  if (!message) return json({ error: "Write a message to the user" }, 400)
  if (action === "delete") {
    const { error: logError } = await audit()
    if (logError) return json({ error: "Could not write the log" }, 500)
    const { error } = await service.storage.from("vault").remove([doc!.storage_path])
    if (error) return json({ error: "Could not delete the file" }, 500)
    const { error: rowError } = await service.from("documents").delete().eq("id", doc!.id)
    if (rowError) return json({ error: "Could not delete the file record" }, 500)
  } else await audit()

  const removed = action === "delete"
  const { data: saved, error: saveError } = await service.from("admin_warnings").insert({
    user_id: target.id, document_id: doc?.id ?? null, file_name: doc?.name ?? null,
    kind: removed ? "removed" : "warning", message,
  }).select("id").single()

  const about = doc ? `File: ${doc.name}\n\n` : ""
  const emailed = !!target.email && await sendMail(
    target.email,
    removed ? "VaultX: a file was removed from your account" : "VaultX: a warning about your account",
    `Hello,\n\n${message}\n\n${about}You can sign in at ${SITE}\n\nVaultX`,
  )
  if (emailed && saved) await service.from("admin_warnings").update({ email_sent: true }).eq("id", saved.id)
  return json({ ok: true, emailed, shown: !saveError })
})
