import { useEffect, useRef, useState } from "react"
import { Camera } from "lucide-react"
import { cameraFrame, makeCanvas } from "@/lib/cardVision"
import { Button } from "@/components/ui/button"

const REASONS = {
  NotAllowedError: "Camera access is blocked. Allow it from the icon in the address bar, then try again.",
  NotFoundError: "No camera was found on this device.",
  NotReadableError: "Another app is using the camera. Close it and try again.",
}

/** Live camera view with a card-shaped frame. Calls onShot with the photo and where the frame was in it. */
export default function CameraCapture({ side, onShot, onCancel }) {
  const video = useRef(null)
  const [error, setError] = useState(navigator.mediaDevices ? "" : "This browser cannot open the camera here.")
  const [size, setSize] = useState(null)

  useEffect(() => {
    if (!navigator.mediaDevices) return
    let stream, closed = false
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } } })
      .then((s) => {
        stream = s
        if (closed) return s.getTracks().forEach((t) => t.stop())
        video.current.srcObject = s
      })
      .catch((e) => setError(REASONS[e.name] ?? "The camera could not be opened."))
    return () => { closed = true; stream?.getTracks().forEach((t) => t.stop()) }
  }, [])

  const shoot = () => {
    const v = video.current, { frame, area } = cameraFrame(v.videoWidth, v.videoHeight)
    const c = makeCanvas(area.w, area.h)
    c.getContext("2d").drawImage(v, -area.x, -area.y)
    c.toBlob((b) => onShot(new File([b], `camera-${Date.now()}.jpg`, { type: "image/jpeg" }),
      { w: frame.w / area.w, h: frame.h / area.h }), "image/jpeg", 0.95)
  }
  const measure = (e) => setSize({ w: e.target.videoWidth, h: e.target.videoHeight })
  const frame = size && cameraFrame(size.w, size.h).frame
  const part = (n, of) => `${(n / of) * 100}%`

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
              style={{ left: part(frame.x, size.w), top: part(frame.y, size.h), width: part(frame.w, size.w), height: part(frame.h, size.h) }} />
          )}
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Fit the {side.toLowerCase()} of the card inside the white frame, sideways if it is a tall card. Avoid glare.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={shoot} disabled={!size || !!error}><Camera className="mr-2 h-4 w-4" />Take photo of {side.toLowerCase()}</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}
