import { Download, Eye, FileText, Folder, Info, MoreVertical, Pencil, Share2, Star, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { fmtBytes } from "@/lib/files"

function Menu({ children }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Actions" onClick={(e) => e.stopPropagation()} />}>
        <MoreVertical className="h-4 w-4" />
      </DropdownMenuTrigger>
      {/* Without this, choosing an action would also click the row behind the menu. */}
      <DropdownMenuContent align="end" className="w-40" onClick={(e) => e.stopPropagation()}>{children}</DropdownMenuContent>
    </DropdownMenu>
  )
}

export function FolderItem({ folder, view, onOpen, onRename, onDelete }) {
  return (
    <div
      onClick={onOpen}
      className={`flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-3 hover:bg-muted ${
        view === "grid" ? "min-w-0 flex-col text-center [&>div]:w-full" : ""
      }`}
    >
      <Folder className="h-6 w-6 shrink-0 text-primary" />
      <p className="min-w-0 flex-1 truncate text-sm font-medium">{folder.name}</p>
      <Menu>
        <DropdownMenuItem onClick={onRename}><Pencil className="mr-2 h-4 w-4" />Rename</DropdownMenuItem>
        <DropdownMenuItem onClick={onDelete}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
      </Menu>
    </div>
  )
}

export function DocItem({ doc, view, onPreview, onDownload, onDetails, onRename, onFavorite, onShare, onDelete }) {
  return (
    <div
      onClick={onDetails}
      className={`flex cursor-pointer items-center gap-3 rounded-xl border bg-card p-3 hover:bg-muted ${
        view === "grid" ? "min-w-0 flex-col text-center [&>div]:w-full" : ""
      }`}
    >
      <FileText className="h-6 w-6 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{doc.name}</p>
        <p className="text-xs text-muted-foreground">
          {fmtBytes(doc.size_bytes)} · {new Date(doc.created_at).toLocaleDateString()}
        </p>
      </div>
      {doc.is_favorite && <Star className="h-4 w-4 shrink-0 fill-yellow-400 text-yellow-400" />}
      <Menu>
        <DropdownMenuItem onClick={onPreview}><Eye className="mr-2 h-4 w-4" />Preview</DropdownMenuItem>
        <DropdownMenuItem onClick={onDownload}><Download className="mr-2 h-4 w-4" />Download</DropdownMenuItem>
        <DropdownMenuItem onClick={onDetails}><Info className="mr-2 h-4 w-4" />Details</DropdownMenuItem>
        <DropdownMenuItem onClick={onRename}><Pencil className="mr-2 h-4 w-4" />Rename</DropdownMenuItem>
        <DropdownMenuItem onClick={onFavorite}>
          <Star className="mr-2 h-4 w-4" />{doc.is_favorite ? "Unfavorite" : "Favorite"}
        </DropdownMenuItem>
        {onShare && <DropdownMenuItem onClick={onShare}><Share2 className="mr-2 h-4 w-4" />Share</DropdownMenuItem>}
        <DropdownMenuItem onClick={onDelete}><Trash2 className="mr-2 h-4 w-4" />Delete</DropdownMenuItem>
      </Menu>
    </div>
  )
}