// Crops an ID card photo and finds which way up it is. Everything happens in the browser.
import { CARD_H, CARD_W, cleanEdges, cutCard, cutFrame, findCards, forReading, leastInFrame, rotate, toCanvas } from "@/lib/cardVision"

const OFFLINE = "The card reader could not be downloaded. Check your internet connection."

/** A short connection drop should not stop a scan, so try a few times. */
async function download(load) {
  for (const wait of [700, 2000, 4000, 0]) {
    try { return await load() } catch { if (wait) await new Promise((r) => setTimeout(r, wait)) }
  }
  throw new Error(OFFLINE)
}

/** A photo that already has the shape of a card is probably cropped, so only a large card inside it counts. */
function leastInUpload({ width, height }) {
  const ratio = Math.max(width, height) / Math.min(width, height)
  const least = Math.abs(ratio / (CARD_W / CARD_H) - 1) < 0.04 ? 0.4 : 0.1
  return { tall: least, wide: least }
}

/**
 * The card in the photo, cut along its edges. `found` is false when no edges were seen.
 * `frame` is where the camera's card frame was, as parts of the photo.
 */
export async function cropCard(file, frame) {
  const photo = await toCanvas(file)
  // Smaller shapes are something printed on the card (a face photo, a box), not the card itself.
  const cut = cutCard(photo, frame ? leastInFrame(photo, frame) : leastInUpload(photo), frame)
  if (cut) return { canvas: cleanEdges(cut), found: true }
  if (frame) return { canvas: cleanEdges(cutFrame(photo, frame)), found: false }
  const card = findCards(photo, 0.1).sort((a, b) => b.pixels - a.pixels)[0]
  return { canvas: card.found ? cleanEdges(card.canvas) : card.canvas, found: card.found }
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
      const small = forReading(canvas, (1.25 * CARD_W) / Math.max(canvas.width, canvas.height), 1.6)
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
