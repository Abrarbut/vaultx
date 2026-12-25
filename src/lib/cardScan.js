// Crops a photo to the card and reads it. Everything happens in the browser.
import { cleanEdges, findCards, forReading, rotate, toCanvas } from "@/lib/cardVision"
import { parseCard } from "@/lib/cardText"

const OFFLINE = "The card reader could not be downloaded. Check your internet connection, or type the details."

/** A short connection drop should not stop a scan, so try a few times. */
async function download(load) {
  for (const wait of [700, 2000, 4000, 0]) {
    try { return await load() } catch { if (wait) await new Promise((r) => setTimeout(r, wait)) }
  }
  throw new Error(OFFLINE)
}

/** The card in the photo, cropped to its edges. `found` is false when no edges were seen. */
export async function cropCard(file) {
  const card = findCards(await toCanvas(file)).sort((a, b) => b.pixels - a.pixels)[0]
  return { canvas: card.found ? cleanEdges(card.canvas) : card.canvas, found: card.found }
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


/** Reads one photo at a time. Call close() when done. */
export function createReader() {
  let starting = null, queue = Promise.resolve(), closed = false
  const start = () => (starting ??= download(() => import("tesseract.js"))
    .then(({ createWorker }) => download(() => createWorker("eng")))
    .catch((e) => { starting = null; throw e }))
  const inTurn = (job) => (queue = queue.catch(() => {}).then(async () => {
    if (closed) return null
    return job(await start())
  }))

  const upright = async (worker, canvas) => {
    const first = forReading(canvas, 1.25, 1.6), tries = []
    for (const turn of [0, 2, 1, 3]) tries.push({ ...(await read(worker, rotate(first, turn), SPARSE, 1.25)), turn })
    return tries.sort((a, b) => b.score - a.score)[0]
  }

  return {
    /** Quarter turns needed to make the text upright. */
    turnOf: (canvas) => inTurn(async (w) => {
      const best = await upright(w, canvas)
      return best.score > 15 ? best.turn : 0
    }),
    /** { turn, number, expiry, bank, type } */
    readSide: (canvas) => inTurn(async (w) => {
      const best = await upright(w, canvas), readings = [best]
      let info = parseCard(readings)
      for (const [i, [mode, scale, soften]] of CLOSER.entries()) {
        readings.push(await read(w, rotate(forReading(canvas, scale, soften), best.turn), mode, scale))
        info = parseCard(readings)
        if (i >= 2 && info.number && info.expiry) break
      }
      return { turn: best.score > 15 ? best.turn : 0, ...info }
    }),
    warmUp: () => { start().catch(() => {}) },
    close: () => { closed = true; starting?.then((w) => w.terminate()).catch(() => {}) },
  }
}
