// Photos in, sorted cards out. Everything happens in the browser.
import { colorDistance, findCards, fingerprint, forReading, likeness, rotate, toCanvas } from "@/lib/cardVision"
import { detectNetwork, parseCard, settleNames } from "@/lib/cardText"

export { validNumber } from "@/lib/cardText"

const IMAGE = /\.(jpe?g|png|webp)$/i
const TYPES = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" }
const MAX_PHOTOS = 30

const OFFLINE = "The card reader could not be downloaded. Check your internet connection and try again."

/** A short connection drop should not stop a scan, so try a few times. */
async function download(load) {
  for (const wait of [700, 2000, 4000, 0]) {
    try { return await load() } catch { if (wait) await new Promise((r) => setTimeout(r, wait)) }
  }
  throw new Error(OFFLINE)
}
const loadReader = () => download(() => import("tesseract.js"))
const loadUnzip = () => download(() => import("fflate"))

/** Starts the downloads early. A failure here is retried when the scan starts. */
export const warmUp = () => { Promise.allSettled([loadReader(), loadUnzip()]) }

/** Accepts photos and zip files, returns only the photos. */
export async function collectPhotos(files) {
  const photos = []
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      const { unzipSync } = await loadUnzip()
      const inside = unzipSync(new Uint8Array(await f.arrayBuffer()), {
        filter: (e) => IMAGE.test(e.name) && !e.name.startsWith("__MACOSX") && e.originalSize < 25 * 1024 * 1024,
      })
      for (const [name, bytes] of Object.entries(inside))
        photos.push(new File([bytes], name.split("/").pop(), { type: TYPES[name.split(".").pop().toLowerCase()] }))
    } else if (f.type.startsWith("image/")) photos.push(f)
  }
  if (photos.length > MAX_PHOTOS) throw new Error(`Scan up to ${MAX_PHOTOS} photos at a time`)
  return photos
}

async function startReaders(count) {
  const { createWorker } = await loadReader()
  return Promise.all(Array.from({ length: count }, () => download(() => createWorker("eng"))))
}

const SPARSE = "11", BLOCK = "6"

// Positions are divided by the scale, so readings at different sizes can be compared.
async function read(worker, canvas, mode, scale) {
  await worker.setParameters({ tessedit_pageseg_mode: mode })
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true })
  const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
  const words = lines.flatMap((l) => l.words).map((w) => ({
    text: w.text, confidence: w.confidence,
    bbox: { x0: w.bbox.x0 / scale, x1: w.bbox.x1 / scale, y0: w.bbox.y0 / scale, y1: w.bbox.y1 / scale },
  }))
  const good = words.filter((w) => w.confidence > 60 && /[A-Za-z0-9]{3,}/.test(w.text))
  return { text: data.text, lines, words, score: good.reduce((s, w) => s + w.text.length * (w.confidence / 100), 0) }
}

const CLOSER = [[BLOCK, 1.25, 1.6], [BLOCK, 0.8, 0], [BLOCK, 1.25, 0], [SPARSE, 1.25, 0], [SPARSE, 0.8, 0], [BLOCK, 1, 1]]

async function readCard(worker, card) {
  const first = forReading(card.canvas, 1.25, 1.6)
  const tries = []
  for (const turn of [0, 2, 1, 3]) tries.push({ ...(await read(worker, rotate(first, turn), SPARSE, 1.25)), turn })
  tries.sort((a, b) => b.score - a.score)
  const { turn, score } = tries[0]
  const readings = [tries[0]]
  let info = parseCard(readings)
  if (info.id <= info.payment || score < 60)
    for (const [i, [mode, scale, soften]] of CLOSER.entries()) {
      readings.push(await read(worker, rotate(forReading(card.canvas, scale, soften), turn), mode, scale))
      info = parseCard(readings)
      if (i >= 2 && info.number && info.cvv && info.expiry) break
    }
  return { ...card, ...info, canvas: rotate(card.canvas, turn), turn, score }
}

const sameName = (a, b) => a && b && a.replace(/\W/g, "") === b.replace(/\W/g, "")

