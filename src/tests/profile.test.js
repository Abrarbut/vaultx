import { expect, test, vi } from "vitest"
import { centreSquare, hasDetails } from "@/lib/profile"

vi.mock("@/lib/supabase", () => ({ supabase: {} }))

test("photos are cropped to the centre", () => {
  expect(centreSquare(400, 200)).toEqual({ x: 100, y: 0, side: 200 })
  expect(centreSquare(200, 500)).toEqual({ x: 0, y: 150, side: 200 })
})

test("photo and details stay hidden until the database has them", () => {
  expect(hasDetails(null)).toBe(false)
  expect(hasDetails({ display_name: "A" })).toBe(false)
  expect(hasDetails({ display_name: "A", avatar: null })).toBe(true)
})
