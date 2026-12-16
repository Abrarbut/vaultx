import { argon2id } from "hash-wasm"
import { fromB64, toB64 } from "@/lib/vaultCrypto"

const KDF = { memoryKiB: 65536, iterations: 3, parallelism: 1 }
const enc = new TextEncoder()
const AAD = enc.encode("vaultx:backup:v1")

async function deriveKey(password, salt, kdf) {
  const raw = await argon2id({
    password: enc.encode(password.normalize("NFKC")),
    salt,
    parallelism: kdf.parallelism,
    iterations: kdf.iterations,
    memorySize: kdf.memoryKiB,
    hashLength: 32,
    outputType: "binary",
  })
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"])
}

export async function encryptBackup(password, text) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt, KDF)
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: AAD },
    key,
    enc.encode(text)
  )
  return JSON.stringify({
    format: "vaultx-backup-enc",
    version: 1,
    kdf: KDF,
    salt: toB64(salt),
    iv: toB64(iv),
    data: toB64(ct),
  })
}

export const isEncryptedBackup = (text) => {
  try { return JSON.parse(text).format === "vaultx-backup-enc" } catch { return false }
}

export async function decryptBackup(password, fileText) {
  let env
  try { env = JSON.parse(fileText) } catch { throw new Error("Not a VaultX backup") }
  if (env.format !== "vaultx-backup-enc" || env.version !== 1)
    throw new Error("Unsupported backup format")
  const k = env.kdf
  // bound the parameters so a crafted file cannot exhaust memory
  if (!k || !(k.memoryKiB >= 1024 && k.memoryKiB <= 262144) ||
      !(k.iterations >= 1 && k.iterations <= 10) || !(k.parallelism >= 1 && k.parallelism <= 4))
    throw new Error("Invalid backup parameters")
  try {
    const key = await deriveKey(password, fromB64(env.salt), k)
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromB64(env.iv), additionalData: AAD },
      key,
      fromB64(env.data)
    )
    return new TextDecoder().decode(pt)
  } catch {
    throw new Error("Wrong backup password or corrupted file")
  }
}
