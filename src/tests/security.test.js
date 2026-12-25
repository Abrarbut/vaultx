import { beforeEach, describe, expect, it, vi } from "vitest"
import {
  decryptText, deriveKek, encryptText, fromB64, importKey, newKey, seal, toB64, unwrapOldKey,
} from "@/lib/vaultCrypto"
import { MAX_IDLE_MS, forgetUse, idleTooLong, markUsed } from "@/lib/session"

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 } // tests only
const PW = "Correct-Horse-9!"

/** An account as it looked when VaultX still had a master password. */
async function oldAccount() {
  const key = newKey(), raw = fromB64(key), salt = toB64(crypto.getRandomValues(new Uint8Array(16)))
  const recovery = crypto.getRandomValues(new Uint8Array(32))
  return {
    key,
    code: [...recovery].map((b) => b.toString(16).padStart(2, "0")).join("").match(/.{8}/g).join("-"),
    record: {
      kdf_params: FAST, kdf_salt: salt,
      wrapped_key: await seal(await deriveKek(PW, salt, FAST), raw, "vaultx:vk:master"),
      recovery_wrapped_key: await seal(await importKey(toB64(recovery)), raw, "vaultx:vk:recovery"),
    },
  }
}

describe("encryption", () => {
  it("round-trips unicode", async () => {
    const k = await importKey(newKey())
    expect(await decryptText(k, await encryptText(k, "pässwörd 🔐"))).toBe("pässwörd 🔐")
  })
  it("uses a unique nonce each time", async () => {
    const k = await importKey(newKey())
    expect(await encryptText(k, "same")).not.toBe(await encryptText(k, "same"))
  })
  it("rejects another account's key", async () => {
    const p = await encryptText(await importKey(newKey()), "secret")
    await expect(decryptText(await importKey(newKey()), p)).rejects.toThrow()
  })
  it("rejects tampered text, wrong context, unknown versions and garbage", async () => {
    const k = await importKey(newKey()), p = await encryptText(k, "secret", "credentials:1")
    const parts = p.split("."), ct = fromB64(parts[2])
    ct[0] ^= 1
    await expect(decryptText(k, [parts[0], parts[1], toB64(ct)].join("."), "credentials:1")).rejects.toThrow()
    await expect(decryptText(k, p, "credentials:2")).rejects.toThrow()
    await expect(decryptText(k, p.replace(/^v1/, "v2"), "credentials:1")).rejects.toThrow()
    await expect(decryptText(k, "nonsense")).rejects.toThrow()
  })
})

describe("items from the old master password", () => {
  it("come back with the password or the recovery code", async () => {
    const { key, code, record } = await oldAccount()
    expect(await unwrapOldKey(record, PW)).toBe(key)
    expect(await unwrapOldKey(record, code, true)).toBe(key)
  })
  it("stay closed for a wrong password, a wrong code or swapped records", async () => {
    const { record } = await oldAccount()
    await expect(unwrapOldKey(record, "wrong")).rejects.toThrow("Wrong master password")
    await expect(unwrapOldKey(record, "AAAAAAAA-".repeat(8), true)).rejects.toThrow("Wrong recovery code")
    await expect(unwrapOldKey(record, "short", true)).rejects.toThrow("Invalid recovery code")
    await expect(unwrapOldKey({ ...record, wrapped_key: record.recovery_wrapped_key }, PW)).rejects.toThrow()
  })
})

describe("signed out after 6 hours without use", () => {
  beforeEach(() => {
    const m = new Map()
    vi.stubGlobal("localStorage", { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) })
  })
  it("counts from the last use", () => {
    expect(idleTooLong()).toBe(false) // never recorded
    markUsed()
    expect(idleTooLong(Date.now() + MAX_IDLE_MS - 1000)).toBe(false)
    expect(idleTooLong(Date.now() + MAX_IDLE_MS + 1000)).toBe(true)
    forgetUse()
    expect(idleTooLong(Date.now() + MAX_IDLE_MS * 2)).toBe(false)
  })
})
