import { Zip, ZipPassThrough, strFromU8, strToU8, unzipSync } from "fflate"
import { supabase } from "@/lib/supabase"
import { getAccountKeys, getOldRecord } from "@/lib/vault"
import { decryptText, importKey } from "@/lib/vaultCrypto"
import { decryptBackup, encryptBackup, isEncryptedBackup } from "@/lib/backupCrypto"

const BUCKET = "vault"
const MAX_FILE = 50 * 1024 * 1024
const TABLES = ["folders", "tags", "credentials", "developer_secrets", "payment_cards", "secure_notes"]
const AAD = {
  credentials: (id) => `credentials:${id}`,
  developer_secrets: (id) => `secrets:${id}`,
  payment_cards: (id) => `cards:${id}`,
  secure_notes: (id) => `notes:${id}`,
}
const stamp = () => new Date().toISOString().slice(0, 10)
const safeName = (n) => n.replace(/[^a-zA-Z0-9._-]/g, "_")
const chunk = (a, n = 200) =>
  Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n))

async function fetchAll(table, order = ["id"]) {
  const out = []
  for (let from = 0; ; from += 1000) {
    let q = supabase.from(table).select("*")
    for (const o of order) q = q.order(o)
    const { data, error } = await q.range(from, from + 999)
    if (error) throw new Error(`${table}: ${error.message}`)
    out.push(...data)
    if (data.length < 1000) break
  }
  return out
}

async function logBackup(kind, encrypted, counts, size) {
  try {
    await supabase.from("backup_metadata").insert({
      kind, encrypted, item_counts: counts, size_bytes: size,
    })
  } catch { /* logging must never block a backup */ }
}

export async function listBackups() {
  const { data, error } = await supabase
    .from("backup_metadata").select("*").order("created_at", { ascending: false }).limit(10)
  if (error) throw error
  return data
}

// ---------- Data backup (encrypted with a backup password) ----------
export async function createDataBackup(password) {
  const [keys, vs] = await Promise.all([getAccountKeys(), getOldRecord()])
  const data = {
    app: "vaultx", format: 1, created_at: new Date().toISOString(),
    keys, vault_settings: vs, tables: {},
  }
  for (const t of TABLES) data.tables[t] = await fetchAll(t)
  const text = await encryptBackup(password, JSON.stringify(data))
  const blob = new Blob([text], { type: "application/json" })
  const counts = Object.fromEntries(TABLES.map((t) => [t, data.tables[t].length]))
  await logBackup("data", true, counts, blob.size)
  return { blob, name: `vaultx-data-${stamp()}.vaultx` }
}

export async function parseDataBackup(fileText, password) {
  if (!isEncryptedBackup(fileText)) throw new Error("Not an encrypted VaultX data backup")
  const data = JSON.parse(await decryptBackup(password, fileText))
  if (data.app !== "vaultx" || data.format !== 1 || typeof data.tables !== "object" || !data.tables)
    throw new Error("Invalid backup")
  for (const t of TABLES) {
    data.tables[t] ??= []
    if (!Array.isArray(data.tables[t])) throw new Error(`Invalid backup table: ${t}`)
  }
  return data
}

/** Opens an item with this account's key, or with the key stored inside the backup. */
async function opener(vault, data) {
  const keys = await Promise.all([data.keys?.key, data.keys?.old_key].filter(Boolean).map(importKey))
  return async (payload, aad) => {
    try { return { text: await vault.decrypt(payload, aad), current: true } } catch { /* not from this account */ }
    for (const k of keys) {
      try { return { text: await decryptText(k, payload, aad), current: false } } catch { /* try the next key */ }
    }
    return null
  }
}

// Restore test: proves every encrypted item can still be opened
export async function verifyDecryption(vault, data) {
  const open = await opener(vault, data)
  const r = { checked: 0, failed: 0 }
  for (const [t, aad] of Object.entries(AAD))
    for (const row of data.tables[t]) {
      r.checked++
      if (!(await open(row.payload, aad(row.id)))) r.failed++
    }
  return r
}

function parentsFirst(rows) {
  const byId = new Map(rows.map((r) => [r.id, r]))
  const seen = new Set()
  const out = []
  const visit = (r) => {
    if (seen.has(r.id)) return
    seen.add(r.id)
    if (r.parent_id && byId.has(r.parent_id)) visit(byId.get(r.parent_id))
    out.push({ ...r, parent_id: byId.has(r.parent_id) ? r.parent_id : null })
  }
  rows.forEach(visit)
  return out
}

async function insertRows(table, rows, userId, onConflict = "id") {
  let added = 0
  for (const part of chunk(rows)) {
    const { data, error } = await supabase
      .from(table)
      .upsert(part.map((r) => ({ ...r, user_id: userId })), { onConflict, ignoreDuplicates: true })
      .select("id")
    if (error) throw new Error(`${table}: ${error.message}`)
    added += data.length
  }
  return { added, skipped: rows.length - added }
}

