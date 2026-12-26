import { expect, test } from "vitest"
import { generatePassword, isStrong } from "@/lib/password"

test("a password needs 8 characters with a letter, a number and a special character", () => {
  expect(isStrong("abcde1!x")).toBe(true) // no uppercase needed
  expect(isStrong("ABCDE1!X")).toBe(true) // no lowercase needed
  expect(isStrong("abcd1!x")).toBe(false) // 7 characters
  expect(isStrong("abcdefg!")).toBe(false) // no number
  expect(isStrong("abcdefg1")).toBe(false) // no special character
  expect(isStrong("1234567!")).toBe(false) // no letter
  expect(isStrong(generatePassword(16))).toBe(true)
})
