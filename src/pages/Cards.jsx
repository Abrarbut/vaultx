import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Lock, Pencil, Plus, ScanLine, Search, Star, Trash2 } from "lucide-react"
import { useVault } from "@/context/VaultContext"
import {
  CARD_NETWORKS, CARD_TYPES, deleteCard, listCards, revealCard, saveCard, setCardFavorite,
} from "@/lib/cards"
import { validNumber } from "@/lib/cardText"
import CardView from "@/components/cards/CardView"
import ScanDialog from "@/components/cards/ScanDialog"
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
  expiry_month: "", expiry_year: "", cardholder: "", country: "", billing: "", notes: "", number: "", cvv: "",
}

const isExpired = (c) => {
  const now = new Date()
  return c.expiry_year < now.getFullYear() ||
    (c.expiry_year === now.getFullYear() && c.expiry_month < now.getMonth() + 1)
}

function CardDialog({ dialog, onClose, onSave }) {
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)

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
            number: secrets.number ?? "", cvv: secrets.cvv ?? "",
          }
        : EMPTY
    )
  }, [dialog])

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const digits = (k, max) => (e) => setF((x) => ({ ...x, [k]: e.target.value.replace(/\D/g, "").slice(0, max) }))
  const onNumber = (e) => {
    const number = e.target.value.replace(/\D/g, "").slice(0, 19)
    setF((x) => ({ ...x, number, last_four: number.length >= 13 ? number.slice(-4) : x.last_four }))
  }

  const submit = async (e) => {
    e.preventDefault()
    if (f.number && !validNumber(f.number)) return toast.error("That card number is not valid. Check the digits.")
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
              <Input required inputMode="numeric" autoComplete="off"
                value={f.last_four} onChange={digits("last_four", 4)} />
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
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1">
              <Label htmlFor="card-number">Card number (encrypted, optional)</Label>
              <Input id="card-number" inputMode="numeric" autoComplete="off" className="font-mono"
                value={f.number.replace(/(.{4})(?=.)/g, "$1 ")} onChange={onNumber} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="card-cvv">CVV</Label>
              <Input id="card-cvv" inputMode="numeric" autoComplete="off" value={f.cvv} onChange={digits("cvv", 4)} />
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
            Never save a PIN or one-time code here.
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
  const [scanOpen, setScanOpen] = useState(false)
  const [view, setView] = useState(null)
  const [search, setSearch] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [favOnly, setFavOnly] = useState(false)

  useEffect(() => {
    listCards()
      .then(setItems)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => { if (!unlocked) { setView(null); setScanOpen(false); setDialog(null) } }, [unlocked])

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

  const openView = async (row) => {
    try { setView({ row, secrets: await revealCard(vault, row) }) }
    catch (e) { toast.error(e.message) }
  }

  const upsert = (saved) => setItems((l) => (l.some((x) => x.id === saved.id) ? l.map((x) => (x.id === saved.id ? saved : x)) : [...l, saved]))

  const save = async (row, f) => {
    try {
      const saved = await saveCard(
        vault,
        {
          id: row?.id, nickname: f.nickname.trim(), card_type: f.card_type, network: f.network,
          issuing_bank: f.issuing_bank.trim(), last_four: f.last_four,
          expiry_month: f.expiry_month, expiry_year: f.expiry_year,
        },
        {
          ...dialog.secrets, cardholder: f.cardholder, country: f.country, billing: f.billing, notes: f.notes,
          number: f.number, cvv: f.cvv,
        }
      )
      upsert(saved)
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
        <div className="flex gap-2">
          <Button onClick={() => setScanOpen(true)}><ScanLine className="mr-2 h-4 w-4" />Scan cards</Button>
          <Button variant="outline" onClick={() => setDialog({ row: null, secrets: {} })}>
            <Plus className="mr-2 h-4 w-4" />Add by hand
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Card numbers, CVV and photos are encrypted with your master password. Click a card to see both sides.</p>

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
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => openView(c)}>
                  <span className="block truncate font-medium">{c.nickname}</span>
                  <span className="block truncate text-xs text-muted-foreground">{c.issuing_bank || "No bank"}</span>
                </button>
                <div className="flex shrink-0">
                  <Button aria-label="Favorite" variant="ghost" size="icon" onClick={() => toggleFav(c)}>
                    <Star className={`h-4 w-4 ${c.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`} />
                  </Button>
                  <Button aria-label="Edit" variant="ghost" size="icon" onClick={() => openEdit(c)}><Pencil className="h-4 w-4" /></Button>
                  <Button aria-label="Delete" variant="ghost" size="icon" onClick={() => remove(c)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              </div>
              <button type="button" aria-label={`Open ${c.nickname}`} onClick={() => openView(c)}
                className="my-3 block w-full text-left font-mono text-lg tracking-wider">•••• •••• •••• {c.last_four}</button>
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

      <ScanDialog open={scanOpen} items={items} onSaved={upsert} onClose={() => setScanOpen(false)} />
      <CardView view={view} onClose={() => setView(null)} />
      <CardDialog dialog={dialog} onClose={() => setDialog(null)} onSave={save} />
    </div>
  )
}