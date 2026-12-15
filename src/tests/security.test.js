import { describe, it, expect } from "vitest"
import {
  changePassword, createVault, decryptText, encryptText, fromB64, resetWithRecovery,
  toB64, unlockWithPassword,
} from "@/lib/vaultCrypto"

const FAST = { memoryKiB: 1024, iterations: 1, parallelism: 1 } // tests only
const PW = "Correct-Horse-9!"

const setup = () => createVault(PW, FAST)

describe("encryption", () => {
  it("round-trips unicode", async () => {
    const { vaultKey } = await setup()
    const p = await encryptText(vaultKey, "pässwörd 🔐")
    expect(await decryptText(vaultKey, p)).toBe("pässwörd 🔐")
  })
  it("uses a unique nonce each time", async () => {
    const { vaultKey } = await setup()
    const a = await encryptText(vaultKey, "same")
    const b = await encryptText(vaultKey, "same")
    expect(a).not.toBe(b)
  })
  it("rejects tampered ciphertext", async () => {
    const { vaultKey } = await setup()
    const parts = (await encryptText(vaultKey, "secret")).split(".")
    const ct = fromB64(parts[2]); ct[0] ^= 1
    parts[2] = toB64(ct)
    await expect(decryptText(vaultKey, parts.join("."))).rejects.toThrow()
  })
  it("rejects wrong context (AAD)", async () => {
    const { vaultKey } = await setup()
    const p = await encryptText(vaultKey, "secret", "credentials:1")
    await expect(decryptText(vaultKey, p, "credentials:2")).rejects.toThrow()
  })
  it("rejects unknown versions", async () => {
    const { vaultKey } = await setup()
    const p = (await encryptText(vaultKey, "x")).replace(/^v1/, "v2")
    await expect(decryptText(vaultKey, p)).rejects.toThrow()
  })
  it("rejects garbage", async () => {
    const { vaultKey } = await setup()
    await expect(decryptText(vaultKey, "nonsense")).rejects.toThrow()
  })
})

describe("unlock", () => {
  it("unlocks with the right password and decrypts old data", async () => {
    const { record, vaultKey } = await setup()
    const p = await encryptText(vaultKey, "hello")
    const key = await unlockWithPassword(record, PW)
    expect(await decryptText(key, p)).toBe("hello")
  })
  it("fails with the wrong password", async () => {
    const { record } = await setup()
    await expect(unlockWithPassword(record, "wrong")).rejects.toThrow("Wrong master password")
  })
  it("cannot swap wrapped keys", async () => {
    const { record } = await setup()
    const swapped = { ...record, wrapped_key: record.recovery_wrapped_key }
    await expect(unlockWithPassword(swapped, PW)).rejects.toThrow()
  })
})

describe("recovery and password change", () => {
  it("recovery code resets the password and keeps data readable", async () => {
    const { record, vaultKey, recoveryCode } = await setup()
    const p = await encryptText(vaultKey, "keep me")
    const res = await resetWithRecovery(record, recoveryCode, "New-Passw0rd-xyz!", FAST)
    expect(await decryptText(res.vaultKey, p)).toBe("keep me")
    await expect(unlockWithPassword(res.record, PW)).rejects.toThrow()
    await expect(unlockWithPassword(res.record, "New-Passw0rd-xyz!")).resolves.toBeTruthy()
  })
  it("rejects a wrong or malformed recovery code", async () => {
    const { record } = await setup()
    await expect(resetWithRecovery(record, "AAAAAAAA-".repeat(8), "x", FAST)).rejects.toThrow()
    await expect(resetWithRecovery(record, "short", "x", FAST)).rejects.toThrow()
  })
  it("change password requires the old password", async () => {
    const { record } = await setup()
    await expect(changePassword(record, "wrong", "New-Passw0rd-xyz!", FAST)).rejects.toThrow()
    const res = await changePassword(record, PW, "New-Passw0rd-xyz!", FAST)
    await expect(unlockWithPassword(res.record, "New-Passw0rd-xyz!")).resolves.toBeTruthy()
  })
})