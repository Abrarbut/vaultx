import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { CARD_TYPES } from "@/lib/cards"
import { createReader, cropCard } from "@/lib/cardScan"
import { BANKS, detectNetwork, validNumber } from "@/lib/cardText"
import { rotate } from "@/lib/cardVision"
import CameraCapture from "@/components/cards/CameraCapture"
import SidePhoto from "@/components/cards/SidePhoto"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const selectCls = "h-9 w-full rounded-md border bg-background px-2 text-sm"
const titled = (s) => s.charAt(0).toUpperCase() + s.slice(1)

const initial = (row, s) => ({
  number: s.number ?? "", cvv: s.cvv ?? "", cardholder: s.cardholder ?? "", notes: s.notes ?? "",
  issuing_bank: row?.issuing_bank ?? "", card_type: row?.card_type ?? "debit",
  expiry: row ? `${String(row.expiry_month).padStart(2, "0")}/${String(row.expiry_year).slice(-2)}` : "",
})

function CardForm({ row, secrets, onSave }) {
  const [f, setF] = useState(() => initial(row, secrets))
  const [photos, setPhotos] = useState({ Front: null, Back: null })
  const [notes, setNotes] = useState({})
  const [camera, setCamera] = useState(null)
  const [usePhotos, setUsePhotos] = useState(false)
  const [busy, setBusy] = useState(false)
  const reader = useRef(null)

  useEffect(() => () => { reader.current?.close(); reader.current = null }, [])
  const getReader = () => (reader.current ??= createReader())

  const note = (side, text) => setNotes((n) => ({ ...n, [side]: text }))

  const addPhoto = async (side, file) => {
    setCamera(null)
    note(side, "Reading... you can type meanwhile.")
    try {
      const { canvas } = await cropCard(file)
      setPhotos((p) => ({ ...p, [side]: canvas }))
      const r = await getReader().readSide(canvas)
      if (!r) return
      setPhotos((p) => (p[side] === canvas ? { ...p, [side]: rotate(canvas, r.turn) } : p))
      // Only fills empty boxes, never replaces what was typed.
      setF((x) => ({
        ...x,
        number: x.number || r.number,
        issuing_bank: x.issuing_bank || r.bank,
        expiry: x.expiry || (r.expiry ? `${String(r.expiry.month).padStart(2, "0")}/${String(r.expiry.year).slice(-2)}` : ""),
        card_type: r.type || x.card_type,
      }))
      const got = [r.number && "number", r.expiry && "expiry", r.bank && "bank"].filter(Boolean)
      note(side, got.length ? `Filled in: ${got.join(", ")}. Check against the photo.` : "Nothing certain could be read. Type it from the photo.")
    } catch (e) {
      note(side, e?.message || "This photo could not be read. Type the details.")
    }
  }

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))
  const digits = (k, max) => (e) => setF((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, "").slice(0, max) }))
  const onExpiry = (e) => {
    const d = e.target.value.replace(/\D/g, "").slice(0, 4)
    setF((x) => ({ ...x, expiry: d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d }))
  }

  const wrongNumber = f.number.length >= 13 && !validNumber(f.number)
  const submit = async (e) => {
    e.preventDefault()
    const oldWithoutNumber = row && !secrets.number && !f.number // saved before full numbers were kept
    if (!oldWithoutNumber && !validNumber(f.number)) return toast.error("The card number is not correct. Check the digits.")
    const m = f.expiry.match(/^(0[1-9]|1[0-2])\/(\d{2})$/)
    if (!m) return toast.error("Enter the expiry as MM/YY")
    setBusy(true)
    const network = f.number ? detectNetwork(f.number) : row.network
    const bank = f.issuing_bank.trim()
    const autoName = (b, n) => `${b || "Card"} ${titled(n)}`
    const keepName = row && row.nickname !== autoName(row.issuing_bank, row.network)
    const kept = { ...secrets }
    delete kept.front // photos are never stored
    delete kept.back
    await onSave(row, {
      nickname: keepName ? row.nickname : autoName(bank, network), network, card_type: f.card_type, issuing_bank: bank,
      last_four: f.number ? f.number.slice(-4) : row.last_four, expiry_month: m[1], expiry_year: `20${m[2]}`,
    }, { ...kept, number: f.number, cvv: f.cvv, cardholder: f.cardholder.trim().toUpperCase(), notes: f.notes })
    setBusy(false)
  }

  if (camera) return <CameraCapture key={camera} side={camera} onShot={(s) => addPhoto(camera, s)} onCancel={() => setCamera(null)} />

  return (
    <div className="space-y-4">
      {usePhotos ? (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            {["Front", "Back"].map((s) => (
              <SidePhoto key={s} label={s} canvas={photos[s]} note={notes[s]} onFile={(x) => addPhoto(s, x)}
                onCamera={() => setCamera(s)} onChange={(c) => setPhotos((p) => ({ ...p, [s]: c }))} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Photos only help you fill in the form. They stay on this device and are not saved.</p>
        </div>
      ) : (
        <Button type="button" variant="outline" className="w-full" onClick={() => { setUsePhotos(true); getReader().warmUp() }}>Fill in from photos (optional)</Button>
      )}

      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label htmlFor="card-number">Card number</Label>
          <Input id="card-number" inputMode="numeric" autoComplete="off" aria-invalid={wrongNumber} className="font-mono"
            value={f.number.replace(/(.{4})(?=.)/g, "$1 ")} onChange={digits("number", 19)} />
          {wrongNumber && <p className="text-xs text-destructive">One or more digits are wrong. Check the card.</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="card-expiry">Expiry (MM/YY)</Label>
          <Input id="card-expiry" required inputMode="numeric" autoComplete="off" placeholder="10/31" value={f.expiry} onChange={onExpiry} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="card-cvv">CVV</Label>
          <Input id="card-cvv" inputMode="numeric" autoComplete="off" value={f.cvv} onChange={digits("cvv", 4)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="card-name">Name on card</Label>
          <Input id="card-name" autoComplete="off" value={f.cardholder} onChange={set("cardholder")} />
        </div>
        <div className="space-y-1">
          <Label htmlFor="card-bank">Bank</Label>
          <Input id="card-bank" list="card-banks" maxLength={80} value={f.issuing_bank} onChange={set("issuing_bank")} />
          <datalist id="card-banks">{BANKS.map(([b]) => <option key={b} value={b} />)}</datalist>
        </div>
        <div className="space-y-1">
          <Label htmlFor="card-type">Type</Label>
          <select id="card-type" className={selectCls} value={f.card_type} onChange={set("card_type")}>
            {CARD_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="card-notes">Notes (optional)</Label>
          <Textarea id="card-notes" rows={1} value={f.notes} onChange={set("notes")} />
        </div>
        <Button type="submit" className="sm:col-span-2" disabled={busy}>{busy ? "Saving..." : "Save card"}</Button>
      </form>
    </div>
  )
}

export default function CardDialog({ dialog, onClose, onSave }) {
  return (
    <Dialog open={!!dialog} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{dialog?.row ? "Edit card" : "Add card"}</DialogTitle></DialogHeader>
        {dialog && <CardForm {...dialog} onSave={onSave} />}
      </DialogContent>
    </Dialog>
  )
}
