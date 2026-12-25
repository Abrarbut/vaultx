import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { Copy, Eye, EyeOff, Pencil, Plus, Search, Star, Trash2 } from "lucide-react"
import { useVault } from "@/context/VaultContext"
import VaultWait from "@/components/VaultWait"
import {
  ENVIRONMENTS, SECRET_TYPES, deleteSecret, listSecrets, revealSecret, saveSecret, setSecretFavorite,
} from "@/lib/secrets"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"
const EMPTY = {
  name: "", provider: "", secret_type: "api_key", environment: "development",
  project: "", description: "", expires_at: "", tags: "", value: "",
}
const parseTags = (s) =>
  [...new Set(s.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10)

function expiry(d) {
  if (!d) return null
  const days = Math.ceil((new Date(`${d}T23:59:59`) - new Date()) / 864e5)
  if (days < 0) return ["Expired", "destructive"]
  if (days <= 30) return [`Expires in ${days}d`, "secondary"]
  return [`Expires ${d}`, "outline"]
}

function SecretDialog({ dialog, onClose, onSave }) {
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!dialog) return
    const { row, value } = dialog
    setF(
      row
        ? {
            name: row.name, provider: row.provider ?? "", secret_type: row.secret_type,
            environment: row.environment, project: row.project ?? "",
            description: row.description ?? "", expires_at: row.expires_at ?? "",
            tags: row.tags.join(", "), value: value ?? "",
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
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{dialog?.row ? "Edit secret" : "New secret"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="secr-name">Name</Label>
            <Input id="secr-name" required maxLength={255} value={f.name} onChange={set("name")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="secr-provider">Provider</Label>
              <Input id="secr-provider" maxLength={100} placeholder="GitHub, AWS..." value={f.provider} onChange={set("provider")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="secr-project">Project</Label>
              <Input id="secr-project" maxLength={100} value={f.project} onChange={set("project")} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="secr-type">Type</Label>
              <select id="secr-type" aria-label="Type" className={`${selectCls} w-full`} value={f.secret_type} onChange={set("secret_type")}>
                {SECRET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="secr-environment">Environment</Label>
              <select id="secr-environment" aria-label="Environment" className={`${selectCls} w-full`} value={f.environment} onChange={set("environment")}>
                {ENVIRONMENTS.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="secr-secret-value-encrypted">Secret value (encrypted)</Label>
            <Textarea id="secr-secret-value-encrypted"
              required rows={5} autoComplete="off" spellCheck={false}
              className="font-mono text-xs" value={f.value} onChange={set("value")}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="secr-expiration-date">Expiration date</Label>
            <Input id="secr-expiration-date" type="date" value={f.expires_at} onChange={set("expires_at")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="secr-description-not-encrypted">Description (not encrypted)</Label>
            <Textarea id="secr-description-not-encrypted" rows={2} maxLength={1000} value={f.description} onChange={set("description")} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="secr-tags-comma-separated">Tags (comma separated)</Label>
            <Input id="secr-tags-comma-separated" value={f.tags} onChange={set("tags")} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Encrypting..." : "Save"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function Secrets() {
  const vault = useVault()
  const ready = vault.status === "ready"

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [env, setEnv] = useState("all")
  const [project, setProject] = useState("all")
  const [favOnly, setFavOnly] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [revealed, setRevealed] = useState({})

  useEffect(() => {
    listSecrets()
      .then(setItems)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  const projects = useMemo(() => [...new Set(items.map((i) => i.project).filter(Boolean))].sort(), [items])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(
      (s) =>
        (env === "all" || s.environment === env) &&
        (project === "all" || s.project === project) &&
        (!favOnly || s.is_favorite) &&
        (!q ||
          s.name.toLowerCase().includes(q) ||
          (s.provider ?? "").toLowerCase().includes(q) ||
          (s.project ?? "").toLowerCase().includes(q) ||
          s.tags.some((t) => t.includes(q)))
    )
  }, [items, search, env, project, favOnly])

  if (!ready) return <VaultWait title="Developer Secrets" />

  const hide = (id) => setRevealed((r) => { const { [id]: _, ...rest } = r; return rest })

  const openEdit = async (row) => {
    try { setDialog({ row, value: await revealSecret(vault, row) }) }
    catch (e) { toast.error(e.message) }
  }

  const save = async (row, f) => {
    try {
      const saved = await saveSecret(
        vault,
        {
          id: row?.id, name: f.name.trim(), provider: f.provider.trim(), secret_type: f.secret_type,
          environment: f.environment, project: f.project.trim(), description: f.description.trim(),
          expires_at: f.expires_at, tags: parseTags(f.tags),
        },
        f.value
      )
      setItems((l) => (row ? l.map((x) => (x.id === saved.id ? saved : x)) : [...l, saved]))
      hide(saved.id)
      setDialog(null)
      toast.success("Saved")
    } catch (e) { toast.error(e.message) }
  }

  const copy = async (row) => {
    try {
      await navigator.clipboard.writeText(await revealSecret(vault, row))
      toast.success("Copied. Clipboard clears in 30 seconds.")
      setTimeout(() => navigator.clipboard.writeText("").catch(() => {}), 30000)
    } catch (e) { toast.error(e.message) }
  }

  const toggleReveal = async (row) => {
    if (revealed[row.id] !== undefined) return hide(row.id)
    try {
      const v = await revealSecret(vault, row)
      setRevealed((r) => ({ ...r, [row.id]: v }))
      setTimeout(() => hide(row.id), 15000)
    } catch (e) { toast.error(e.message) }
  }

  const toggleFav = async (row) => {
    try {
      const u = await setSecretFavorite(row.id, !row.is_favorite)
      setItems((l) => l.map((x) => (x.id === u.id ? u : x)))
    } catch (e) { toast.error(e.message) }
  }

  const remove = async (row) => {
    if (!confirm(`Delete "${row.name}"? This cannot be undone.`)) return
    try {
      await deleteSecret(row.id)
      setItems((l) => l.filter((x) => x.id !== row.id))
    } catch (e) { toast.error(e.message) }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">Developer Secrets</h1>
          {items.length > 0 && <Badge variant="secondary" className="text-xs">{items.length}</Badge>}
        </div>
        <Button onClick={() => setDialog({ row: null, value: "" })}><Plus className="mr-2 h-4 w-4" />Add</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-auto sm:min-w-48 sm:flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input type="search" autoComplete="off" aria-label="Search secrets" className="pl-9" placeholder="Search name, provider, project, tag" value={search}
            onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select aria-label="Filter by environment" className={`${selectCls} min-w-44 flex-1 sm:flex-none`} value={env} onChange={(e) => setEnv(e.target.value)}>
          <option value="all">All environments</option>
          {ENVIRONMENTS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select aria-label="Filter by project" className={`${selectCls} min-w-32 flex-1 sm:flex-none`} value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="all">All projects</option>
          {projects.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <Button aria-label="Show favorites only" variant={favOnly ? "default" : "outline"} size="icon" onClick={() => setFavOnly((v) => !v)}>
          <Star className="h-4 w-4" />
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading...</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No secrets found.</p>
      ) : (
        <div className="space-y-2">
          {visible.map((s) => {
            const ex = expiry(s.expires_at)
            return (
              <div key={s.id} className="rounded-xl border bg-card p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                  <div className="min-w-0 sm:flex-1">
                    <p className="truncate font-medium">{s.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[s.provider, s.project].filter(Boolean).join(" · ") || "No provider or project"}
                    </p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge variant={s.environment === "production" ? "destructive" : "outline"}>
                        {s.environment}
                      </Badge>
                      <Badge variant="outline">{s.secret_type}</Badge>
                      {ex && <Badge variant={ex[1]}>{ex[0]}</Badge>}
                      {s.tags.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}
                    </div>
                    {s.description && <p className="mt-1 text-xs text-muted-foreground">{s.description}</p>}
                    {revealed[s.id] !== undefined && (
                      <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded bg-muted p-2 text-xs">
                        {revealed[s.id]}
                      </pre>
                    )}
                  </div>
                  <div className="-mb-1 flex justify-between border-t pt-1 sm:mb-0 sm:justify-end sm:border-0 sm:pt-0">
                    <Button variant="ghost" size="icon" title="Copy" aria-label="Copy" onClick={() => copy(s)}>
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" title="Reveal" aria-label="Reveal" onClick={() => toggleReveal(s)}>
                      {revealed[s.id] !== undefined ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </Button>
                    <Button variant="ghost" size="icon" title="Favorite" aria-label="Favorite" onClick={() => toggleFav(s)}>
                      <Star className={`h-4 w-4 ${s.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`} />
                    </Button>
                    <Button variant="ghost" size="icon" title="Edit" aria-label="Edit" onClick={() => openEdit(s)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" title="Delete" aria-label="Delete" onClick={() => remove(s)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <SecretDialog dialog={dialog} onClose={() => setDialog(null)} onSave={save} />
    </div>
  )
}