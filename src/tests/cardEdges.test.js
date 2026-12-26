import { expect, test } from "vitest"
import { findQuad } from "@/lib/cardEdges"

const W = 480, H = 270, LEAST = { tall: 0.08, wide: 0.08 }

/** A pale wall with a card of the given size, turned by `angle`, and a dark photo printed on it. */
function scene(cardW, cardH, angle, card = 222) {
  const data = new Uint8ClampedArray(W * H * 4), c = Math.cos(angle), s = Math.sin(angle)
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = x - W / 2, dy = y - H / 2, u = dx * c + dy * s, v = dy * c - dx * s
      const onCard = Math.abs(u) < cardW / 2 && Math.abs(v) < cardH / 2
      const onFace = Math.abs(u) < cardW / 4 && Math.abs(v) < cardH / 5
      const value = onFace ? 90 : onCard ? card : 180
      data.set([value, value, value, 255], (y * W + x) * 4)
    }
  return { data, width: W, height: H }
}
const area = (q) => Math.abs(q.reduce((t, [x, y], i) => t + x * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * y, 0) / 2)

test.each([[126, 200, 0], [126, 200, 0.06], [230, 145, -0.05]])("finds a %i by %i card turned by %f", (w, h, angle) => {
  const card = findQuad(scene(w, h, angle), LEAST)
  expect(card.tall).toBe(h > w)
  expect(Math.abs(area(card.corners) / (w * h) - 1)).toBeLessThan(0.05)
})

test("finds nothing on an empty wall", () => {
  expect(findQuad(scene(0, 0, 0), LEAST)).toBe(null)
})
