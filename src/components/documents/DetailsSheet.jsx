import { useState } from "react"
import { Download, Eye, Share2, Star, X } from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { fmtBytes } from "@/lib/files"
const selectCls = "h-9 w-full rounded-md border bg-background px-2 text-sm"

function DetailsBody({
  doc, folders, tags, onUpdate, onAddTag, onRemoveTag, onPreview, onDownload, onShare,
}) {
  const [desc, setDesc] = useState(doc.description ?? "")
  const [tagInput, setTagInput] = useState("")

  return (
    <div className="space-y-5 p-4">
      <SheetHeader className="p-0">
        <SheetTitle className="break-all pr-6">{doc.name}</SheetTitle>
      </SheetHeader>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={onPreview}><Eye className="mr-1 h-4 w-4" />Preview</Button>
        <Button size="sm" variant="outline" onClick={onDownload}><Download className="mr-1 h-4 w-4" />Download</Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onUpdate(doc.id, { is_favorite: !doc.is_favorite })}
        >
          <Star className={`mr-1 h-4 w-4 ${doc.is_favorite ? "fill-yellow-400 text-yellow-400" : ""}`} />
          {doc.is_favorite ? "Favorited" : "Favorite"}
        </Button>
        <Button size="sm" variant="outline" onClick={onShare}><Share2 className="mr-1 h-4 w-4" />Share</Button>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="text-muted-foreground">Size</dt><dd>{fmtBytes(doc.size_bytes)}</dd>
        <dt className="text-muted-foreground">Type</dt><dd className="break-all">{doc.mime_type || "unknown"}</dd>
        <dt className="text-muted-foreground">Uploaded</dt><dd>{new Date(doc.created_at).toLocaleString()}</dd>
        <dt className="text-muted-foreground">Downloads</dt><dd>{doc.download_count}</dd>
        <dt className="text-muted-foreground">Last accessed</dt>
        <dd>{doc.last_accessed_at ? new Date(doc.last_accessed_at).toLocaleString() : "Never"}</dd>
      </dl>

      <div className="space-y-2">
        <p className="text-sm font-medium">Folder</p>
        <select
          aria-label="Folder"
          className={selectCls}
          value={doc.folder_id ?? ""}
          onChange={(e) => onUpdate(doc.id, { folder_id: e.target.value || null })}
        >
          <option value="">Root</option>
          {folders.map((f) => (
            <option key={f.id} value={f.id}>{f.name}</option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Description</p>
        <Textarea
          aria-label="Description"
          value={desc}
          rows={3}
          onChange={(e) => setDesc(e.target.value)}
          onBlur={() => desc !== (doc.description ?? "") && onUpdate(doc.id, { description: desc })}
        />
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">Tags</p>
        <div className="flex flex-wrap gap-1">
          {tags.map((t) => (
            <Badge key={t.id} variant="secondary" className="gap-1">
              {t.name}
              <button aria-label={`Remove tag ${t.name}`} onClick={() => onRemoveTag(doc.id, t.id)}><X className="h-3 w-3" /></button>
            </Badge>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            onAddTag(doc.id, tagInput)
            setTagInput("")
          }}
        >
          <Input aria-label="Add tag" placeholder="Add tag" value={tagInput} maxLength={50}
            onChange={(e) => setTagInput(e.target.value)} />
          <Button type="submit" variant="outline">Add</Button>
        </form>
      </div>
    </div>
  )
}

export default function DetailsSheet({
  doc, folders, tags, onClose, onUpdate, onAddTag, onRemoveTag, onPreview, onDownload, onShare,
}) {
  return (
    <Sheet open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        {doc && (
          <DetailsBody
            key={doc.id}
            doc={doc}
            folders={folders}
            tags={tags}
            onUpdate={onUpdate}
            onAddTag={onAddTag}
            onRemoveTag={onRemoveTag}
            onPreview={onPreview}
            onDownload={onDownload}
            onShare={onShare}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}