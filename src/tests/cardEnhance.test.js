import { expect, test } from "vitest"
import { enhance } from "@/lib/cardEnhance"

const W = 200, H = 120

/** A dull card, 180 bright, with a dark printed bar in the middle and camera grain. */
function dull() {
  const data = new Uint8ClampedArray(W * H * 4)
  let seed = 7
  for (let i = 0; i < W * H; i++) {
    seed = (seed * 16807) % 2147483647
    const x = i % W, v = (x > 90 && x < 110 ? 60 : 180) + (seed / 2147483647 - 0.5) * 20
    data.set([v, v, v, 255], i * 4)
  }
  return { data, width: W, height: H }
}
const column = (img, from, to) => {
  const v = []
  for (let y = 10; y < H - 10; y++) for (let x = from; x < to; x++) v.push(img.data[(y * W + x) * 4])
  const mean = v.reduce((a, b) => a + b) / v.length
  return { mean, grain: Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / v.length) }
}

test("a dull card gets brighter with less grain, and print stays dark", () => {
  const before = dull(), after = dull()
  enhance(after)
  expect(column(after, 10, 80).mean).toBeGreaterThan(column(before, 10, 80).mean + 20)
  expect(column(after, 10, 80).grain).toBeLessThan(column(before, 10, 80).grain * 0.8)
  expect(column(after, 95, 105).mean).toBeLessThan(80)
})

test("a dark card is not washed out", () => {
  const card = { data: new Uint8ClampedArray(W * H * 4).fill(50), width: W, height: H }
  enhance(card)
  expect(card.data[0]).toBeLessThan(80)
})
