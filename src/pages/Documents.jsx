import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"
import { ChevronRight, FolderPlus, IdCard, LayoutGrid, List, Search, Star, Upload } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import {
    addTagToDocument, createFolder, deleteDocument, deleteFolder, downloadDocument,
    listDocuments, listDocumentTags, listFolders, listTags, removeTagFromDocument,
    renameFolder, updateDocument, uploadDocument,
} from "@/lib/documents"
import { TYPE_FILTERS, typeCategory, validateFile } from "@/lib/files"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import PreviewDialog from "@/components/documents/PreviewDialog"
import PromptDialog from "@/components/documents/PromptDialog"
import DetailsSheet from "@/components/documents/DetailsSheet"
import { DocItem, FolderItem } from "@/components/documents/DocItem"
import IdCardDialog from "@/components/cards/IdCardDialog"
import { NOTICE } from "@/components/Notices"
import ShareDialog from "@/components/documents/ShareDialog"

const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"


export default function Documents({ title = "Documents", only = null }) {
    const { user } = useAuth()
    const [params] = useSearchParams()
    const inputRef = useRef(null)

    const [shareDoc, setShareDoc] = useState(null)
    const [idOpen, setIdOpen] = useState(false)

    const [docs, setDocs] = useState([])
    const [folders, setFolders] = useState([])
    const [tags, setTags] = useState([])
    const [docTags, setDocTags] = useState([])
    const [loading, setLoading] = useState(true)

    const [folderId, setFolderId] = useState(null)
    const [search, setSearch] = useState(params.get("q") ?? "")
    useEffect(() => { setSearch(params.get("q") ?? "") }, [params])
    const [typeFilter, setTypeFilter] = useState("all")
    const [tagFilter, setTagFilter] = useState("")
    const [favOnly, setFavOnly] = useState(false)
    const [sort, setSort] = useState("date-desc")
    const [view, setView] = useState("list")

    const [uploads, setUploads] = useState([])
    const [dragging, setDragging] = useState(false)
    const [preview, setPreview] = useState(null)
    const [selectedId, setSelectedId] = useState(null)
    const [prompt, setPrompt] = useState(null)

    const load = async () => {
        try {
            const [d, f, t, dt] = await Promise.all([
                listDocuments(), listFolders(), listTags(), listDocumentTags(),
            ])
            setDocs(d); setFolders(f); setTags(t); setDocTags(dt)
        } catch (e) {
            toast.error(e.message)
        } finally {
            setLoading(false)
        }
    }
    useEffect(() => {
        let cancelled = false
        Promise.all([
            listDocuments(), listFolders(), listTags(), listDocumentTags(),
        ])
            .then(([d, f, t, dt]) => {
                if (cancelled) return
                setDocs(d); setFolders(f); setTags(t); setDocTags(dt)
            })
            .catch((e) => {
                if (!cancelled) toast.error(e.message)
            })
            .finally(() => {
                if (!cancelled) setLoading(false)
            })
        return () => { cancelled = true }
    }, [])

    // ---------- derived ----------
    const crumbs = useMemo(() => {
        const out = []
        let f = folders.find((x) => x.id === folderId)
        while (f) {
            out.unshift(f)
            f = folders.find((x) => x.id === f.parent_id)
        }
        return out
    }, [folders, folderId])

    const filtering = !!(search.trim() || typeFilter !== "all" || tagFilter || favOnly || only)

    const visibleDocs = useMemo(() => {
        const q = search.trim().toLowerCase()
        const list = docs.filter(
            (d) =>
                (filtering || d.folder_id === folderId) &&
                (!only || only.includes(typeCategory(d.name))) &&
                d.name.toLowerCase().includes(q) &&
                (typeFilter === "all" || typeCategory(d.name) === typeFilter) &&
                (!tagFilter || docTags.some((x) => x.document_id === d.id && x.tag_id === tagFilter)) &&
                (!favOnly || d.is_favorite)
        )
        const [key, dir] = sort.split("-")
        const m = dir === "asc" ? 1 : -1
        return list.sort((a, b) => {
            if (key === "name") return a.name.localeCompare(b.name) * m
            if (key === "size") return (a.size_bytes - b.size_bytes) * m
            return (new Date(a.created_at) - new Date(b.created_at)) * m
        })
    }, [docs, docTags, folderId, search, typeFilter, tagFilter, favOnly, sort, filtering, only])

    const visibleFolders = filtering ? [] : folders.filter((f) => f.parent_id === folderId)
    const selected = docs.find((d) => d.id === selectedId) ?? null
    const selectedTags = selected
        ? tags.filter((t) => docTags.some((x) => x.document_id === selected.id && x.tag_id === t.id))
        : []

    // ---------- actions ----------
    const handleFiles = async (fileList) => {
        for (const file of Array.from(fileList)) {
            const err = validateFile(file)
            if (err) { toast.error(`${file.name}: ${err}`); continue }
            const id = crypto.randomUUID()
            setUploads((u) => [...u, { id, name: file.name, progress: 0 }])
            try {
                const doc = await uploadDocument(file, user.id, folderId, (p) =>
                    setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: p } : x)))
                )
                setDocs((d) => [doc, ...d])
                toast.success(only && !only.includes(typeCategory(file.name)) ? `${file.name} was saved in Documents` : `Uploaded ${file.name}`)
            } catch (e) {
                toast.error(`${file.name}: ${e.message}`)
            } finally {
                setUploads((u) => u.filter((x) => x.id !== id))
            }
        }
    }

    const patchDoc = async (id, patch) => {
        try {
            const updated = await updateDocument(id, patch)
            setDocs((d) => d.map((x) => (x.id === id ? updated : x)))
        } catch (e) {
            toast.error(e.message)
        }
    }

    const removeDoc = async (doc) => {
        if (!confirm(`Delete "${doc.name}"? This cannot be undone.`)) return
        try {
            await deleteDocument(doc)
            setDocs((d) => d.filter((x) => x.id !== doc.id))
            setDocTags((t) => t.filter((x) => x.document_id !== doc.id))
            if (selectedId === doc.id) setSelectedId(null)
            toast.success("Deleted")
        } catch (e) {
            toast.error(e.message)
        }
    }

    const onDownload = (doc) => downloadDocument(doc).catch((e) => toast.error(e.message))

    const renameDoc = (doc) =>
        setPrompt({ title: "Rename file", initial: doc.name, submit: (v) => patchDoc(doc.id, { name: v }) })

    const newFolder = () =>
        setPrompt({
            title: "New folder",
            submit: async (v) => {
                try {
                    const f = await createFolder(v, folderId)
                    setFolders((x) => [...x, f])
                } catch (e) { toast.error(e.message) }
            },
        })

    const renameFolderPrompt = (f) =>
        setPrompt({
            title: "Rename folder",
            initial: f.name,
            submit: async (v) => {
                try {
                    const u = await renameFolder(f.id, v)
                    setFolders((x) => x.map((y) => (y.id === f.id ? u : y)))
                } catch (e) { toast.error(e.message) }
            },
        })

    const removeFolder = async (f) => {
        if (!confirm(`Delete folder "${f.name}" and its subfolders? Files inside move to the root.`)) return
        try {
            await deleteFolder(f.id)
            setFolderId(null)
            await load()
        } catch (e) { toast.error(e.message) }
    }

    const addTag = async (docId, name) => {
        try {
            const tag = await addTagToDocument(docId, name, user.id)
            setTags((t) => (t.some((x) => x.id === tag.id) ? t : [...t, tag]))
            setDocTags((dt) =>
                dt.some((x) => x.document_id === docId && x.tag_id === tag.id)
                    ? dt
                    : [...dt, { document_id: docId, tag_id: tag.id }]
            )
        } catch (e) { toast.error(e.message) }
    }

    const removeTag = async (docId, tagId) => {
        try {
            await removeTagFromDocument(docId, tagId)
            setDocTags((dt) => dt.filter((x) => !(x.document_id === docId && x.tag_id === tagId)))
        } catch (e) { toast.error(e.message) }
    }

    // ---------- render ----------
    const itemProps = (d) => ({
        doc: d,
        view,
        onPreview: () => setPreview(d),
        onDownload: () => onDownload(d),
        onDetails: () => setSelectedId(d.id),
        onRename: () => renameDoc(d),
        onFavorite: () => patchDoc(d.id, { is_favorite: !d.is_favorite }),
        onShare: () => setShareDoc(d),
        onDelete: () => removeDoc(d),
    })

    const gridCls = view === "grid" ? "grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4" : "space-y-2"
    const empty = !loading && visibleDocs.length === 0 && visibleFolders.length === 0

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="text-2xl font-semibold">{title}</h1>
                <div className="flex gap-2">
                    {!only && <Button variant="outline" onClick={newFolder}><FolderPlus className="mr-2 h-4 w-4" />New folder</Button>}
                    {only?.includes("image") && (
                        <Button variant="outline" onClick={() => setIdOpen(true)}><IdCard className="mr-2 h-4 w-4" />Add ID card</Button>
                    )}
                    <Button onClick={() => inputRef.current?.click()}><Upload className="mr-2 h-4 w-4" />Upload</Button>
                </div>
            </div>

            {/* breadcrumbs */}
            <nav className="flex flex-wrap items-center gap-1 text-sm">
                <button className="underline" onClick={() => setFolderId(null)}>All files</button>
                {crumbs.map((c) => (
                    <span key={c.id} className="flex items-center gap-1">
                        <ChevronRight className="h-4 w-4 text-muted-foreground" />
                        <button className="underline" onClick={() => setFolderId(c.id)}>{c.name}</button>
                    </span>
                ))}
            </nav>

            {/* toolbar */}
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-full sm:w-auto sm:min-w-48 sm:flex-1">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input type="search" autoComplete="off" aria-label="Search by filename" className="pl-9" placeholder="Search by filename (all folders)" value={search}
                        onChange={(e) => setSearch(e.target.value)} />
                </div>
                <select aria-label="Filter by type" className={`${selectCls} min-w-28 flex-1 sm:flex-none`} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                    {TYPE_FILTERS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
                <select aria-label="Filter by tag" className={`${selectCls} min-w-28 flex-1 sm:flex-none`} value={tagFilter} onChange={(e) => setTagFilter(e.target.value)}>
                    <option value="">All tags</option>
                    {tags.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <select aria-label="Sort" className={`${selectCls} min-w-28 flex-1 sm:flex-none`} value={sort} onChange={(e) => setSort(e.target.value)}>
                    <option value="date-desc">Newest</option>
                    <option value="date-asc">Oldest</option>
                    <option value="name-asc">Name A-Z</option>
                    <option value="name-desc">Name Z-A</option>
                    <option value="size-desc">Largest</option>
                    <option value="size-asc">Smallest</option>
                </select>
                <Button aria-label="Show favorites only" variant={favOnly ? "default" : "outline"} size="icon" onClick={() => setFavOnly((v) => !v)}>
                    <Star className="h-4 w-4" />
                </Button>
                <Button aria-label="Switch between list and grid view" variant="outline" size="icon" onClick={() => setView(view === "list" ? "grid" : "list")}>
                    {view === "list" ? <LayoutGrid className="h-4 w-4" /> : <List className="h-4 w-4" />}
                </Button>
            </div>

            {/* drop zone + hidden input */}
            <div
                onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files) }}
                className={`rounded-lg border-2 border-dashed p-4 text-center text-sm text-muted-foreground ${dragging ? "border-primary bg-muted" : ""
                    }`}
            >
                Drag and drop files here to upload{crumbs.length ? ` into "${crumbs[crumbs.length - 1].name}"` : ""} (max 50 MB each)
                <span className="mt-1 block text-xs">{NOTICE}</span>
                <input ref={inputRef} type="file" multiple hidden
                    onChange={(e) => { handleFiles(e.target.files); e.target.value = "" }} />
            </div>

            {uploads.map((u) => (
                <div key={u.id} className="space-y-1">
                    <div className="flex justify-between text-sm">
                        <span className="truncate">{u.name}</span><span>{u.progress}%</span>
                    </div>
                    <Progress value={u.progress} />
                </div>
            ))}

            {/* listing */}
            {loading ? (
                <p className="text-sm text-muted-foreground">Loading...</p>
            ) : empty ? (
                <p className="text-sm text-muted-foreground">
                    {filtering ? "No files match your filters." : "This folder is empty."}
                </p>
            ) : (
                <div className={gridCls}>
                    {visibleFolders.map((f) => (
                        <FolderItem
                            key={f.id}
                            folder={f}
                            view={view}
                            onOpen={() => setFolderId(f.id)}
                            onRename={() => renameFolderPrompt(f)}
                            onDelete={() => removeFolder(f)}
                        />
                    ))}
                    {visibleDocs.map((d) => <DocItem key={d.id} {...itemProps(d)} />)}
                </div>
            )}

            <PreviewDialog doc={preview} onClose={() => setPreview(null)} />
            <IdCardDialog open={idOpen} onClose={() => setIdOpen(false)} onSaved={(d) => { setDocs((l) => [d, ...l]); setPreview(d) }} />
            <PromptDialog prompt={prompt} onClose={() => setPrompt(null)} />
            <ShareDialog
                doc={shareDoc}
                onClose={() => setShareDoc(null)}
            />
            <DetailsSheet
                doc={selected}
                folders={folders}
                tags={selectedTags}
                onClose={() => setSelectedId(null)}
                onUpdate={patchDoc}
                onAddTag={addTag}
                onRemoveTag={removeTag}
                onPreview={() => { setPreview(selected); setSelectedId(null) }}
                onDownload={() => onDownload(selected)}
                onShare={() => { setShareDoc(selected); setSelectedId(null) }}
            />
        </div>
    )
}