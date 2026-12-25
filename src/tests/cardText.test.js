import { describe, expect, it } from "vitest"
import { parseCard, validNumber } from "@/lib/cardText"

// Public test numbers only.
const VISA = "4242424242424242", MC = "5555555555554444", AMEX = "378282246310005"
const word = (text, x, y, w = 80, h = 30) => ({ text, confidence: 90, bbox: { x0: x, x1: x + w, y0: y, y1: y + h } })
const reading = (text, words = []) => ({ text, words })

describe("card text", () => {
  it("accepts only real lengths that pass the checksum", () => {
    expect([VISA, MC, AMEX].every(validNumber)).toBe(true)
    expect(validNumber("4242424242424241")).toBe(false)
    expect(validNumber(VISA.slice(0, 14))).toBe(false)
    expect(validNumber("")).toBe(false)
  })
  it("reads a normal card", () => {
    const r = reading("Meezan Bank\nVISA debit\n4242 4242 4242 4242\nVALID FROM 01/24 VALID THRU 10/31")
    expect(parseCard([r, r])).toEqual({ number: VISA, bank: "Meezan Bank", type: "debit", expiry: { month: 10, year: 2031 } })
  })
  it("leaves out an expiry date that only one reading saw", () => {
    expect(parseCard([reading("THRU 10/31"), reading("THRU 10/37")]).expiry).toBe(null)
  })
  it("leaves out a number that fails the checksum", () => {
    expect(parseCard([reading("4242 4242 4242 4241")]).number).toBe("")
  })
  it("joins groups printed below each other, with a lookalike letter", () => {
    const words = [word("5555", 100, 100), word("[5555", 95, 200), word("555S", 100, 300), word("A444", 100, 400)]
    expect(parseCard([reading("", words)]).number).toBe(MC)
  })
})
