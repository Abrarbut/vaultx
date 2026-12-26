// Finds cards in a photo and straightens them. Runs entirely in the browser.
import { findQuad, flatten } from "@/lib/cardEdges"
import { enhance } from "@/lib/cardEnhance"

const WORK = 480
export const CARD_W = 1280
const SHARPEST = 2000 // longest side of a saved card, in pixels
export const CARD_H = 807 // ID-1 card ratio, 85.6 x 54 mm

/** Where the card-shaped frame is over the camera picture, as parts of its width and height. */
export function cameraFrame(width, height, tall) {
  const ratio = tall ? CARD_H / CARD_W : CARD_W / CARD_H
  const w = Math.min(width * 0.86, height * 0.84 * ratio) / width, h = (w * width) / ratio / height
  return { x: (1 - w) / 2, y: (1 - h) / 2, w, h }
}

export function makeCanvas(w, h) {
  const c = document.createElement("canvas")
  c.width = Math.round(w)
  c.height = Math.round(h)
  return c
}

export async function toCanvas(source, max = 3840) {
  const bmp = await createImageBitmap(source, { imageOrientation: "from-image" })
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = makeCanvas(bmp.width * k, bmp.height * k)
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c
}

export function rotate(src, quarterTurns) {
  const q = ((quarterTurns % 4) + 4) % 4
  if (q === 0) return src
  const c = q % 2 ? makeCanvas(src.height, src.width) : makeCanvas(src.width, src.height)
  const x = c.getContext("2d")
  x.translate(c.width / 2, c.height / 2)
  x.rotate((q * Math.PI) / 2)
  x.drawImage(src, -src.width / 2, -src.height / 2)
  return c
}

const median = (a) => a.sort((x, y) => x - y)[a.length >> 1]

function otsu(values) {
  const max = values.reduce((m, v) => Math.max(m, v), 1e-6)
  const h = new Float64Array(256)
  for (const v of values) h[Math.min(255, Math.floor((v / max) * 255))]++
  let total = 0
  for (let i = 0; i < 256; i++) total += i * h[i]
  let w = 0, sum = 0, best = 0, at = 0
  for (let i = 0; i < 256; i++) {
    w += h[i]
    if (!w || w === values.length) continue
    sum += i * h[i]
    const d = sum / w - (total - sum) / (values.length - w)
    const score = w * (values.length - w) * d * d
    if (score > best) { best = score; at = i }
  }
  return ((at + 1) / 255) * max
}

// How different each pixel is from the surface the cards lie on.
function distances(data, w, h, mode) {
  const f = mode === "color"
    ? (i) => { const r = data[i], g = data[i + 1], b = data[i + 2], s = r + g + b + 40; return [(r - g) / s, (b - g) / s] }
    : (i) => [(data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11) / 255, 0]
  const e0 = [], e1 = [], m = Math.round(Math.min(w, h) * 0.04)
  for (let y = 0; y < h; y += 2)
    for (let x = 0; x < w; x += 2)
      if (x < m || y < m || x >= w - m || y >= h - m) {
        const v = f((y * w + x) * 4)
        e0.push(v[0]); e1.push(v[1])
      }
  const b0 = median(e0), b1 = median(e1)
  const out = new Float32Array(w * h)
  for (let i = 0; i < out.length; i++) {
    const v = f(i * 4)
    out[i] = Math.hypot(v[0] - b0, v[1] - b1)
  }
  return out
}

function morph(mask, w, h, r, grow) {
  let src = mask
  for (const horizontal of [true, false]) {
    const out = new Uint8Array(src.length)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let v = grow ? 0 : 1
        for (let d = -r; d <= r; d++) {
          const X = horizontal ? x + d : x, Y = horizontal ? y : y + d
          const p = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : src[Y * w + X]
          if (grow ? p : !p) { v = grow ? 1 : 0; break }
        }
        out[y * w + x] = v
      }
    src = out
  }
  return src
}

