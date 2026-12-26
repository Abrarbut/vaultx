import { useEffect, useEffectEvent, useRef, useState } from "react"
import { Camera, RectangleHorizontal, RectangleVertical } from "lucide-react"
import { cameraFrame, leastInFrame, seeCard } from "@/lib/cardVision"
import { Button } from "@/components/ui/button"

const REASONS = {
  NotAllowedError: "Camera access is blocked. Allow it from the icon in the address bar, then try again.",
  NotFoundError: "No camera was found on this device.",
  NotReadableError: "Another app is using the camera. Close it and try again.",
}

const STILL_MS = 900 // how long the card must be held still

/** Live camera view with a card-shaped frame. Outlines the card and takes the photo when it is held still. */
export default function CameraCapture({ side, tall, onTall, onShot, onCancel }) {
  const video = useRef(null)
  const [error, setError] = useState(navigator.mediaDevices ? "" : "This browser cannot open the camera here.")
  const [size, setSize] = useState(null)
  const [corners, setCorners] = useState(null)
  const taken = useRef(false)

  useEffect(() => {
    if (!navigator.mediaDevices) return
    let stream, closed = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } } })
      .then((s) => {
        stream = s
        if (closed) return s.getTracks().forEach((t) => t.stop())
        video.current.srcObject = s
      })
      .catch((e) => setError(REASONS[e.name] ?? "The camera could not be opened."))
    return () => { closed = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [])

  const shoot = () => {
    if (taken.current) return
    taken.current = true
    const v = video.current, c = document.createElement("canvas")
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext("2d").drawImage(v, 0, 0)
    c.toBlob((b) => onShot(new File([b], `camera-${Date.now()}.jpg`, { type: "image/jpeg" }), cameraFrame(c.width, c.height, tall)), "image/jpeg", 0.95)
  }
  const autoShoot = useEffectEvent(shoot)
  useEffect(() => {
    if (!size) return
    let timer, last = null, since = 0
    const frame = cameraFrame(size.w, size.h, tall), least = leastInFrame({ width: size.w, height: size.h }, frame)
    const look = () => {
      const began = performance.now(), v = video.current
      const seen = v?.videoWidth ? seeCard(v, v.videoWidth, v.videoHeight, least, frame, 320)?.corners ?? null : null
      const still = seen && last && seen.every(([x, y], i) => Math.hypot(x - last[i][0], y - last[i][1]) < 0.015)
      if (!still) since = began
      last = seen
      setCorners(seen)
      if (still && began - since > STILL_MS) return autoShoot()
      // Rest at least as long as the search took, so slow phones stay smooth.
      timer = setTimeout(look, Math.max(120, performance.now() - began))
    }
    timer = setTimeout(look, 1200) // time to bring the card into view
    return () => clearTimeout(timer)
  }, [size, tall])

  const measure = (e) => setSize({ w: e.target.videoWidth, h: e.target.videoHeight })
  const frame = size && cameraFrame(size.w, size.h, tall)
  const part = (n) => `${n * 100}%`

  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      ) : (
        <div className="relative mx-auto overflow-hidden rounded-md bg-black"
          style={size && { aspectRatio: `${size.w} / ${size.h}`, width: `min(100%, ${(55 * size.w) / size.h}vh)` }}>
          <video ref={video} autoPlay playsInline muted onLoadedMetadata={measure} onResize={measure} className="block h-full w-full" />
          {frame && (
            <div aria-hidden="true" className="absolute rounded-xl border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]"
              style={{ left: part(frame.x), top: part(frame.y), width: part(frame.w), height: part(frame.h) }} />
          )}
          {corners && (
            <svg aria-hidden="true" viewBox="0 0 1 1" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
              <polygon points={corners.map((c) => c.join(",")).join(" ")} vectorEffect="non-scaling-stroke"
                className="fill-green-500/15 stroke-green-500 stroke-[4]" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        {corners ? "Card found. Hold still..." : `Fit the ${side.toLowerCase()} of the card inside the white frame. The photo is taken by itself when the card is outlined in green.`}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={shoot} disabled={!size || !!error}><Camera className="mr-2 h-4 w-4" />Take photo of {side.toLowerCase()}</Button>
        <Button type="button" variant="outline" onClick={() => onTall(!tall)}>
          {tall ? <RectangleHorizontal className="mr-2 h-4 w-4" /> : <RectangleVertical className="mr-2 h-4 w-4" />}{tall ? "Sideways card" : "Upright card"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}
