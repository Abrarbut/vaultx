import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Camera, Lock, Pencil, Plus, ScanLine, Search, Star, Trash2 } from "lucide-react"
import { useVault } from "@/context/VaultContext"
import {
  CARD_TYPES, deleteCard, listCards, revealCard, saveCard, setCardFavorite,
} from "@/lib/cards"
import { CARD_NETWORKS, scanCard } from "@/lib/ocr"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const selectCls = "h-9 w-full rounded-md border bg-background px-2 text-sm"
const EMPTY = {
  nickname: "", card_type: "debit", network: "visa", issuing_bank: "", last_four: "",
  expiry_month: "", expiry_year: "", cardholder: "", country: "", billing: "", notes: "",
}

const isExpired = (c) => {
  const now = new Date()
  return c.expiry_year < now.getFullYear() ||
    (c.expiry_year === now.getFullYear() && c.expiry_month < now.getMonth() + 1)
}

function CardDialog({ dialog, onClose, onSave }) {
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [scanning, setScanning] = useState(false)
  const fileRef = useRef(null)
  const camRef = useRef(null)

  useEffect(() => {
    if (!dialog) return
    const { row, secrets } = dialog
    setF(
      row
        ? {
            nickname: row.nickname, card_type: row.card_type, network: row.network,
            issuing_bank: row.issuing_bank ?? "", last_four: row.last_four,
            expiry_month: String(row.expiry_month), expiry_year: String(row.expiry_year),
            cardholder: secrets.cardholder ?? "", country: secrets.country ?? "",
            billing: secrets.billing ?? "", notes: secrets.notes ?? "",
          }
        : EMPTY
    )
  }, [dialog])

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const onLast4 = (e) => {
    const digits = e.target.value.replace(/\D/g, "")
    if (digits.length > 4) toast.info("Only the last 4 digits are kept")
    setF((x) => ({ ...x, last_four: digits.slice(-4) }))
  }

  const scan = async (file) => {
    if (!file) return
    setScanning(true)
    try {
      const r = await scanCard(file)
      if (!r.last_four && !r.expiry_month) toast.error("Could not read the card. Enter details manually.")
      else {
        setF((x) => ({ ...x, ...r }))
        toast.success("Review the extracted details before saving")
      }
    } catch {
      toast.error("Scan failed. Enter details manually.")
    } finally {
      setScanning(false) // image is not stored anywhere
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    if (f.last_four.length !== 4) return toast.error("Enter exactly 4 digits")
    setBusy(true)
    await onSave(dialog.row, f)
    setBusy(false)
  }

  return (
    <Dialog open={!!dialog} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{dialog?.row ? "Edit card" : "New card"}</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 rounded-md border p-3">
          <p className="text-xs text-muted-foreground">
            Optional: scan the front of the card. Reading happens in your browser, the image is
            discarded, and only the last 4 digits, network and expiry are kept. Check every field after.
          </p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" size="sm" disabled={scanning}
              onClick={() => fileRef.current?.click()}>
              <ScanLine className="mr-1 h-4 w-4" />{scanning ? "Reading..." : "Upload image"}
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={scanning}
              onClick={() => camRef.current?.click()}>
              <Camera className="mr-1 h-4 w-4" />Camera
            </Button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden
            onChange={(e) => { scan(e.target.files[0]); e.target.value = "" }} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" hidden
            onChange={(e) => { scan(e.target.files[0]); e.target.value = "" }} />
        </div>

        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1">
            <Label>Nickname</Label>
            <Input required maxLength={100} value={f.nickname} onChange={set("nickname")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>Type</Label>
              <select aria-label="Type" className={selectCls} value={f.card_type} onChange={set("card_type")}>
                {CARD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Network</Label>
              <select aria-label="Network" className={selectCls} value={f.network} onChange={set("network")}>
                {CARD_NETWORKS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Last 4 digits</Label>
              <Input required inputMode="numeric" autoComplete="off" maxLength={19}
                value={f.last_four} onChange={onLast4} />
            </div>
            <div className="space-y-1">
              <Label>Issuing bank</Label>
              <Input maxLength={100} value={f.issuing_bank} onChange={set("issuing_bank")} />
            </div>
            <div className="space-y-1">
              <Label>Expiry month</Label>
              <Input required type="number" min={1} max={12} value={f.expiry_month}
                onChange={set("expiry_month")} />
            </div>
            <div className="space-y-1">
              <Label>Expiry year</Label>
              <Input required type="number" min={2000} max={2100} placeholder="2028"
                value={f.expiry_year} onChange={set("expiry_year")} />
            </div>
          </div>
          <div className="space-y-1">
            <Label>Cardholder name (encrypted)</Label>
            <Input value={f.cardholder} onChange={set("cardholder")} />
          </div>
          <div className="space-y-1">
            <Label>Country (encrypted)</Label>
            <Input value={f.country} onChange={set("country")} />
          </div>
          <div className="space-y-1">
            <Label>Billing info (encrypted)</Label>
            <Textarea rows={2} value={f.billing} onChange={set("billing")} />
          </div>
          <div className="space-y-1">
            <Label>Notes (encrypted)</Label>
            <Textarea rows={2} value={f.notes} onChange={set("notes")} />
          </div>
          <p className="text-xs text-muted-foreground">
            Never enter the full card number, CVV, PIN or OTP here.
          </p>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Encrypting..." : "Save"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function Cards() {
  const vault = useVault()
  const unlocked = vault.status === "unlocked"
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState(null)
  const [details, setDetails] = useState({})
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [favOnly, setFavOnly] = useState(false)

  useEffect(() => {
    listCards()
      .then(setItems)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { if (!unlocked) { setDetails({}); setDialog(null) } }, [unlocked])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(
      (c) =>
        (typeFilter === "all" || c.card_type === typeFilter) &&
        (!favOnly || c.is_favorite) &&
        (!q || c.nickname.toLowerCase().includes(q) || (c.issuing_bank ?? "").toLowerCase().includes(q) || c.last_four.includes(q))
    )
  }, [items, search, typeFilter, favOnly])

  if (!unlocked)
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Payment Cards</h1>
        <Card className="max-w-lg">
          <CardContent className="flex items-center gap-3 pt-6">
            <Lock className="h-5 w-5 shrink-0" />
            <p className="text-sm">
              The vault is locked. <Link to="/security" className="underline">Unlock it in Security Center</Link>.
            </p>
          </CardContent>
        </Card>
      </div>
    )

  const openEdit = async (row) => {
    try { setDialog({ row, secrets: await revealCard(vault, row) }) }
    catch (e) { toast.error(e.message) }
  }

  const save = async (row, f) => {
    try {
      const saved = await saveCard(
        vault,
        {
          id: row?.id, nickname: f.nickname.trim(), card_type: f.card_type, network: f.network,
          issuing_bank: f.issuing_bank.trim(), last_four: f.last_four,
          expiry_month: f.expiry_month, expiry_year: f.expiry_year,
        },
        { cardholder: f.cardholder, country: f.country, billing: f.billing, notes: f.notes }
      )
      setItems((l) => (row ? l.map((x) => (x.id === saved.id ? saved : x)) : [...l, saved]))
      setDialog(null)
      toast.success("Saved")
    } catch (e) { toast.error(e.message) }
  }

  const toggleFav = async (row) => {
    try {
      const u = await setCardFavorite(row.id, !row.is_favorite)
      setItems((l) => l.map((x) => (x.id === u.id ? u : x)))
    } catch (e) { toast.error(e.message) }
  }

  const remove = async (row) => {
    if (!confirm(`Delete "${row.nickname}"?`)) return
    try {
      await deleteCard(row.id)
      setItems((l) => l.filter((x) => x.id !== row.id))
    } catch (e) { toast.error(e.message) }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">Payment Cards</h1>
          {items.length > 0 && <Badge variant="secondary" className="text-xs">{items.length}</Badge>}
        </div>
        <Button onClick={() => setDialog({ row: null, secrets: {} })}>
          <Plus className="mr-2 h-4 w-4" />Add
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">Masked records only. Full numbers and CVV are never stored.</p>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search cards" className="pl-9" placeholder="Search nickname, bank, last 4" value={search}
            onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label="Filter by type" className={selectCls} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
          <option value="all">All types</option>
          {CARD_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <Button aria-label="Show favorites only" variant={favOnly ? "default" : "outline"} size="icon" onClick={() => setFavOnly((v) => !v)}>
          <Star className="h-4 w-4" />
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">{items.length === 0 ? "No cards yet." : "No cards match your filters."}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {visible.map((c) => (
            <div key={c.id} className="rounded-xl border bg-muted/40 p-4">
              <div className="flex items-start justify-between">
                <div className="min-w-0">
                  <p className="truncate font-medium">{c.nickname}</p>
                  <p className="truncate text-xs text-muted-foreground">{c.issuing_bank || "No bank"}</p>
                </div>
                <div className="flex shrink-0">
                  <Button aria-label="Favorite" variant="ghost" size="icon" onClick={() => toggleFav(c)}>
                    <Star className={`h-4 w-4 ${c.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`} />
                  </Button>
                  <Button aria-label="Edit" variant="ghost" size="icon" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button>
                  <Button aria-label="Delete" variant="ghost" size="icon" onClick={() => remove(c)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <p className="my-3 font-mono text-lg tracking-wider">•••• •••• •••• {c.last_four}</p>
              <div className="flex flex-wrap items-center gap-1">
                <Badge variant="outline">{c.card_type}</Badge>
                <Badge variant="outline">{c.network}</Badge>
                <span className="ml-auto text-sm">
                  {String(c.expiry_month).padStart(2, "0")}/{c.expiry_year}
                </span>
                {isExpired(c) && <Badge variant="destructive">Expired</Badge>}
              </div>
            </div>
          ))}
        </div>
      )}

      <CardDialog dialog={dialog} onClose={() => setDialog(null)} onSave={save} />
    </div>
  )
}