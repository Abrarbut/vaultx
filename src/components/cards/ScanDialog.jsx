import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ArrowLeftRight, Camera, RotateCw, ScanLine, Split, Trash2 } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { useVault } from "@/context/VaultContext"
import { CARD_NETWORKS, CARD_TYPES, revealCard, saveCard } from "@/lib/cards"
import { collectPhotos, scanPhotos, validNumber, warmUp } from "@/lib/cardScan"
import { makeCanvas, rotate } from "@/lib/cardVision"
import { createFolder, listFolders, uploadDocument } from "@/lib/documents"
import CameraCapture from "@/components/cards/CameraCapture"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const selectCls = "h-9 w-full rounded-md border bg-background px-2 text-sm"
const ID_FOLDER = "ID Cards"
const jpeg = (canvas) => canvas.toDataURL("image/jpeg", 0.85)
const titled = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const fileSafe = (s) => s.replace(/[\\/:*?"<>|]/g, " ").trim()

/** One picture with the front and back side by side. */
function bothSides(front, back) {
  const sides = [["Front", front], ["Back", back]].filter(([, c]) => c)
  const h = 900, gap = 40, top = 70
  const widths = sides.map(([, c]) => (c.width * h) / c.height)
  const out = makeCanvas(widths.reduce((a, b) => a + b, 0) + gap * (sides.length + 1), h + top + gap)
  const x = out.getContext("2d")
  x.fillStyle = "#fff"
  x.fillRect(0, 0, out.width, out.height)
  x.fillStyle = "#111"
  x.font = "600 34px sans-serif"
  let at = gap
  sides.forEach(([label, c], i) => {
    x.fillText(label, at, 48)
    x.drawImage(c, at, top, widths[i], h)
    at += widths[i] + gap
  })
  return new Promise((done) => out.toBlob(done, "image/jpeg", 0.9))
}

function Side({ label, canvas, onRotate }) {
  return (
    <figure className="min-w-0 flex-1 space-y-1">
      <figcaption className="flex h-7 items-center justify-between text-xs text-muted-foreground">
        {label}
        {canvas && (
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" aria-label={`Rotate ${label.toLowerCase()}`} onClick={onRotate}>
            <RotateCw className="h-3.5 w-3.5" />
          </Button>
        )}
      </figcaption>
      {canvas
        ? <img src={jpeg(canvas)} alt={`${label} of card`} className="mx-auto max-h-56 rounded-md object-contain" />
        : <div className="flex h-32 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">Not found</div>}
    </figure>
  )
}

function Found({ card, saved, others, onChange, onRemove, onSplit, onJoin }) {
  const f = card.fields
  const set = (k) => (e) => onChange({ ...card, fields: { ...f, [k]: e.target.value } })
  const digits = (k, max) => (e) => onChange({ ...card, fields: { ...f, [k]: e.target.value.replace(/\D/g, "").slice(0, max) } })
  const id = (k) => `${card.key}-${k}`
  const bad = card.kind === "payment" && !validNumber(f.number)
  return (
    <section className="space-y-3 rounded-lg border p-3">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Kind of card" className={`${selectCls} max-w-44`} value={card.kind}
          onChange={(e) => onChange({ ...card, kind: e.target.value })}>
          <option value="payment">Payment card</option>
          <option value="id">ID or student card</option>
        </select>
        <div className="ml-auto flex">
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange({ ...card, front: card.back, back: card.front })}>
            <ArrowLeftRight className="mr-1 h-4 w-4" />Swap sides
          </Button>
          {card.front && card.back && (
            <Button type="button" variant="ghost" size="sm" onClick={onSplit}><Split className="mr-1 h-4 w-4" />Not the same card</Button>
          )}
          <Button type="button" variant="ghost" size="icon" aria-label="Leave this card out" onClick={onRemove}><Trash2 className="h-4 w-4" /></Button>
        </div>
      </div>
      <div className="flex gap-3">
        <Side label="Front" canvas={card.front} onRotate={() => onChange({ ...card, front: rotate(card.front, 1) })} />
        <Side label="Back" canvas={card.back} onRotate={() => onChange({ ...card, back: rotate(card.back, 1) })} />
      </div>
      {others.length > 0 && (
        <select aria-label="Join with its other side" className={selectCls} value="" onChange={(e) => onJoin(e.target.value)}>
          <option value="">Join with its other side...</option>
          {others.map((o) => <option key={o.key} value={o.key}>Card {o.position}</option>)}
        </select>
      )}
      {card.kind === "id" ? (
        <div className="space-y-1">
          <Label htmlFor={id("name")}>Name for the file</Label>
          <Input id={id("name")} value={f.cardholder} onChange={set("cardholder")} />
          <p className="text-xs text-muted-foreground">
            Saved as one picture of both sides in Media &amp; Files, folder &quot;{ID_FOLDER}&quot;. Files there are private but not
            encrypted with your master password.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1 sm:col-span-2">
            <Label htmlFor={id("number")}>Card number</Label>
            <Input id={id("number")} inputMode="numeric" autoComplete="off" aria-invalid={bad} className="font-mono"
              value={f.number.replace(/(.{4})(?=.)/g, "$1 ")} onChange={digits("number", 19)} />
            {bad && <p className="text-xs text-destructive">Could not confirm this number. Please check it against the card.</p>}
          </div>
          <div className="space-y-1">
            <Label htmlFor={id("holder")}>Cardholder name</Label>
            <Input id={id("holder")} value={f.cardholder} onChange={set("cardholder")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor={id("bank")}>Issuing bank</Label>
            <Input id={id("bank")} maxLength={90} value={f.issuing_bank} onChange={set("issuing_bank")} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1"><Label htmlFor={id("m")}>Month</Label>
              <Input id={id("m")} inputMode="numeric" value={f.expiry_month} onChange={digits("expiry_month", 2)} /></div>
            <div className="space-y-1"><Label htmlFor={id("y")}>Year</Label>
              <Input id={id("y")} inputMode="numeric" value={f.expiry_year} onChange={digits("expiry_year", 4)} /></div>
            <div className="space-y-1"><Label htmlFor={id("cvv")}>CVV</Label>
              <Input id={id("cvv")} inputMode="numeric" autoComplete="off" value={f.cvv} onChange={digits("cvv", 4)} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1"><Label htmlFor={id("net")}>Network</Label>
              <select id={id("net")} className={selectCls} value={f.network} onChange={set("network")}>
                {CARD_NETWORKS.map((t) => <option key={t}>{t}</option>)}
              </select></div>
            <div className="space-y-1"><Label htmlFor={id("type")}>Type</Label>
              <select id={id("type")} className={selectCls} value={f.card_type} onChange={set("card_type")}>
                {CARD_TYPES.map((t) => <option key={t}>{t}</option>)}
              </select></div>
          </div>
          {saved && <p className="text-xs text-muted-foreground sm:col-span-2">Already saved as &quot;{saved.nickname}&quot;. Saving updates that card.</p>}
        </div>
      )}
    </section>
  )
}

const problem = (c) => {
  if (c.kind === "id") return c.front || c.back ? "" : "has no photo"
  const { number, expiry_month: m, expiry_year: y } = c.fields
  if (!validNumber(number)) return "needs a correct card number"
  if (!(Number(m) >= 1 && Number(m) <= 12 && Number(y) >= 2000 && Number(y) <= 2100)) return "needs the expiry month and year"
  return ""
}

function Scanner({ items, onSaved, onClose }) {
  const vault = useVault()
  const { user } = useAuth()
  const [stage, setStage] = useState("pick")
  const [shots, setShots] = useState([])
  const [progress, setProgress] = useState([0, 0])
  const [cards, setCards] = useState([])
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(null) // photos kept so a failed scan can be repeated
  const files = useRef(null)
  const alive = useRef(true)
  useEffect(warmUp, [])
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const scan = async (input) => {
    setStage("reading")
    setProgress([0, 0])
    setFailed(null)
    try {
      const photos = await collectPhotos(input)
      if (photos.length === 0) throw new Error("No photos found. Use JPG, PNG, WebP or a ZIP of them.")
      const found = await scanPhotos(photos, {
        names: [user?.user_metadata?.full_name].filter(Boolean),
        onProgress: (a, b) => alive.current && setProgress([a, b]),
      })
      if (!alive.current) return
      setCards(found)
      setStage("review")
    } catch (e) {
      if (!alive.current) return
      toast.error(e.message || "The photos could not be read")
      setFailed(input)
      setShots([])
      setStage("pick")
    }
  }

  const savedMatch = (c) => c.kind === "payment" && validNumber(c.fields.number) && items.find((i) =>
    i.last_four === c.fields.number.slice(-4) && i.network === c.fields.network &&
    i.expiry_month === Number(c.fields.expiry_month) && i.expiry_year === Number(c.fields.expiry_year))

  const savePayment = async (c) => {
    const old = savedMatch(c), f = c.fields
    const before = old ? await revealCard(vault, old) : {}
    return saveCard(vault, {
      id: old?.id, nickname: old?.nickname ?? `${f.issuing_bank || "Card"} ${titled(f.network)}`.trim(),
      card_type: f.card_type, network: f.network, issuing_bank: f.issuing_bank.trim(), last_four: f.number.slice(-4),
      expiry_month: f.expiry_month, expiry_year: f.expiry_year,
    }, {
      ...before, cardholder: f.cardholder.trim(), number: f.number, cvv: f.cvv,
      front: c.front ? jpeg(c.front) : before.front ?? null, back: c.back ? jpeg(c.back) : before.back ?? null,
    })
  }

  const saveId = async (c) => {
    const folder = (await listFolders()).find((x) => x.name === ID_FOLDER && !x.parent_id) ?? (await createFolder(ID_FOLDER))
    const name = `${fileSafe(c.fields.cardholder).slice(0, 100) || "ID card"} - ID card.jpg`
    await uploadDocument(new File([await bothSides(c.front, c.back)], name, { type: "image/jpeg" }), user.id, folder.id)
  }

  const saveAll = async () => {
    const wrong = cards.findIndex(problem)
    if (wrong >= 0) return toast.error(`Card ${wrong + 1} ${problem(cards[wrong])}`)
    setBusy(true)
    let left = cards, payment = 0, ids = 0
    try {
      for (const c of cards) {
        if (c.kind === "id") { await saveId(c); ids++ }
        else { onSaved(await savePayment(c)); payment++ }
        left = left.filter((x) => x !== c) // a retry must not save the same card twice
      }
      onClose()
    } catch (e) {
      setCards(left)
      toast.error(e.message)
    }
    setBusy(false)
    if (payment) toast.success(`Saved ${payment} payment card${payment > 1 ? "s" : ""}, encrypted`)
    if (ids) toast.success(`Saved ${ids} ID card${ids > 1 ? "s" : ""} in Media & Files`)
  }

  const replace = (key, next) => setCards((l) => l.flatMap((c) => (c.key === key ? next : [c])))
  const single = (c) => !c.front !== !c.back
  const join = (a, key) => {
    const b = cards.find((c) => c.key === key)
    const [front, back] = a.front && !b.front ? [a, b] : b.front && !a.front ? [b, a] : [a, b]
    const fields = { ...a.fields }
    for (const k of Object.keys(fields)) if (!fields[k] || fields[k] === "other") fields[k] = b.fields[k]
    if (!validNumber(fields.number) && validNumber(b.fields.number)) Object.assign(fields, { number: b.fields.number, network: b.fields.network })
    setCards((l) => l.filter((c) => c.key !== key).map((c) => (c.key === a.key
      ? { ...a, front: front.front ?? front.back, back: back.back ?? back.front, fields } : c)))
  }

  if (stage === "camera")
    return <CameraCapture count={shots.length} onShot={(s) => setShots((l) => [...l, s])} onDone={() => scan(shots)}
      onCancel={() => { setShots([]); setStage("pick") }} />

  if (stage === "reading")
    return (
      <div className="space-y-3 py-6" role="status">
        <p className="text-sm">{progress[1] ? `Reading card sides: ${progress[0]} of ${progress[1]}` : "Finding cards in the photos..."}</p>
        <Progress value={progress[1] ? (progress[0] / progress[1]) * 100 : 0} />
        <p className="text-xs text-muted-foreground">This can take up to a minute. Your photos stay on this device.</p>
      </div>
    )

  if (stage === "review")
    return (
      <div className="space-y-4">
        <p className="text-sm">Found {cards.length} card{cards.length === 1 ? "" : "s"}. Reading is not perfect, so check every field, especially the CVV and name.</p>
        {cards.map((c, i) => (
          <Found key={c.key} card={c} saved={savedMatch(c)}
            others={single(c) ? cards.map((o, n) => ({ ...o, position: n + 1 })).filter((o) => o.key !== c.key && single(o)) : []}
            onChange={(n) => replace(c.key, [n])} onRemove={() => replace(c.key, [])} onJoin={(k) => join(c, k)}
            onSplit={() => replace(c.key, [{ ...c, back: null }, { ...c, key: `${cards[i].key}b`, front: null }])} />
        ))}
        <Button className="w-full" disabled={busy || cards.length === 0} onClick={saveAll}>{busy ? "Saving..." : "Save all"}</Button>
      </div>
    )

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        Add photos of the front and back, one card or several per photo, or a ZIP. VaultX finds each card, matches its sides and
        fills in the details. Reading happens on this device.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button type="button" className="h-20" variant="outline" onClick={() => files.current?.click()}><ScanLine className="mr-2 h-5 w-5" />Upload photos or ZIP</Button>
        <Button type="button" className="h-20" variant="outline" onClick={() => setStage("camera")}><Camera className="mr-2 h-5 w-5" />Use camera</Button>
      </div>
      {failed && <Button type="button" className="w-full" onClick={() => scan(failed)}>Try again with the same photos</Button>}
      <input ref={files} type="file" multiple hidden accept="image/jpeg,image/png,image/webp,.zip,application/zip"
        onChange={(e) => { const l = [...e.target.files]; e.target.value = ""; if (l.length) scan(l) }} />
    </div>
  )
}

export default function ScanDialog({ open, items, onSaved, onClose }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader><DialogTitle>Scan cards</DialogTitle></DialogHeader>
        {open && <Scanner items={items} onSaved={onSaved} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
