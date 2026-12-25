import { useEffect, useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { getPreviewUrl } from "@/lib/documents"
import { previewKind } from "@/lib/files"

function PreviewBody({ doc, getUrl }) {
  const [url, setUrl] = useState(null)
  const [text, setText] = useState("")
  const [error, setError] = useState(null)
  const kind = previewKind(doc.name)

  useEffect(() => {
    let cancelled = false
    getUrl(doc)
      .then(async (u) => {
        if (cancelled) return
        setUrl(u)
        if (previewKind(doc.name) === "text") {
          const res = await fetch(u)
          const t = await res.text()
          if (!cancelled) setText(t.slice(0, 200_000))
        }
      })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one link per opened file
  }, [doc])

  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate">{doc.name}</DialogTitle>
      </DialogHeader>
      <div className="max-h-[70vh] overflow-auto">
        {error && <p className="text-sm text-destructive">{error}</p>}
        {!url && !error && <p className="text-sm text-muted-foreground">Loading...</p>}
        {url && kind === "image" && (
          <img src={url} alt={doc.name} className="mx-auto max-h-[65vh] object-contain" />
        )}
        {url && kind === "pdf" && (
          <iframe src={url} title={doc.name} className="h-[65vh] w-full" />
        )}
        {url && kind === "text" && (
          <pre className="whitespace-pre-wrap break-words text-sm">{text}</pre>
        )}
        {url && !kind && (
          <p className="text-sm text-muted-foreground">
            No preview for this file type. <a href={url} download className="underline">Download it</a> to open it on your device.
          </p>
        )}
        {url && kind === "audio" && <audio controls src={url} className="w-full" />}
        {url && kind === "video" && <video controls src={url} className="max-h-[65vh] w-full" />}
      </div>
    </>
  )
}

export default function PreviewDialog({ doc, onClose, getUrl = getPreviewUrl }) {
  return (
    <Dialog open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-4xl">
        {doc && <PreviewBody key={doc.id} doc={doc} getUrl={getUrl} />}
      </DialogContent>
    </Dialog>
  )
}