function components(mask, w) {
  const seen = new Uint8Array(mask.length), list = []
  for (let s = 0; s < mask.length; s++) {
    if (!mask[s] || seen[s]) continue
    const px = [s]
    seen[s] = 1
    for (let k = 0; k < px.length; k++) {
      const p = px[k], x = p % w
      for (const n of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (n >= 0 && n < mask.length && mask[n] && !seen[n]) { seen[n] = 1; px.push(n) }
    }
    list.push(px)
  }
  return list
}

function hull(points) {
  const p = points.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list) => {
    const r = []
    for (const q of list) {
      while (r.length > 1 && cross(r[r.length - 2], r[r.length - 1], q) <= 0) r.pop()
      r.push(q)
    }
    r.pop()
    return r
  }
  return [...half(p), ...half(p.reverse())]
}

function minRect(px, w) {
  const rows = new Map()
  for (const p of px) {
    const x = p % w, y = (p - x) / w, r = rows.get(y)
    if (!r) rows.set(y, [x, x])
    else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x }
  }
  const pts = []
  for (const [y, [a, b]] of rows) pts.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1])
  const H = hull(pts)
  let best = null, area = 0
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length]
    area += (a[0] * b[1] - b[0] * a[1]) / 2
    const t = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(t), s = Math.sin(t)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const [x, y] of H) {
      const u = x * c + y * s, v = y * c - x * s
      x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, v); y1 = Math.max(y1, v)
    }
    const A = (x1 - x0) * (y1 - y0)
    if (!best || A < best.A) {
      const u = (x0 + x1) / 2, v = (y0 + y1) / 2
      best = { A, w: x1 - x0, h: y1 - y0, cx: u * c - v * s, cy: u * s + v * c, angle: t }
    }
  }
  return { ...best, fill: Math.abs(area) / best.A, solid: px.length / Math.abs(area) }
}

const isCard = (r, w, h) => {
  const ratio = Math.max(r.w, r.h) / Math.min(r.w, r.h)
  return r.w * r.h > w * h * 0.015 && ratio > 1.35 && ratio < 1.85 && r.fill > 0.86 && r.solid > 0.55
}

// Cards that touch form one shape. Split it into 2 or 3 and keep that if every part is a card.
function splitTouching(px, w, h) {
  for (const count of [2, 3]) {
    const whole = minRect(px, w), a = whole.angle + (whole.h > whole.w ? Math.PI / 2 : 0)
    const long = Math.max(whole.w, whole.h)
    let mid = Array.from({ length: count }, (_, i) => {
      const o = ((i + 0.5) / count - 0.5) * long
      return [whole.cx + Math.cos(a) * o, whole.cy + Math.sin(a) * o]
    })
    let parts = []
    for (let turn = 0; turn < 12; turn++) {
      parts = mid.map(() => [])
      for (const p of px) {
        const x = p % w, y = (p - x) / w
        let near = 0, best = Infinity
        mid.forEach((m, i) => { const d = (x - m[0]) ** 2 + (y - m[1]) ** 2; if (d < best) { best = d; near = i } })
        parts[near].push(p)
      }
      if (parts.some((q) => q.length === 0)) break
      mid = parts.map((q) => {
        let x = 0, y = 0
        for (const p of q) { x += p % w; y += Math.floor(p / w) }
        return [x / q.length, y / q.length]
      })
    }
    if (parts.some((q) => q.length < w * h * 0.008)) continue
    const rects = parts.map((q) => minRect(q, w))
    if (rects.every((r) => isCard(r, w, h))) return rects
  }
  return null
}

function findRects(mask, w, h) {
  const found = []
  const visit = (m, shrink) => {
    for (const px of components(m, w)) {
      if (px.length < w * h * 0.008) continue
      const r = minRect(px, w)
      r.w += shrink * 2; r.h += shrink * 2
      const split = isCard(r, w, h) ? [r] : shrink === 0 && splitTouching(px, w, h)
      if (split) {
        found.push(...split)
      } else if (shrink < 9) {
        // Cards that touch each other: shrink until they come apart.
        const part = new Uint8Array(m.length)
        for (const p of px) part[p] = 1
        visit(morph(part, w, h, 2, false), shrink + 2)
      }
    }
  }
  visit(mask, 0)
  return found
}

