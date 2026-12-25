// People stay signed in while they use VaultX, and for 6 hours after they stop.
const KEY = "vaultx_last_used"
export const MAX_IDLE_MS = 6 * 60 * 60 * 1000

export function markUsed() {
  try { localStorage.setItem(KEY, String(Date.now())) } catch { /* ignore */ }
}
export function forgetUse() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
}
export function idleTooLong(now = Date.now()) {
  try {
    const last = Number(localStorage.getItem(KEY))
    return last > 0 && now - last > MAX_IDLE_MS
  } catch { return false }
}
