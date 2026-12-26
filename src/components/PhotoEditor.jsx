import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { RotateCw, ZoomIn, ZoomOut } from "lucide-react"
import { FILTERS, MAX_ZOOM, SIZE, cropSide, drawPhoto, fitCrop, rotatePicture, startCrop, toJpeg } from "@/lib/photo"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }

function Thumb({ picture, crop, filter, active, onClick }) {
  const canvas = useRef(null)
  useEffect(() => { drawPhoto(canvas.current, picture, crop, filter.id) }, [picture, crop, filter.id])
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={`shrink-0 rounded-lg border-2 p-1 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50 ${
        active ? "border-primary font-medium text-primary" : "border-transparent text-muted-foreground"
      }`}>
      <canvas ref={canvas} width={96} height={96} className="mb-1 size-14 rounded-md" />
      {filter.label}
    </button>
  )
}

function Editor({ picture: original, onCancel, onDone }) {
  const [picture, setPicture] = useState(original)
  const [crop, setCrop] = useState(() => startCrop(original))
  const [filter, setFilter] = useState("original")
  const [busy, setBusy] = useState(false)
  const canvas = useRef(null)
  const fingers = useRef(new Map())

  useEffect(() => { drawPhoto(canvas.current, picture, crop, filter) }, [picture, crop, filter])

  const change = (fn) => setCrop((c) => fitCrop(picture, fn(c)))
  const zoomTo = (zoom) => change((c) => ({ ...c, zoom }))

  const spread = () => {
    const [a, b] = [...fingers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const up = (e) => fingers.current.delete(e.pointerId)
  const move = (e) => {
    const last = fingers.current.get(e.pointerId)
    if (!last) return
    const now = { x: e.clientX, y: e.clientY }
    const width = e.currentTarget.clientWidth
    if (fingers.current.size === 2) { // pinch
      const before = spread()
      fingers.current.set(e.pointerId, now)
      const ratio = before > 0 ? spread() / before : 1
      change((c) => ({ ...c, zoom: c.zoom * ratio }))
      return
    }
    fingers.current.set(e.pointerId, now)
    change((c) => {
      const perPixel = cropSide(picture, c.zoom) / width
      return { ...c, x: c.x - (now.x - last.x) * perPixel, y: c.y - (now.y - last.y) * perPixel }
    })
  }
  const key = (e) => {
    const dir = ARROWS[e.key]
    if (!dir) return
    e.preventDefault()
    change((c) => {
      const step = cropSide(picture, c.zoom) / 20
      return { ...c, x: c.x + dir[0] * step, y: c.y + dir[1] * step }
    })
  }

  const rotate = () => {
    const turned = rotatePicture(picture)
    setPicture(turned)
    // The same spot stays in the middle after the turn
    setCrop((c) => fitCrop(turned, { zoom: c.zoom, x: picture.height - c.y, y: c.x }))
  }

  const done = async () => {
    setBusy(true)
    try { onDone(await toJpeg(canvas.current)) } catch (e) { toast.error(e.message); setBusy(false) }
  }

  return (
    <>
      <div className="relative mx-auto w-full max-w-64 overflow-hidden rounded-lg">
        <canvas ref={canvas} width={SIZE} height={SIZE} tabIndex={0} role="img"
          aria-label="Your photo. Drag it or use the arrow keys to move it."
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onKeyDown={key}
          className="block aspect-square w-full cursor-grab touch-none outline-none active:cursor-grabbing" />
        {/* Darkens what falls outside the round photo */}
        <div className="pointer-events-none absolute inset-0 rounded-full border-2 border-white shadow-[0_0_0_999px_rgb(0_0_0/0.5)]" />
      </div>

      <div className="flex items-center gap-2">
        <ZoomOut className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input type="range" aria-label="Zoom" min={1} max={MAX_ZOOM} step={0.01} value={crop.zoom}
          onChange={(e) => zoomTo(Number(e.target.value))} className="h-8 min-w-0 flex-1 accent-primary" />
        <ZoomIn className="h-4 w-4 shrink-0 text-muted-foreground" />
        <Button type="button" variant="outline" size="sm" onClick={rotate}><RotateCw className="mr-1 h-4 w-4" />Rotate</Button>
      </div>

      <div role="group" aria-label="Filters" className="-mx-1 flex min-w-0 gap-1 overflow-x-auto px-1 pb-1">
        {FILTERS.map((f) => (
          <Thumb key={f.id} picture={picture} crop={crop} filter={f} active={f.id === filter} onClick={() => setFilter(f.id)} />
        ))}
      </div>

      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="button" disabled={busy} onClick={done}>Use photo</Button>
      </div>
    </>
  )
}

/** Crop, rotate and colour a picture. Closed while `picture` is null. */
export default function PhotoEditor({ picture, onCancel, onDone }) {
  return (
    <Dialog open={!!picture} onOpenChange={(open) => { if (!open) onCancel() }}>
      <DialogContent className="[&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Edit photo</DialogTitle>
          <DialogDescription>Drag to move, zoom to crop, then pick a filter.</DialogDescription>
        </DialogHeader>
        {picture && <Editor picture={picture} onCancel={onCancel} onDone={onDone} />}
      </DialogContent>
    </Dialog>
  )
}
