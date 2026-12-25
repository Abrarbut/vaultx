import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { Lock, Pencil, Plus, Search, Star, Trash2 } from "lucide-react"
import { useVault } from "@/context/VaultContext"
import {
  CARD_TYPES, deleteCard, listCards, revealCard, saveCard, setCardFavorite,
} from "@/lib/cards"
import CardView from "@/components/cards/CardView"
import CardDialog from "@/components/cards/CardDialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"

const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"
const isExpired = (c) => {
  const now = new Date()
  return c.expiry_year < now.getFullYear() ||
    (c.expiry_year === now.getFullYear() && c.expiry_month < now.getMonth() + 1)
}

export default function Cards() {
  const vault = useVault()
  const unlocked = vault.status === "unlocked"
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [dialog, setDialog] = useState(null)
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

  useEffect(() => { if (!unlocked) { setView(null); setDialog(null) } }, [unlocked])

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

  const save = async (row, meta, secrets) => {
    try {
      upsert(await saveCard(vault, { id: row?.id, ...meta }, secrets))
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
        <Button onClick={() => setDialog({ row: null, secrets: {} })}><Plus className="mr-2 h-4 w-4" />Add card</Button>
      </div>
      <p className="text-sm text-muted-foreground">Card numbers and CVV are encrypted with your master password. Click a card to open it.</p>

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

      <CardView view={view} onClose={() => setView(null)} />
      <CardDialog dialog={dialog} onClose={() => setDialog(null)} onSave={save} />
    </div>
  )
}