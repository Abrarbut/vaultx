import { describe, expect, it } from "vitest"
import { detectNetwork, validNumber } from "@/lib/cardText"

// Public test numbers only.
const VISA = "4242424242424242", MC = "5555555555554444", AMEX = "378282246310005"

describe("card number", () => {
  it("accepts only real lengths that pass the checksum", () => {
    expect([VISA, MC, AMEX].every(validNumber)).toBe(true)
    expect(validNumber("4242424242424241")).toBe(false)
    expect(validNumber(VISA.slice(0, 14))).toBe(false)
    expect(validNumber("")).toBe(false)
  })
  it("knows the network", () => {
    expect([VISA, MC, AMEX].map(detectNetwork)).toEqual(["visa", "mastercard", "amex"])
  })
})