function cut(src, r, k) {
  const long = Math.max(r.w, r.h) * k, short = Math.min(r.w, r.h) * k
  const c = makeCanvas(CARD_W, CARD_H), x = c.getContext("2d")
  x.imageSmoothingQuality = "high"
  x.translate(CARD_W / 2, CARD_H / 2)
  x.scale(CARD_W / long, CARD_H / short)
  const a = r.angle + (r.h > r.w ? Math.PI / 2 : 0)
  x.rotate(Math.PI * Math.round(a / Math.PI) - a) // straighten without turning it upside down
  x.drawImage(src, -r.cx * k, -r.cy * k)
  return { canvas: c, pixels: long }
}

/** A card the same way round as the camera frame should nearly fill it. Turned the other way it can only be smaller. */
export function leastInFrame({ width, height }, { w, h }) {
  const area = w * h, tall = h * height > w * width
  return { tall: area * (tall ? 0.55 : 0.28), wide: area * (tall ? 0.28 : 0.55) }
}

/** Corners of the card as parts of the photo or video, or null. `inside` is a box its middle must be in. */
export function seeCard(src, width, height, least, inside, work = WORK) {
  const k = Math.max(width, height) / work, small = makeCanvas(width / k, height / k)
  const x = small.getContext("2d", { willReadFrequently: true }), { width: w, height: h } = small
  x.imageSmoothingQuality = "high"
  x.drawImage(src, 0, 0, w, h)
  const box = inside && { x: inside.x * w, y: inside.y * h, w: inside.w * w, h: inside.h * h }
  const card = findQuad(x.getImageData(0, 0, w, h), least, box)
  return card && { tall: card.tall, corners: card.corners.map(([a, b]) => [(a + 0.5) / w, (b + 0.5) / h]) }
}

/** The card in the photo cut along its four sides and made clearer, or null. */
export function cutCard(src, least, inside) {
  const card = seeCard(src, src.width, src.height, least, inside)
  if (!card) return null
  const corners = card.corners.map(([a, b]) => [a * src.width, b * src.height])
  // Keep the detail the camera saw: as many pixels as the card had in the photo, within limits.
  const seen = Math.max(...[1, 3].map((i) => Math.hypot(corners[i][0] - corners[0][0], corners[i][1] - corners[0][1])))
  const long = Math.min(SHARPEST, Math.max(CARD_W, seen)), short = (long * CARD_H) / CARD_W
  const out = card.tall ? makeCanvas(short, long) : makeCanvas(long, short)
  const flat = flatten(src.getContext("2d").getImageData(0, 0, src.width, src.height), corners, out.width, out.height)
  const picture = new ImageData(flat, out.width, out.height)
  enhance(picture)
  out.getContext("2d").putImageData(picture, 0, 0)
  return out
}

/** The part of the photo inside the camera frame. */
export function cutFrame(src, f) {
  const c = makeCanvas(f.w * src.width, f.h * src.height)
  c.getContext("2d").drawImage(src, -f.x * src.width, -f.y * src.height)
  return c
}

/** Every card that covers at least `least` of the photo, straightened to landscape, and how sharp each one is. */
export function findCards(src, least = 0) {
  const k = Math.max(src.width, src.height) / WORK
  const small = makeCanvas(src.width / k, src.height / k)
  small.getContext("2d").drawImage(src, 0, 0, small.width, small.height)
  const { width: w, height: h } = small
  const { data } = small.getContext("2d").getImageData(0, 0, w, h)
  let rects = []
  for (const mode of ["color", "light"]) {
    const d = distances(data, w, h, mode), t = otsu(d)
    let mask = Uint8Array.from(d, (v) => (v > t ? 1 : 0))
    mask = morph(morph(mask, w, h, 2, true), w, h, 2, false) // close gaps left by print
    mask = morph(morph(mask, w, h, 1, false), w, h, 1, true) // drop specks
    const r = findRects(mask, w, h).filter((q) => q.w * q.h >= w * h * least)
    if (r.length > rects.length) rects = r
    if (rects.length) break
  }
  if (rects.length) return rects.map((r) => ({ ...cut(src, r, k), found: true }))
  // Nothing recognised: assume the photo is already cropped to one card.
  const land = src.width >= src.height ? src : rotate(src, 1)
  const c = makeCanvas(CARD_W, (CARD_W * land.height) / land.width)
  c.getContext("2d").drawImage(land, 0, 0, c.width, c.height)
  return [{ canvas: c, pixels: land.width, found: false }]
}

