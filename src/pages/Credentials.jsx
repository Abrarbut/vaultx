import { useEffect, useMemo, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import {
  Copy, Eye, EyeOff, Lock, Pencil, Plus, Search, Sparkles, Star, Trash2, User,
} from "lucide-react"
import { useVault } from "@/context/VaultContext"
import {
  CATEGORIES, deleteCredential, listCredentials, revealSecrets, saveCredential, setFavorite,
} from "@/lib/credentials"
import { generatePassword } from "@/lib/password"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"

const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"
const EMPTY = { name: "", url: "", category: "other", tags: "", username: "", password: "", notes: "" }
const parseTags = (s) =>
  [...new Set(s.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10)

function CredentialDialog({ dialog, onClose, onSave }) {
  const [f, setF] = useState(EMPTY)
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!dialog) return
    const { row, secrets } = dialog
    setShow(false)
    setF(
      row
        ? {
            name: row.name, url: row.url ?? "", category: row.category,
            tags: row.tags.join(", "), username: secrets.username ?? "",
            password: secrets.password ?? "", notes: secrets.notes ?? "",
          }
        : EMPTY
    )
  }, [dialog])

  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    await onSave(dialog.row, f)
    setBusy(false)
  }

  return (
    <Dialog open={!!dialog} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{dialog?.row ? "Edit credential" : "New credential"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1">
            <Label>Service / website</Label>
            <Input required maxLength={255} value={f.name} onChange={set("name")} />
          </div>
          <div className="space-y-1">
            <Label>URL</Label>
            <Input type="url" placeholder="https://" maxLength={2048} value={f.url} onChange={set("url")} />
          </div>
          <div className="space-y-1">
            <Label>Category</Label>
            <select aria-label="Category" className={`${selectCls} w-full`} value={f.category} onChange={set("category")}>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <Label>Username or email</Label>
            <Input autoComplete="off" value={f.username} onChange={set("username")} />
          </div>
          <div className="space-y-1">
            <Label>Password</Label>
            <div className="flex gap-2">
              <Input
                type={show ? "text" : "password"} autoComplete="new-password"
                value={f.password} onChange={set("password")}
              />
              <Button type="button" variant="outline" size="icon" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((s) => !s)}>
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </Button>
              <Button
                type="button" variant="outline"
                onClick={() => { setF((x) => ({ ...x, password: generatePassword(20) })); setShow(true) }}
              >
                <Sparkles className="mr-1 h-4 w-4" />Generate
              </Button>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Notes</Label>
            <Textarea rows={3} value={f.notes} onChange={set("notes")} />
          </div>
          <div className="space-y-1">
            <Label>Tags (comma separated)</Label>
            <Input value={f.tags} onChange={set("tags")} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Encrypting..." : "Save"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function Credentials() {
  const vault = useVault()
  const unlocked = vault.status === "unlocked"

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [favOnly, setFavOnly] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [revealed, setRevealed] = useState({}) // id -> password

  useEffect(() => {
    listCredentials()
      .then(setItems)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  // Hide everything again when the vault locks
  useEffect(() => { if (!unlocked) { setRevealed({}); setDialog(null) } }, [unlocked])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(
      (c) =>
        (category === "all" || c.category === category) &&
        (!favOnly || c.is_favorite) &&
        (!q ||
          c.name.toLowerCase().includes(q) ||
          (c.url ?? "").toLowerCase().includes(q) ||
          c.tags.some((t) => t.includes(q)))
    )
  }, [items, search, category, favOnly])

  if (!unlocked)
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Credentials</h1>
        <Card className="max-w-lg">
          <CardContent className="flex items-center gap-3 pt-6">
            <Lock className="h-5 w-5 shrink-0" />
            <p className="text-sm">
              The vault is locked. <Link to="/security" className="underline">Unlock it in Security Center</Link> to
              view or add credentials.
            </p>
          </CardContent>
        </Card>
      </div>
    )

  const openNew = () => setDialog({ row: null, secrets: {} })

  const openEdit = async (row) => {
    try { setDialog({ row, secrets: await revealSecrets(vault, row) }) }
    catch (e) { toast.error(e.message) }
  }

  const save = async (row, f) => {
    try {
      const saved = await saveCredential(
        vault,
        { id: row?.id, name: f.name.trim(), url: f.url.trim(), category: f.category, tags: parseTags(f.tags) },
        { username: f.username, password: f.password, notes: f.notes }
      )
      setItems((l) => (row ? l.map((x) => (x.id === saved.id ? saved : x)) : [...l, saved]))
      setRevealed((r) => { const { [saved.id]: _, ...rest } = r; return rest })
      setDialog(null)
      toast.success("Saved")
    } catch (e) { toast.error(e.message) }
  }

  const copy = async (row, field) => {
    try {
      const s = await revealSecrets(vault, row)
      await navigator.clipboard.writeText(s[field] ?? "")
      toast.success(`${field} copied. Clipboard clears in 30 seconds.`)
      setTimeout(() => navigator.clipboard.writeText("").catch(() => {}), 30000)
    } catch (e) { toast.error(e.message) }
  }

  const toggleReveal = async (row) => {
    if (revealed[row.id] !== undefined)
      return setRevealed((r) => { const { [row.id]: _, ...rest } = r; return rest })
    try {
      const s = await revealSecrets(vault, row)
      setRevealed((r) => ({ ...r, [row.id]: s.password ?? "" }))
      setTimeout(() => setRevealed((r) => { const { [row.id]: _, ...rest } = r; return rest }), 15000)
    } catch (e) { toast.error(e.message) }
  }

  const toggleFav = async (row) => {
    try {
      const u = await setFavorite(row.id, !row.is_favorite)
      setItems((l) => l.map((x) => (x.id === u.id ? u : x)))
    } catch (e) { toast.error(e.message) }
  }

  const remove = async (row) => {
    if (!confirm(`Delete "${row.name}"? This cannot be undone.`)) return
    try {
      await deleteCredential(row.id)
      setItems((l) => l.filter((x) => x.id !== row.id))
    } catch (e) { toast.error(e.message) }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">Credentials</h1>
          {items.length > 0 && (
            <Badge variant="secondary" className="text-xs">{items.length}</Badge>
          )}
        </div>
        <Button onClick={openNew}><Plus className="mr-2 h-4 w-4" />Add</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input aria-label="Search credentials" className="pl-9" placeholder="Search name, URL or tag" value={search}
            onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label="Filter by category" className={selectCls} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <Button aria-label="Show favorites only" variant={favOnly ? "default" : "outline"} size="icon" onClick={() => setFavOnly((v) => !v)}>
          <Star className="h-4 w-4" />
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No credentials found.</p>
      ) : (
        <div className="space-y-2">
          {visible.map((c) => (
            <div key={c.id} className="rounded-lg border p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  {c.url && <p className="truncate text-xs text-muted-foreground">{c.url}</p>}
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge variant="outline">{c.category}</Badge>
                    {c.tags.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}
                  </div>
                  {revealed[c.id] !== undefined && (
                    <code className="mt-2 block break-all rounded bg-muted p-2 text-sm">
                      {revealed[c.id] || "(empty)"}
                    </code>
                  )}
                </div>
                <div className="flex flex-wrap justify-end">
                  <Button variant="ghost" size="icon" title="Copy username" onClick={() => copy(c, "username")}>
                    <User className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Copy password" onClick={() => copy(c, "password")}>
                    <Copy className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Reveal password" onClick={() => toggleReveal(c)}>
                    {revealed[c.id] !== undefined ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                  <Button variant="ghost" size="icon" title="Favorite" onClick={() => toggleFav(c)}>
                    <Star className={`h-4 w-4 ${c.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`} />
                  </Button>
                  <Button variant="ghost" size="icon" title="Edit" onClick={() => openEdit(c)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" title="Delete" onClick={() => remove(c)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <CredentialDialog dialog={dialog} onClose={() => setDialog(null)} onSave={save} />
    </div>
  )
}