import { expect, test, vi } from "vitest"
import { MB, roomError } from "@/lib/storage"

vi.mock("@/lib/supabase", () => ({ supabase: {} }))

test("uploads are checked against the space left", () => {
  const storage = { used: 40 * MB, limit: 50 * MB }
  expect(roomError(storage, 10 * MB)).toBe(null)
  expect(roomError(storage, 11 * MB)).toContain("10.0 MB left")
  expect(roomError({ used: 60 * MB, limit: 50 * MB }, 1)).toContain("0 B left")
  expect(roomError({ used: 900 * MB, limit: null }, 50 * MB)).toBe(null) // admin
  expect(roomError(null, 50 * MB)).toBe(null) // limits not switched on
})
