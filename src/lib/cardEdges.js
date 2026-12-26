// Finds the four straight sides of a card, even when it is held in a hand or lies on a similar colour.
const RATIO = 85.6 / 54
const STEP = 12 // a brightness step this big counts as a full edge
const SLOPES = Array.from({ length: 25 }, (_, i) => Math.tan(((i - 12) * Math.PI) / 180))
const LINES = 26
const RIM = 6 // the border of the photo itself is not a card edge

/** Strongest colour change at every pixel, after a light blur against camera noise. */
function gradients({ data, width: w, height: h }) {
  const gx = new Float32Array(w * h), gy = new Float32Array(w * h), soft = new Float32Array(w * h)
  for (let ch = 0; ch < 3; ch++) {
    const at = (x, y) => data[(y * w + x) * 4 + ch]
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        let sum = 0
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) sum += at(x + i, y + j)
        soft[y * w + x] = sum / 9
      }
    for (let y = RIM; y < h - RIM; y++)
      for (let x = RIM; x < w - RIM; x++) {
        const p = y * w + x, a = soft[p + 1] - soft[p - 1], b = soft[p + w] - soft[p - w]
        if (a * a + b * b > gx[p] * gx[p] + gy[p] * gy[p]) { gx[p] = a; gy[p] = b }
      }
  }
  return { gx, gy, w, h }
}

/** The clearest lines that run roughly down (or across) the photo: position = at + slope * distance from the middle. */
function lines({ gx, gy, w, h }, down) {
  const size = down ? w : h, other = down ? h : w, votes = SLOPES.map(() => new Float32Array(size))
  for (let y = RIM; y < h - RIM; y++)
    for (let x = RIM; x < w - RIM; x++) {
      const p = y * w + x, g = Math.abs(down ? gx[p] : gy[p]), side = Math.abs(down ? gy[p] : gx[p])
      if (g < STEP * 0.3 || side > g) continue
      const v = Math.min(1, g / STEP), pos = down ? x : y, along = (down ? y : x) - other / 2
      SLOPES.forEach((s, i) => {
        const at = Math.round(pos - s * along)
        if (at >= 0 && at < size) votes[i][at] += v
      })
    }
  const all = []
  votes.forEach((row, i) => row.forEach((v, at) => { if (v > other * 0.08) all.push({ v, at, i }) }))
  all.sort((a, b) => b.v - a.v)
  const kept = []
  for (const l of all) {
    if (kept.length === LINES) break
    if (!kept.some((k) => Math.abs(k.at - l.at) < 4 && Math.abs(k.i - l.i) < 4)) kept.push({ ...l, slope: SLOPES[l.i] })
  }
  return kept.sort((a, b) => a.at - b.at)
}

/** How much of the line from a to b lies on a real edge, 0 to 1. */
function support({ gx, gy, w, h }, a, b, from = 0.07, to = 0.93, count = 40) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len
  let sum = 0
  for (let i = 0; i < count; i++) {
    const t = from + ((to - from) * i) / (count - 1)
    let best = 0
    for (let o = -1; o <= 1; o++) {
      const x = Math.round(a[0] + dx * t + nx * o), y = Math.round(a[1] + dy * t + ny * o)
      if (x < 0 || y < 0 || x >= w || y >= h) continue
      best = Math.max(best, Math.abs(gx[y * w + x] * nx + gy[y * w + x] * ny))
    }
    sum += Math.min(1, best / STEP)
  }
  return sum / count
}

/**
 * Corners of the card (top left, top right, bottom right, bottom left) in a small picture, or null.
 * `least` is the smallest part of the picture an upright (`tall`) or sideways (`wide`) card may cover.
 * `inside` is a box its middle must be in.
 */
export function findQuad(image, least, inside = null) {
  const g = gradients(image), { w, h } = g, downs = lines(g, true), acrosses = lines(g, false)
  const meet = (d, a) => { // x = d.at + d.slope * (y - h/2), y = a.at + a.slope * (x - w/2)
    const y = (a.at + a.slope * (d.at - (d.slope * h) / 2 - w / 2)) / (1 - a.slope * d.slope)
    return [d.at + d.slope * (y - h / 2), y]
  }
  const pairs = (list) => list.flatMap((a, i) => list.slice(i + 1)
    .filter((b) => Math.abs(a.slope - b.slope) < 0.11 && b.at - a.at > 20).map((b) => [a, b]))
  const across = pairs(acrosses)
  let best = null
  for (const [l, r] of pairs(downs))
    for (const [t, b] of across) {
      if (Math.abs((l.slope + r.slope + t.slope + b.slope) / 2) > 0.11) continue // corners must be square
      const q = [meet(l, t), meet(r, t), meet(r, b), meet(l, b)]
      const dist = (i, j) => Math.hypot(q[i][0] - q[j][0], q[i][1] - q[j][1])
      const wide = (dist(0, 1) + dist(3, 2)) / 2, high = (dist(0, 3) + dist(1, 2)) / 2
      const ratio = Math.max(wide, high) / Math.min(wide, high), off = Math.abs(Math.log(ratio / RATIO))
      const share = (wide * high) / (w * h)
      if (off > 0.2 || share < (high > wide ? least.tall : least.wide)) continue
      if (q.some(([x, y]) => x < -3 || y < -3 || x > w + 3 || y > h + 3)) continue
      const mx = (q[0][0] + q[2][0]) / 2, my = (q[0][1] + q[2][1]) / 2
      if (inside && (mx < inside.x || my < inside.y || mx > inside.x + inside.w || my > inside.y + inside.h)) continue
      const sides = [0, 1, 2, 3].map((i) => support(g, q[i], q[(i + 1) % 4]))
      const low = Math.min(...sides), mean = sides.reduce((x, y) => x + y) / 4
      if (low < 0.5 || mean < 0.72) continue
      // A side that carries on past the corner belongs to something bigger than this shape.
      let past = 0
      for (let i = 0; i < 4; i++) {
        const a = q[i], c = q[(i + 1) % 4]
        past += support(g, a, c, -0.14, -0.04, 8) + support(g, a, c, 1.04, 1.14, 8)
      }
      const score = mean + low * 0.5 - off * 1.2 + Math.sqrt(share) * 0.5 - (past / 8) * 0.6
      if (!best || score > best.score) best = { score, corners: q, ratio, tall: high > wide }
    }
  return best
}

/** Reads the picture between four corners as a flat, straight rectangle. */
export function flatten(image, q, W, H) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3
  const den = dx1 * dy2 - dx2 * dy1, g = (sx * dy2 - dx2 * sy) / den, k = (dx1 * sy - sx * dy1) / den
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3
  const { data, width: w, height: h } = image, out = new Uint8ClampedArray(W * H * 4)
  for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
      const u = (X + 0.5) / W, v = (Y + 0.5) / H, z = g * u + k * v + 1
      const x = Math.min(w - 1.001, Math.max(0, (a * u + b * v + x0) / z - 0.5))
      const y = Math.min(h - 1.001, Math.max(0, (d * u + e * v + y0) / z - 0.5))
      const ix = x | 0, iy = y | 0, fx = x - ix, fy = y - iy, p = (iy * w + ix) * 4, o = (Y * W + X) * 4
      for (let c = 0; c < 3; c++)
        out[o + c] = (data[p + c] * (1 - fx) + data[p + 4 + c] * fx) * (1 - fy)
          + (data[p + w * 4 + c] * (1 - fx) + data[p + w * 4 + 4 + c] * fx) * fy
      out[o + 3] = 255
    }
  return out
}