// Never overwrites existing rows. user_id is always forced to the signed-in user.
export async function restoreData(data, { userId, vault }) {
  const out = {}
  let unreadable = 0
  let needsOldPassword = false
  // A backup made before master passwords were removed: keep its record so the old password still opens it.
  if (!data.keys && data.vault_settings && !(await getOldRecord())) {
    const { error } = await supabase.from("vault_settings").insert({ ...data.vault_settings, user_id: userId })
    if (error) throw new Error(`vault_settings: ${error.message}`)
    needsOldPassword = true
  }
  out.folders = await insertRows("folders", parentsFirst(data.tables.folders), userId)
  out.tags = await insertRows("tags", data.tables.tags, userId, "user_id,name")
  const open = await opener(vault, data)
  for (const [t, aad] of Object.entries(AAD)) {
    const rows = []
    for (const row of data.tables[t]) {
      const item = await open(row.payload, aad(row.id))
      if (item?.current) rows.push(row)
      else if (item) rows.push({ ...row, payload: await vault.encrypt(item.text, aad(row.id)) })
      else if (needsOldPassword) rows.push(row)
      else unreadable++
    }
    out[t] = await insertRows(t, rows, userId)
  }
  return { tables: out, unreadable, needsOldPassword }
}

// ---------- Files backup (zip) ----------
export async function createFilesBackup(onProgress) {
  const docs = await fetchAll("documents")
  const docTags = await fetchAll("document_tags", ["document_id", "tag_id"])
  const chunks = []
  let failure = null
  const zip = new Zip((err, c) => { if (err) failure = err; else chunks.push(c) })
  const add = (name, bytes) => {
    const f = new ZipPassThrough(name)
    zip.add(f)
    f.push(bytes, true)
  }
  for (let i = 0; i < docs.length; i++) {
    onProgress?.(i, docs.length)
    const { data, error } = await supabase.storage.from(BUCKET).download(docs[i].storage_path)
    if (error) throw new Error(`Could not read "${docs[i].name}": ${error.message}`)
    add(`files/${docs[i].id}`, new Uint8Array(await data.arrayBuffer()))
  }
  add("manifest.json", strToU8(JSON.stringify({
    app: "vaultx", format: 1, kind: "files", created_at: new Date().toISOString(),
    documents: docs, document_tags: docTags,
  })))
  zip.end()
  if (failure) throw failure
  const blob = new Blob(chunks, { type: "application/zip" })
  await logBackup("files", false, { documents: docs.length }, blob.size)
  return { blob, name: `vaultx-files-${stamp()}.zip` }
}

function readZip(buf) {
  let entries
  try { entries = unzipSync(new Uint8Array(buf)) } catch { throw new Error("Not a valid zip file") }
  if (!entries["manifest.json"]) throw new Error("manifest.json is missing")
  const m = JSON.parse(strFromU8(entries["manifest.json"]))
  if (m.app !== "vaultx" || m.kind !== "files" || !Array.isArray(m.documents))
    throw new Error("Not a VaultX files backup")
  return { entries, m }
}

export function inspectFiles(buf) {
  const { entries, m } = readZip(buf)
  let missing = 0
  let badSize = 0
  for (const d of m.documents) {
    const b = entries[`files/${d.id}`]
    if (!b) missing++
    else if (b.length !== d.size_bytes) badSize++
  }
  return [
    `Created: ${new Date(m.created_at).toLocaleString()}`,
    `Files listed: ${m.documents.length}`,
    missing || badSize
      ? `FAILED: ${missing} missing, ${badSize} with wrong size`
      : "OK: every file is present and its size matches",
  ]
}

export async function restoreFiles(buf, userId, onProgress) {
  const { entries, m } = readZip(buf)
  const { data: have } = await supabase.from("documents").select("id")
  const { data: fo } = await supabase.from("folders").select("id")
  const haveIds = new Set((have ?? []).map((x) => x.id))
  const folderIds = new Set((fo ?? []).map((x) => x.id))
  const restoredIds = new Set()
  const r = { restored: 0, skipped: 0, failed: [] }

  for (let i = 0; i < m.documents.length; i++) {
    const d = m.documents[i]
    onProgress?.(i, m.documents.length)
    if (haveIds.has(d.id)) { r.skipped++; continue }
    const bytes = entries[`files/${d.id}`]
    if (!bytes || bytes.length === 0 || bytes.length > MAX_FILE) { r.failed.push(d.name); continue }
    const path = `${userId}/${crypto.randomUUID()}-${safeName(String(d.name))}`
    const up = await supabase.storage.from(BUCKET).upload(path, bytes, {
      contentType: d.mime_type || "application/octet-stream",
    })
    if (up.error) { r.failed.push(d.name); continue }
    const { error } = await supabase.from("documents").insert({
      id: d.id, user_id: userId,
      folder_id: folderIds.has(d.folder_id) ? d.folder_id : null,
      name: d.name, description: d.description ?? null, storage_path: path,
      mime_type: d.mime_type ?? null, size_bytes: bytes.length, is_favorite: !!d.is_favorite,
    })
    if (error) {
      await supabase.storage.from(BUCKET).remove([path])
      r.failed.push(d.name)
      continue
    }
    restoredIds.add(d.id)
    r.restored++
  }

  const { data: tg } = await supabase.from("tags").select("id")
  const tagIds = new Set((tg ?? []).map((x) => x.id))
  const links = (m.document_tags ?? [])
    .filter((l) => restoredIds.has(l.document_id) && tagIds.has(l.tag_id))
    .map((l) => ({ document_id: l.document_id, tag_id: l.tag_id }))
  for (const part of chunk(links))
    await supabase.from("document_tags")
      .upsert(part, { onConflict: "document_id,tag_id", ignoreDuplicates: true })
  return r
}
