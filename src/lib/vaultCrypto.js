import { argon2id } from "hash-wasm"

export const VERSION = 1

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

// ---------- Account key ----------
export const newKey = () => toB64(crypto.getRandomValues(new Uint8Array(32)))
export const importKey = (b64) => aesKey(fromB64(b64))

// ---------- AES-GCM with versioned payload: v1.<iv>.<ciphertext> ----------
export async function seal(key, bytes, aad) {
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

export const encryptText = (key, text, aad = "") => seal(key, enc.encode(text), aad)

export async function decryptText(key, payload, aad = "") {
  return new TextDecoder().decode(await open(key, payload, aad))
}

// ---------- Items saved with the former master password ----------
export async function deriveKek(password, saltB64, kdf) {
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

function parseRecovery(code) {
  const hex = String(code).replace(/[^0-9a-fA-F]/g, "")
  if (hex.length !== 64) throw new Error("Invalid recovery code")
  return Uint8Array.from(hex.match(/.{2}/g).map((h) => parseInt(h, 16)))
}

/** Returns the old key from the old master password, or from the recovery code. */
export async function unwrapOldKey(record, secret, isRecovery = false) {
  const kek = isRecovery ? await aesKey(parseRecovery(secret)) : await deriveKek(secret, record.kdf_salt, record.kdf_params)
  try {
    return toB64(await open(kek, isRecovery ? record.recovery_wrapped_key : record.wrapped_key, isRecovery ? AAD_RECOVERY : AAD_MASTER))
  } catch {
    throw new Error(isRecovery ? "Wrong recovery code" : "Wrong master password")
  }
}
