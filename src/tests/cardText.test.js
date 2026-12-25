import { describe, expect, it } from "vitest"
import { parseCard, settleNames, validNumber } from "@/lib/cardText"

// Public test numbers only.
const VISA = "4242424242424242", MC = "5555555555554444", AMEX = "378282246310005"
const word = (text, x, y, w = 80, h = 30) => ({ text, confidence: 90, bbox: { x0: x, x1: x + w, y0: y, y1: y + h } })
const reading = (text, words = []) => ({ text, words, lines: text.split("\n").map((t) => ({ text: t, confidence: 90 })) })

describe("card text", () => {
  it("accepts only real lengths that pass the checksum", () => {
    expect([VISA, MC, AMEX].every(validNumber)).toBe(true)
    expect(validNumber("4242424242424241")).toBe(false)
    expect(validNumber(VISA.slice(0, 14))).toBe(false)
    expect(validNumber("")).toBe(false)
  })
  it("reads a normal card", () => {
    const c = parseCard([reading("Meezan Bank\nVISA debit\n4242 4242 4242 4242\nVALID FROM 01/24 VALID THRU 10/31\nJANE SAMPLE")])
    expect(c).toMatchObject({ number: VISA, network: "visa", bank: "Meezan Bank", type: "debit", name: "JANE SAMPLE" })
    expect(c.expiry).toEqual({ month: 10, year: 2031 })
  })
  it("joins groups printed below each other, with a lookalike letter", () => {
    const words = [word("5555", 100, 100), word("[5555", 95, 200), word("555S", 100, 300), word("A444", 100, 400)]
    expect(parseCard([reading("", words)]).number).toBe(MC)
  })
  it("finds the CVV by its label and ignores phone numbers", () => {
    const words = [word("CVC", 500, 300), word("123", 500, 340), word("111", 100, 20, 40), word("555", 150, 20, 40)]
    expect(parseCard([reading(`${MC}\n`, words)]).cvv).toBe("123")
  })
  it("tells an ID card from a payment card", () => {
    const id = parseCard([reading("NATIONAL UNIVERSITY\nHOSTEL\nCNIC: 00000-0000000-0\nBlood Group: B+")])
    expect(id.id).toBeGreaterThan(id.payment)
    const pay = parseCard([reading("Digital Student Card\nVISA Debit\nMeezan Bank")])
    expect(pay.payment).toBeGreaterThan(pay.id)
  })
  it("fixes a one-letter slip but never invents a name", () => {
    const cards = [
      { name: "JANE SAMPLE", nameScore: 95, text: "JANE SAMPLE" }, { name: "JANE SAMPIE", nameScore: 70, text: "JANE SAMPIE" },
      { name: "", nameScore: 0, text: "x JANE SAMPLF y" }, { name: "", nameScore: 0, text: "nothing here" },
    ]
    settleNames(cards)
    expect(cards.map((c) => c.name)).toEqual(["JANE SAMPLE", "JANE SAMPLE", "JANE SAMPLE", ""])
  })
})
