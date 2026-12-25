import { useEffect, useRef, useState } from "react"
import { Camera } from "lucide-react"
import { Button } from "@/components/ui/button"

const REASONS = {
  NotAllowedError: "Camera access is blocked. Allow it from the icon in the address bar, then try again.",
  NotFoundError: "No camera was found on this device.",
  NotReadableError: "Another app is using the camera. Close it and try again.",
}

/** Live camera view. Calls onShot with a photo each time. */
export default function CameraCapture({ onShot, count, onDone, onCancel }) {
  const video = useRef(null)
  const [error, setError] = useState(navigator.mediaDevices ? "" : "This browser cannot open the camera here.")
  const [ready, setReady] = useState(false)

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
    const v = video.current, c = document.createElement("canvas")
    c.width = v.videoWidth
    c.height = v.videoHeight
    c.getContext("2d").drawImage(v, 0, 0)
    c.toBlob((b) => onShot(new File([b], `camera-${Date.now()}.jpg`, { type: "image/jpeg" })), "image/jpeg", 0.95)
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p role="alert" className="text-sm text-destructive">{error}</p>
      ) : (
        <video ref={video} autoPlay playsInline muted onLoadedMetadata={() => setReady(true)}
          className="max-h-[55vh] w-full rounded-md bg-black object-contain" />
      )}
      <p className="text-xs text-muted-foreground">
        Hold the card flat, fill the frame and avoid glare. Take the front, then the back.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={shoot} disabled={!ready || !!error}><Camera className="mr-2 h-4 w-4" />Take photo</Button>
        <Button type="button" variant="outline" onClick={onDone} disabled={count === 0}>
          Read {count} photo{count === 1 ? "" : "s"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}
