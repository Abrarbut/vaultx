// Crops an ID card photo and finds which way up it is. Everything happens in the browser.
import { cleanEdges, cut, findCards, forReading, rotate, toCanvas } from "@/lib/cardVision"

const OFFLINE = "The card reader could not be downloaded. Check your internet connection."

/** A short connection drop should not stop a scan, so try a few times. */
async function download(load) {
  for (const wait of [700, 2000, 4000, 0]) {
    try { return await load() } catch { if (wait) await new Promise((r) => setTimeout(r, wait)) }
  }
  throw new Error(OFFLINE)
}

/**
 * The card in the photo, cropped to its edges. `found` is false when no edges were seen.
 * `frame` is where the camera's card frame was, as parts of the photo. It is used when no edges are seen inside it.
 */
export async function cropCard(file, frame) {
  const photo = await toCanvas(file)
  // Smaller shapes are something printed on the card (a face photo, a box), not the card itself.
  const [least, most] = frame ? [0.65, 1.05].map((part) => part * frame.w * frame.h) : [0.1]
  const card = findCards(photo, least, most).sort((a, b) => b.pixels - a.pixels)[0]
  if (card.found) return { canvas: cleanEdges(card.canvas), found: true }
  if (!frame) return card
  const w = frame.w * photo.width, h = frame.h * photo.height
  return { canvas: cleanEdges(cut(photo, { w, h, cx: photo.width / 2, cy: photo.height / 2, angle: 0 }, 1).canvas), found: true }
}

/** How much readable text the picture holds this way up. */
async function legible(worker, canvas) {
  await worker.setParameters({ tessedit_pageseg_mode: "11" }) // scattered text
  const { data } = await worker.recognize(canvas, {}, { text: true, blocks: true })
  return (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((q) => q.lines.flatMap((l) => l.words)))
    .filter((w) => w.confidence > 60 && /[A-Za-z0-9]{3,}/.test(w.text))
    .reduce((sum, w) => sum + w.text.length * (w.confidence / 100), 0)
}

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

  return {
    /** Quarter turns needed to make the text upright. */
    turnOf: (canvas) => inTurn(async (w) => {
      const small = forReading(canvas, 1.25, 1.6)
      let best = { turn: 0, score: 15 }
      for (const turn of [0, 2, 1, 3]) {
        const score = await legible(w, rotate(small, turn))
        if (score > best.score) best = { turn, score }
      }
      return best.turn
    }),
    close: () => { closed = true; starting?.then((w) => w.terminate()).catch(() => {}) },
  }
}
