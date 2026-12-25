import { useRef } from "react"
import { Camera, RotateCw, Upload } from "lucide-react"
import { rotate } from "@/lib/cardVision"
import { Button } from "@/components/ui/button"

/** One side of a card: upload or photograph it, see it cropped, turn it if needed. */
export default function SidePhoto({ label, canvas, note, onFile, onCamera, onChange }) {
  const input = useRef(null)
  return (
    <figure className="min-w-0 space-y-2 rounded-md border p-2">
      <figcaption className="flex h-7 items-center justify-between text-sm font-medium">
        {label}
        {canvas && (
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={`Turn ${label.toLowerCase()}`}
            onClick={() => onChange(rotate(canvas, 1))}><RotateCw className="h-4 w-4" /></Button>
        )}
      </figcaption>
      {canvas && <img src={canvas.toDataURL()} alt={`${label} of card`} className="mx-auto max-h-64 object-contain" />}
      {note && <p role="status" className="text-xs text-muted-foreground">{note}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => input.current?.click()}><Upload className="mr-1 h-4 w-4" />{canvas ? "Replace" : "Upload"}</Button>
        <Button type="button" size="sm" variant="outline" onClick={onCamera}><Camera className="mr-1 h-4 w-4" />Camera</Button>
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label={`${label} photo`}
        onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) onFile(f) }} />
    </figure>
  )
}
