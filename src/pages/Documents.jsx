import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { Download, Eye, FileText, Upload } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { listDocuments, uploadDocument, downloadDocument } from "@/lib/documents"
import { fmtBytes, validateFile } from "@/lib/files"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import PreviewDialog from "@/components/documents/PreviewDialog"

export default function Documents() {
  const { user } = useAuth()
  const inputRef = useRef(null)
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploads, setUploads] = useState([])
  const [dragging, setDragging] = useState(false)
  const [preview, setPreview] = useState(null)

  useEffect(() => {
    listDocuments()
      .then(setDocs)
      .catch((e) => toast.error(e.message))
      .finally(() => setLoading(false))
  }, [])

  const handleFiles = async (fileList) => {
    for (const file of Array.from(fileList)) {
      const err = validateFile(file)
      if (err) {
        toast.error(`${file.name}: ${err}`)
        continue
      }
      const id = crypto.randomUUID()
      setUploads((u) => [...u, { id, name: file.name, progress: 0 }])
      try {
        const doc = await uploadDocument(file, user.id, (p) =>
          setUploads((u) => u.map((x) => (x.id === id ? { ...x, progress: p } : x)))
        )
        setDocs((d) => [doc, ...d])
        toast.success(`Uploaded ${file.name}`)
      } catch (e) {
        toast.error(`${file.name}: ${e.message}`)
      } finally {
        setUploads((u) => u.filter((x) => x.id !== id))
      }
    }
  }

  const onDownload = (doc) =>
    downloadDocument(doc).catch((e) => toast.error(e.message))

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Documents</h1>

      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFiles(e.dataTransfer.files)
        }}
        className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-8 text-center ${
          dragging ? "border-primary bg-muted" : ""
        }`}
      >
        <Upload className="h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Drag and drop files here, or</p>
        <Button onClick={() => inputRef.current?.click()}>Choose files</Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            handleFiles(e.target.files)
            e.target.value = ""
          }}
        />
        <p className="text-xs text-muted-foreground">Max 50 MB per file</p>
      </div>

      {uploads.length > 0 && (
        <div className="space-y-3">
          {uploads.map((u) => (
            <div key={u.id} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="truncate">{u.name}</span>
                <span>{u.progress}%</span>
              </div>
              <Progress value={u.progress} />
            </div>
          ))}
        </div>
      )}

      <div className="rounded-lg border">
        {loading ? (
          <p className="p-4 text-sm text-muted-foreground">Loading...</p>
        ) : docs.length === 0 ? (
          <p className="p-4 text-sm text-muted-foreground">No documents yet.</p>
        ) : (
          <ul className="divide-y">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-3 p-3">
                <FileText className="h-5 w-5 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{d.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {fmtBytes(d.size_bytes)} · {new Date(d.created_at).toLocaleDateString()}
                  </p>
                </div>
                <Button variant="ghost" size="icon" onClick={() => setPreview(d)}>
                  <Eye className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" onClick={() => onDownload(d)}>
                  <Download className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <PreviewDialog doc={preview} onClose={() => setPreview(null)} />
    </div>
  )
}