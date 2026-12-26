import { useEffect, useMemo, useRef, useState } from "react"
import { toast } from "sonner"
import Markdown from "react-markdown"
import { ArrowLeft, Download, Eye, Pencil, Plus, Search, Star, Trash2 } from "lucide-react"
import { useVault } from "@/context/VaultContext"
import VaultWait from "@/components/VaultWait"
import {
  deleteNote, listNotes, revealNote, saveNote, setNoteFavorite,
} from "@/lib/notes"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"

const wordCount = (s) => s.trim() ? s.trim().split(/\s+/).length : 0
const charCount = (s) => s.length

function exportNote(title, body) {
  const blob = new Blob([body], { type: "text/markdown" })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = `${title.replace(/[^a-zA-Z0-9._-]/g, "_")}.md`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"
const parseTags = (s) =>
  [...new Set(s.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 10)

const mdCls =
  "space-y-2 text-sm [&_h1]:text-2xl [&_h1]:font-semibold [&_h2]:text-xl [&_h2]:font-semibold " +
  "[&_h3]:font-semibold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 " +
  "[&_pre]:overflow-auto [&_pre]:rounded [&_pre]:bg-muted [&_pre]:p-3 [&_code]:font-mono " +
  "[&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3"

const store = (vault, draft) =>
  saveNote(
    vault,
    {
      id: draft.id,
      title: draft.title.trim() || "Untitled",
      folder: draft.folder.trim(),
      tags: parseTags(draft.tags),
    },
    draft.body
  )

export default function Notes() {
  const vault = useVault()
  const ready = vault.status === "ready"
  const ver = useRef(0)

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [folder, setFolder] = useState("all")
  const [favOnly, setFavOnly] = useState(false)
  const [draft, setDraft] = useState(null) // { id, title, folder, tags, body }
  const [dirty, setDirty] = useState(false)
  const [status, setStatus] = useState("")
  const [preview, setPreview] = useState(false)

  useEffect(() => {
    listNotes()
      .then(setItems)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  const flush = async () => {
    const v = ver.current
    setStatus("Saving...")
    const saved = await store(vault, draft)
    setItems((l) => l.map((x) => (x.id === saved.id ? saved : x)))
    if (ver.current === v) setDirty(false)
    setStatus("Saved")
  }

  // Autosave
  useEffect(() => {
    if (!dirty || !draft) return
    const t = setTimeout(() => {
      flush().catch((e) => { setStatus("Save failed"); toast.error(e.message) })
    }, 1500)
    return () => clearTimeout(t)
  }, [draft, dirty])

  // Leaving the page before the autosave: save at once, or ask before closing the tab.
  const unsaved = useRef(null)
  useEffect(() => { unsaved.current = dirty && draft ? { vault, draft } : null })
  useEffect(() => {
    const ask = (e) => { if (unsaved.current) e.preventDefault() }
    window.addEventListener("beforeunload", ask)
    return () => {
      window.removeEventListener("beforeunload", ask)
      const u = unsaved.current
      if (u) store(u.vault, u.draft).catch((e) => toast.error(`The note was not saved: ${e.message}`))
    }
  }, [])

  const folders = useMemo(
    () => [...new Set(items.map((n) => n.folder).filter(Boolean))].sort(),
    [items]
  )

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter(
      (n) =>
        (folder === "all" || n.folder === folder) &&
        (!favOnly || n.is_favorite) &&
        (!q || n.title.toLowerCase().includes(q) || n.tags.some((t) => t.includes(q)))
    )
  }, [items, search, folder, favOnly])

  if (!ready) return <VaultWait title="Secure Notes" />

  const edit = (k) => (e) => {
    ver.current++
    setDraft((d) => ({ ...d, [k]: e.target.value }))
    setDirty(true)
  }

  const guard = async () => {
    if (dirty && draft) {
      try { await flush() } catch (e) { toast.error(e.message); return false }
    }
    return true
  }

  const open = async (n) => {
    if (n.id === draft?.id || !(await guard())) return
    try {
      const body = await revealNote(vault, n)
      setDraft({ id: n.id, title: n.title, folder: n.folder ?? "", tags: n.tags.join(", "), body })
      setDirty(false); setStatus(""); setPreview(false)
    } catch (e) { toast.error(e.message) }
  }

  const create = async () => {
    if (!(await guard())) return
    try {
      const saved = await saveNote(vault, { title: "Untitled", folder: "", tags: [] }, "")
      setItems((l) => [saved, ...l])
      setDraft({ id: saved.id, title: saved.title, folder: "", tags: "", body: "" })
      setDirty(false); setStatus(""); setPreview(false)
    } catch (e) { toast.error(e.message) }
  }

  const toggleFav = async (n) => {
    try {
      const u = await setNoteFavorite(n.id, !n.is_favorite)
      setItems((l) => l.map((x) => (x.id === u.id ? u : x)))
    } catch (e) { toast.error(e.message) }
  }

  const remove = async (n) => {
    if (!confirm(`Delete "${n.title}"? This cannot be undone.`)) return
    try {
      await deleteNote(n.id)
      setItems((l) => l.filter((x) => x.id !== n.id))
      if (draft?.id === n.id) { setDraft(null); setDirty(false) }
    } catch (e) { toast.error(e.message) }
  }

  const current = items.find((n) => n.id === draft?.id)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-semibold">Secure Notes</h1>
          {items.length > 0 && <Badge variant="secondary" className="text-xs">{items.length}</Badge>}
        </div>
        <Button onClick={create}><Plus className="mr-2 h-4 w-4" />New note</Button>
      </div>

      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        {/* list */}
        <div className={`space-y-2 ${draft ? "hidden md:block" : ""}`}>
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input type="search" autoComplete="off" aria-label="Search notes" className="pl-9" placeholder="Search title or tag" value={search}
              onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <select aria-label="Filter by folder" className={`${selectCls} flex-1`} value={folder} onChange={(e) => setFolder(e.target.value)}>
              <option value="all">All folders</option>
              {folders.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <Button aria-label="Show favorites only" variant={favOnly ? "default" : "outline"} size="icon" onClick={() => setFavOnly((v) => !v)}>
              <Star className="h-4 w-4" />
            </Button>
          </div>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading...</p>
          ) : visible.length === 0 ? (
            <p className="text-sm text-muted-foreground">No notes.</p>
          ) : (
            visible.map((n) => (
              <div key={n.id} onClick={() => open(n)}
                className={`cursor-pointer rounded-lg border p-3 hover:bg-muted ${
                  n.id === draft?.id ? "bg-muted" : ""
                }`}>
                <div className="flex items-start gap-1">
                  <p className="min-w-0 flex-1 truncate text-sm font-medium">{n.title}</p>
                  {n.is_favorite && <Star className="h-4 w-4 shrink-0 fill-yellow-400 text-yellow-400" />}
                  {/* Here as well as in the editor, so a note that cannot be opened can still be deleted */}
                  <Button aria-label={`Delete ${n.title}`} variant="ghost" size="icon" className="-my-2 -mr-2 shrink-0"
                    onClick={(e) => { e.stopPropagation(); remove(n) }}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {n.folder ? `${n.folder} · ` : ""}{new Date(n.updated_at).toLocaleDateString()}
                </p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {n.tags.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}
                </div>
              </div>
            ))
          )}
        </div>

        {/* editor */}
        <div className={draft ? "" : "hidden md:block"}>
          {!draft ? (
            <p className="text-sm text-muted-foreground">Select a note or create a new one.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Button aria-label="Back to list" variant="ghost" size="icon" className="md:hidden"
                  onClick={async () => { if (await guard()) setDraft(null) }}>
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Input aria-label="Title" className="text-base font-medium" placeholder="Title (not encrypted)"
                  maxLength={255} value={draft.title} onChange={edit("title")} />
                <Button variant="outline" size="icon" title={preview ? "Edit" : "Preview"}
                  onClick={() => setPreview((p) => !p)}>
                  {preview ? <Pencil className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
                {current && (
                  <>
                    <Button aria-label="Favorite" variant="ghost" size="icon" onClick={() => toggleFav(current)}>
                      <Star className={`h-4 w-4 ${current.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`} />
                    </Button>
                    <Button aria-label="Delete" variant="ghost" size="icon" onClick={() => remove(current)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input aria-label="Folder" placeholder="Folder (not encrypted)" maxLength={100}
                  value={draft.folder} onChange={edit("folder")} />
                <Input aria-label="Tags" placeholder="Tags, comma separated" value={draft.tags} onChange={edit("tags")} />
              </div>
              {preview ? (
                <div className={`min-h-[50vh] rounded-md border p-3 ${mdCls}`}>
                  <Markdown
                    components={{
                      a: (p) => <a {...p} target="_blank" rel="noopener noreferrer" />,
                    }}
                  >
                    {draft.body || "*Nothing to preview*"}
                  </Markdown>
                </div>
              ) : (
                <textarea
                  className="min-h-[50vh] w-full rounded-md border bg-background p-3 font-mono text-sm"
                  placeholder="Write in Markdown. Body is encrypted."
                  spellCheck={false}
                  value={draft.body}
                  onChange={edit("body")}
                />
              )}
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>{dirty && status !== "Saving..." ? "Unsaved changes..." : status}</span>
                <div className="flex items-center gap-3">
                  <span>{wordCount(draft.body)} words · {charCount(draft.body)} chars</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 text-xs"
                    onClick={() => exportNote(draft.title, draft.body)}
                  >
                    <Download className="mr-1 h-3 w-3" />Export .md
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}