/** Groups photos of the same card side, sharpest first. */
function groupRepeats(cards) {
  const groups = []
  for (const c of cards.map((x) => ({ ...x, print: fingerprint(x.canvas) })).sort((a, b) => b.pixels - a.pixels)) {
    let home = null
    for (const g of groups) {
      const { score, turned } = likeness(g[0].print, c.print)
      if (score > 0.4 && (!home || score > home.score)) home = { g, score, turned }
    }
    if (home) home.g.push({ ...c, turned: home.turned })
    else groups.push([c])
  }
  return groups
}

/** Two cards of the same design look alike, so a repeat with another valid number is its own card. */
async function readGroup(worker, [main, ...copies]) {
  const first = await readCard(worker, main)
  const out = [first]
  for (const c of first.number ? copies : []) {
    const turn = first.turn + (c.turned ? 2 : 0), readings = []
    for (const [mode, scale, soften] of CLOSER.slice(0, 3))
      readings.push(await read(worker, rotate(forReading(c.canvas, scale, soften), turn), mode, scale))
    const info = parseCard(readings)
    // Same design means the same first digits; anything else is a misreading.
    if (info.number.slice(0, 6) === first.number.slice(0, 6) && !out.some((o) => o.number === info.number))
      out.push({ ...c, ...info, canvas: rotate(c.canvas, turn), turn, score: first.score })
  }
  return out
}

function matchScore(f, b) {
  if (f.kind !== b.kind) return -Infinity
  if (f.number && b.number && f.number !== b.number) return -Infinity
  let s = -colorDistance(f.print, b.print) / 40
  if (f.bank && b.bank) s += f.bank === b.bank ? 5 : -5
  if (f.network && b.network) s += f.network === b.network ? 3 : -4
  if (sameName(f.name, b.name)) s += 1
  return s
}

/** Decides payment or ID, front or back, and pairs the two sides. */
export function sortCards(cards) {
  const unique = cards.map((c) => ({ ...c, kind: c.id > c.payment ? "id" : "payment", back: c.back || !!c.cvv }))
  const fronts = unique.filter((c) => !c.back), backs = unique.filter((c) => c.back)
  const pairs = fronts.flatMap((f) => backs.map((b) => ({ f, b, s: matchScore(f, b) })))
    .filter((p) => p.s > -Infinity).sort((a, b) => b.s - a.s)
  const used = new Set(), groups = []
  for (const { f, b } of pairs) {
    if (used.has(f) || used.has(b)) continue
    used.add(f); used.add(b)
    groups.push([f, b])
  }
  for (const c of unique) if (!used.has(c)) groups.push(c.back ? [null, c] : [c, null])
  return groups.map(([front, back]) => describe(front, back))
}

function describe(front, back) {
  const pick = (k) => back?.[k] || front?.[k] || ""
  const number = pick("number"), expiry = pick("expiry")
  return {
    key: crypto.randomUUID(),
    kind: (front ?? back).kind,
    front: front?.canvas ?? null,
    back: back?.canvas ?? null,
    fields: {
      number,
      network: number ? detectNetwork(number) : pick("network") || "other",
      card_type: pick("type") || "debit",
      issuing_bank: front?.bank || back?.bank || "",
      cardholder: front?.name || back?.name || "",
      expiry_month: expiry ? String(expiry.month) : "",
      expiry_year: expiry ? String(expiry.year) : "",
      cvv: pick("cvv"),
    },
  }
}

export async function scanPhotos(photos, { onProgress = () => {}, names = [] } = {}) {
  const found = []
  for (const p of photos) {
    const c = await toCanvas(p)
    found.push(...findCards(c))
  }
  const groups = groupRepeats(found)
  onProgress(0, groups.length)
  const workers = await startReaders(Math.min(3, groups.length, navigator.hardwareConcurrency || 2))
  try {
    const cards = []
    let next = 0, done = 0
    await Promise.all(workers.map(async (w) => {
      while (next < groups.length) {
        const i = next++
        cards[i] = await readGroup(w, groups[i])
        onProgress(++done, groups.length)
      }
    }))
    const all = cards.flat()
    settleNames(all, names)
    return sortCards(all)
  } finally {
    await Promise.all(workers.map((w) => w.terminate()))
  }
}
