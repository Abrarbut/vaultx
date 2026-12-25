import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { useAuth } from "@/context/AuthContext"
import { createReader, cropCard } from "@/lib/cardScan"
import { bothSides, rotate } from "@/lib/cardVision"
import { createFolder, listFolders, uploadDocument } from "@/lib/documents"
import CameraCapture from "@/components/cards/CameraCapture"
import SidePhoto from "@/components/cards/SidePhoto"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const FOLDER = "ID Cards"

function IdForm({ onSaved, onClose }) {
  const { user } = useAuth()
  const [name, setName] = useState("")
  const [photos, setPhotos] = useState({ Front: null, Back: null })
  const [notes, setNotes] = useState({})
  const [camera, setCamera] = useState(null)
  const [busy, setBusy] = useState(false)
  const reader = useRef(null)
  useEffect(() => () => { reader.current?.close(); reader.current = null }, [])

  const addPhoto = async (side, file) => {
    const note = (text) => setNotes((n) => ({ ...n, [side]: text }))
    setCamera(null)
    note("Cropping...")
    try {
      const { canvas, found } = await cropCard(file)
      setPhotos((p) => ({ ...p, [side]: canvas }))
      note(found ? "Cropped. Turning it upright..." : "The card's edges were not found. Try a plain background in another colour.")
      const turn = await (reader.current ??= createReader()).turnOf(canvas).catch(() => 0)
      if (turn) setPhotos((p) => (p[side] === canvas ? { ...p, [side]: rotate(canvas, turn) } : p))
      if (found) note("Cropped to the card. Use the arrow if it is not upright.")
    } catch { note("This photo could not be opened.") }
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const picture = bothSides([photos.Front, photos.Back].filter(Boolean))
      const blob = await new Promise((done) => picture.toBlob(done, "image/jpeg", 0.93))
      const folder = (await listFolders()).find((f) => f.name === FOLDER && !f.parent_id) ?? (await createFolder(FOLDER))
      const file = new File([blob], `${name.replace(/[\\/:*?"<>|]/g, " ").trim()}.jpg`, { type: "image/jpeg" })
      onSaved(await uploadDocument(file, user.id, folder.id))
      toast.success(`Saved in the "${FOLDER}" folder`)
      onClose()
    } catch (err) { toast.error(err.message); setBusy(false) }
  }

  if (camera) return <CameraCapture key={camera} side={camera} onShot={(s) => addPhoto(camera, s)} onCancel={() => setCamera(null)} />

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {["Front", "Back"].map((s) => (
          <SidePhoto key={s} label={s} canvas={photos[s]} note={notes[s]} onFile={(x) => addPhoto(s, x)}
            onCamera={() => setCamera(s)} onChange={(c) => setPhotos((p) => ({ ...p, [s]: c }))} />
        ))}
      </div>
      <div className="space-y-1">
        <Label htmlFor="id-name">Name</Label>
        <Input id="id-name" required pattern=".*\S.*" maxLength={100} placeholder="Student card" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground">Saved as a private picture. It is not encrypted with your master password, so you can show it without unlocking the vault.</p>
      <Button type="submit" className="w-full" disabled={busy || !(photos.Front || photos.Back)}>{busy ? "Saving..." : "Save ID card"}</Button>
    </form>
  )
}

export default function IdCardDialog({ open, onSaved, onClose }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Add ID card</DialogTitle></DialogHeader>
        {open && <IdForm onSaved={onSaved} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
