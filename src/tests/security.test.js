import { describe, it, expect, beforeAll, afterAll } from "vitest"
import { createClient } from "@supabase/supabase-js"
import { hashPassword, randomToken, sha256Hex } from "@/lib/crypto"

const env = import.meta.env
const URL = env.VITE_SUPABASE_URL
const KEY = env.VITE_SUPABASE_ANON_KEY
const mk = () => createClient(URL, KEY, { auth: { persistSession: false } })

const anon = mk()
const a = mk()
const b = mk()
let aId, docId, path

async function makeShare(opts = {}) {
  const token = randomToken()
  const { data, error } = await a
    .from("share_links")
    .insert({
      document_id: docId,
      token_hash: await sha256Hex(token),
      password_hash: opts.password ? await hashPassword(opts.password) : null,
      allow_download: true,
      expires_at: opts.expiresAt ?? new Date(Date.now() + 3600_000).toISOString(),
    })
    .select()
    .single()
  expect(error).toBeNull()
  return { token, id: data.id }
}

const access = async (token, password) => {
  const res = await fetch(`${URL}/functions/v1/share-access`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: KEY },
    body: JSON.stringify({ token, password }),
  })
  return { status: res.status, body: await res.json().catch(() => ({})) }
}

beforeAll(async () => {
  const ra = await a.auth.signInWithPassword({
    email: env.VITE_TEST_A_EMAIL, password: env.VITE_TEST_A_PASSWORD,
  })
  expect(ra.error).toBeNull()
  const rb = await b.auth.signInWithPassword({
    email: env.VITE_TEST_B_EMAIL, password: env.VITE_TEST_B_PASSWORD,
  })
  expect(rb.error).toBeNull()
  aId = ra.data.user.id

  path = `${aId}/${crypto.randomUUID()}-test.txt`
  const up = await a.storage.from("vault").upload(path, new Blob(["secret"]), {
    contentType: "text/plain",
  })
  expect(up.error).toBeNull()

  const ins = await a
    .from("documents")
    .insert({ name: "test.txt", storage_path: path, size_bytes: 6 })
    .select()
    .single()
  expect(ins.error).toBeNull()
  docId = ins.data.id
})

afterAll(async () => {
  await a.from("documents").delete().eq("id", docId) // cascades share_links
  await a.storage.from("vault").remove([path])
})

describe("unauthenticated access", () => {
  it("cannot read documents", async () => {
    const { data } = await anon.from("documents").select("*")
    expect(data ?? []).toHaveLength(0)
  })
  it("cannot sign a storage URL", async () => {
    const { error } = await anon.storage.from("vault").createSignedUrl(path, 60)
    expect(error).not.toBeNull()
  })
})

describe("cross-user denial (B vs A's data)", () => {
  it("cannot read A's documents", async () => {
    const { data } = await b.from("documents").select("*").eq("id", docId)
    expect(data).toHaveLength(0)
  })
  it("cannot update A's document", async () => {
    await b.from("documents").update({ name: "hacked" }).eq("id", docId)
    const { data } = await a.from("documents").select("name").eq("id", docId).single()
    expect(data.name).toBe("test.txt")
  })
  it("cannot delete A's document", async () => {
    await b.from("documents").delete().eq("id", docId)
    const { data } = await a.from("documents").select("id").eq("id", docId)
    expect(data).toHaveLength(1)
  })
  it("cannot insert a document owned by A", async () => {
    const { error } = await b
      .from("documents")
      .insert({ user_id: aId, name: "x", storage_path: `${aId}/x-${Date.now()}`, size_bytes: 1 })
    expect(error).not.toBeNull()
  })
  it("cannot sign or download A's file", async () => {
    const s = await b.storage.from("vault").createSignedUrl(path, 60)
    expect(s.error).not.toBeNull()
    const d = await b.storage.from("vault").download(path)
    expect(d.error).not.toBeNull()
  })
  it("cannot upload into A's storage folder", async () => {
    const { error } = await b.storage
      .from("vault")
      .upload(`${aId}/intruder-${Date.now()}.txt`, new Blob(["x"]))
    expect(error).not.toBeNull()
  })
  it("cannot read A's share links", async () => {
    await makeShare()
    const { data } = await b.from("share_links").select("*")
    expect(data).toHaveLength(0)
  })
  it("cannot create a share link for A's document", async () => {
    const { error } = await b.from("share_links").insert({
      document_id: docId,
      token_hash: await sha256Hex(randomToken()),
      expires_at: new Date(Date.now() + 3600_000).toISOString(),
    })
    expect(error).not.toBeNull()
  })
})

describe("share links", () => {
  it("active link works", async () => {
    const { token } = await makeShare()
    const r = await access(token)
    expect(r.status).toBe(200)
    expect(r.body.url).toBeTruthy()
  })
  it("expired link is rejected", async () => {
    const { token } = await makeShare({ expiresAt: new Date(Date.now() - 1000).toISOString() })
    expect((await access(token)).status).toBe(404)
  })
  it("revoked link is rejected", async () => {
    const { token, id } = await makeShare()
    await a.from("share_links").update({ revoked_at: new Date().toISOString() }).eq("id", id)
    expect((await access(token)).status).toBe(404)
  })
  it("password is enforced", async () => {
    const { token } = await makeShare({ password: "correct-horse" })
    expect((await access(token)).body.needsPassword).toBe(true)
    expect((await access(token, "wrong")).status).toBe(401)
    expect((await access(token, "correct-horse")).status).toBe(200)
  })
  it("garbage token is rejected", async () => {
    expect((await access("x".repeat(43))).status).toBe(404)
  })
})