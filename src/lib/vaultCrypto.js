import { argon2id } from "hash-wasm"

export const VERSION = 1
export const KDF_DEFAULT = { memoryKiB: 65536, iterations: 3, parallelism: 1 }

const AAD_MASTER = "vaultx:vk:master"
const AAD_RECOVERY = "vaultx:vk:recovery"
const enc = new TextEncoder()

export const toB64 = (buf) => {
  const bytes = new Uint8Array(buf)
  let s = ""
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return btoa(s)
}
export const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

const aesKey = (raw) =>
  crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"])

// ---------- AES-GCM with versioned payload: v1.<iv>.<ciphertext> ----------
async function seal(key, bytes, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12)) // fresh nonce every time
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: enc.encode(aad) },
    key,
    bytes
  )
  return `v${VERSION}.${toB64(iv)}.${toB64(ct)}`
}

async function open(key, payload, aad) {
  const [v, iv, ct] = String(payload).split(".")
  if (v !== `v${VERSION}` || !iv || !ct) throw new Error("Unsupported or corrupted data")
  try {
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromB64(iv), additionalData: enc.encode(aad) },
      key,
      fromB64(ct)
    )
    return new Uint8Array(pt)
  } catch {
    throw new Error("Decryption failed")
  }
}

// ---------- Key derivation ----------
async function deriveKek(password, saltB64, kdf) {
  const raw = await argon2id({
    password: enc.encode(password.normalize("NFKC")),
    salt: fromB64(saltB64),
    parallelism: kdf.parallelism,
    iterations: kdf.iterations,
    memorySize: kdf.memoryKiB,
    hashLength: 32,
    outputType: "binary",
  })
  return aesKey(raw)
}

// ---------- Recovery code ----------
const formatRecovery = (bytes) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()
    .match(/.{8}/g).join("-")

function parseRecovery(code) {
  const hex = String(code).replace(/[^0-9a-fA-F]/g, "")
  if (hex.length !== 64) throw new Error("Invalid recovery code")
  return Uint8Array.from(hex.match(/.{2}/g).map((h) => parseInt(h, 16)))
}

// ---------- Vault lifecycle ----------
export async function createVault(password, kdf = KDF_DEFAULT) {
  const salt = toB64(crypto.getRandomValues(new Uint8Array(16)))
  const raw = crypto.getRandomValues(new Uint8Array(32))
  const recoveryRaw = crypto.getRandomValues(new Uint8Array(32))

  const kek = await deriveKek(password, salt, kdf)
  const record = {
    version: VERSION,
    kdf_params: kdf,
    kdf_salt: salt,
    wrapped_key: await seal(kek, raw, AAD_MASTER),
    recovery_wrapped_key: await seal(await aesKey(recoveryRaw), raw, AAD_RECOVERY),
  }
  const vaultKey = await aesKey(raw)
  const recoveryCode = formatRecovery(recoveryRaw)
  raw.fill(0)
  recoveryRaw.fill(0)
  return { record, vaultKey, recoveryCode }
}

async function unwrapWithPassword(record, password) {
  const kek = await deriveKek(password, record.kdf_salt, record.kdf_params)
  try {
    return await open(kek, record.wrapped_key, AAD_MASTER)
  } catch {
    throw new Error("Wrong master password")
  }
}

async function unwrapWithRecovery(record, code) {
  const recoveryRaw = parseRecovery(code)
  try {
    return await open(await aesKey(recoveryRaw), record.recovery_wrapped_key, AAD_RECOVERY)
  } catch {
    throw new Error("Wrong recovery code")
  } finally {
    recoveryRaw.fill(0)
  }
}

async function rewrap(record, raw, newPassword, kdf) {
  const salt = toB64(crypto.getRandomValues(new Uint8Array(16)))
  const kek = await deriveKek(newPassword, salt, kdf)
  const next = {
    version: VERSION,
    kdf_params: kdf,
    kdf_salt: salt,
    wrapped_key: await seal(kek, raw, AAD_MASTER),
    recovery_wrapped_key: record.recovery_wrapped_key,
  }
  const vaultKey = await aesKey(raw)
  raw.fill(0)
  return { record: next, vaultKey }
}

export async function unlockWithPassword(record, password) {
  const raw = await unwrapWithPassword(record, password)
  const key = await aesKey(raw)
  raw.fill(0)
  return key
}

export async function changePassword(record, oldPw, newPw, kdf = KDF_DEFAULT) {
  return rewrap(record, await unwrapWithPassword(record, oldPw), newPw, kdf)
}

export async function resetWithRecovery(record, code, newPw, kdf = KDF_DEFAULT) {
  return rewrap(record, await unwrapWithRecovery(record, code), newPw, kdf)
}

// ---------- Encrypt / decrypt values (used by later modules) ----------
export const encryptText = (key, text, aad = "") =>
  seal(key, enc.encode(text), aad)

export async function decryptText(key, payload, aad = "") {
  return new TextDecoder().decode(await open(key, payload, aad))
}