/** Grey, evenly lit, dark text on light. This is what the text reader needs. */
export function forReading(src, scale = 1.25, soften = 0) {
  const c = makeCanvas(src.width * scale, src.height * scale), x = c.getContext("2d")
  x.drawImage(src, 0, 0, c.width, c.height)
  const b = makeCanvas(c.width / 24, c.height / 24)
  b.getContext("2d").drawImage(c, 0, 0, b.width, b.height)
  const blur = makeCanvas(c.width, c.height), bx = blur.getContext("2d")
  bx.imageSmoothingQuality = "high"
  bx.drawImage(b, 0, 0, blur.width, blur.height)
  const img = x.getImageData(0, 0, c.width, c.height), bg = bx.getImageData(0, 0, c.width, c.height).data
  const d = img.data, n = d.length / 4, diff = new Float32Array(n)
  let mean = 0
  for (let i = 0; i < n; i++) {
    const g = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
    const m = bg[i * 4] * 0.3 + bg[i * 4 + 1] * 0.59 + bg[i * 4 + 2] * 0.11
    diff[i] = g - m; mean += m
  }
  const sign = mean / n < 115 ? -1 : 1 // light print on a dark card gets inverted
  let dev = 0
  for (const v of diff) dev += v * v
  const gain = 55 / Math.max(6, Math.sqrt(dev / n))
  for (let i = 0; i < n; i++) {
    const v = 190 + sign * diff[i] * gain
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v
  }
  x.putImageData(img, 0, 0)
  if (!soften) return c
  const soft = makeCanvas(c.width, c.height), sx = soft.getContext("2d")
  sx.filter = `blur(${soften}px)`
  sx.drawImage(c, 0, 0)
  return soft
}

/** Trims a hair off the edges and rounds the corners like a real card, so no background shows. */
export function cleanEdges(src) {
  const inset = Math.max(src.width, src.height) * 0.011
  const c = makeCanvas(src.width - inset * 2, src.height - inset * 2), x = c.getContext("2d")
  x.beginPath()
  x.roundRect(0, 0, c.width, c.height, Math.max(c.width, c.height) * 0.037)
  x.clip()
  x.drawImage(src, -inset, -inset)
  return c
}

/** One picture with both sides: upright cards side by side, wide cards one above the other. */
export function bothSides(sides) {
  const upright = sides[0].height > sides[0].width, gap = 40
  const size = Math.min(SHARPEST, Math.max(1000, ...sides.map((c) => Math.max(c.width, c.height))))
  const boxes = sides.map((c) => (upright ? { w: (c.width * size) / c.height, h: size } : { w: size, h: (c.height * size) / c.width }))
  const sum = (k) => boxes.reduce((t, b) => t + b[k] + gap, gap), most = (k) => Math.max(...boxes.map((b) => b[k])) + gap * 2
  const out = makeCanvas(upright ? sum("w") : most("w"), upright ? most("h") : sum("h")), x = out.getContext("2d")
  x.fillStyle = "#fff"
  x.fillRect(0, 0, out.width, out.height)
  x.imageSmoothingQuality = "high"
  let at = gap
  sides.forEach((c, i) => {
    const { w, h } = boxes[i]
    x.drawImage(c, upright ? at : gap, upright ? gap : at, w, h)
    at += (upright ? w : h) + gap
  })
  return out
}
