import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Eye, MailWarning, Trash2 } from "lucide-react"
import { fileAction, getFiles } from "@/lib/admin"
import { fmtBytes } from "@/lib/files"
import PreviewDialog from "@/components/documents/PreviewDialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const TEXT = {
  warning: "We found content in your VaultX account that may be harmful or against our rules. Please remove it within 24 hours. If you do not, we may delete it.",
  delete: "We removed a file from your VaultX account because it was harmful or against our rules. Please do not upload it again.",
}
const label = (f) => f.name ?? `.${f.file_type} file (name hidden)`

function MessageForm({ action, user, file, onDone, onCancel }) {
  const [message, setMessage] = useState(TEXT[action])
  const [busy, setBusy] = useState(false)
  const [failedMail, setFailedMail] = useState(false)
  const removing = action === "delete"

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await fileAction(action, { userId: user.id, documentId: file?.id, message })
      toast.success(`${removing ? "File deleted" : "Warning saved"}. ${r.emailed ? "Email sent." : "The user will see it in VaultX."}`)
      if (r.emailed) onDone()
      else setFailedMail(true)
    } catch (err) { toast.error(err.message) }
    setBusy(false)
  }

  if (failedMail) {
    const mail = `mailto:${encodeURIComponent(user.email)}?subject=${encodeURIComponent("VaultX: about your account")}&body=${encodeURIComponent(message)}`
    return (
      <div className="space-y-3 text-sm">
        <p>The user will see this message in VaultX, but the automatic email could not be sent.</p>
        <div className="flex gap-2">
          <Button render={<a href={mail} />} nativeButton={false}>Write the email myself</Button>
          <Button variant="outline" onClick={onDone}>Done</Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      {file && <p className="break-all">File: <strong>{label(file)}</strong></p>}
      {removing && (
        <p className="text-destructive">
          This permanently deletes the file from the user's account. It cannot be undone.
          {!file.last_warned_at && " This user has not been warned about this file yet."}
        </p>
      )}
      <div className="space-y-1">
        <Label htmlFor="admin-message">Message to {user.email}</Label>
        <Textarea id="admin-message" required rows={5} maxLength={2000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </div>
      <p className="text-xs text-muted-foreground">Sent by email and shown inside VaultX.</p>
      <div className="flex gap-2">
        <Button type="submit" variant={removing ? "destructive" : "default"} disabled={busy}>
          {busy ? "Working..." : removing ? "Delete file and tell user" : "Send warning"}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

function Body({ user, onChange }) {
  const [files, setFiles] = useState(null)
  const [step, setStep] = useState(null) // { action, file }
  const [preview, setPreview] = useState(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    getFiles(user.id)
      .then((f) => { if (!cancelled) setFiles(f) })
      .catch((e) => { if (!cancelled) { toast.error(e.message); setFiles([]) } })
    return () => { cancelled = true }
  }, [user.id, version])

  const title = !step ? `Files of ${user.name || user.email}`
    : step.action === "delete" ? "Delete file" : "Send a warning"

  return (
    <>
      <DialogHeader><DialogTitle className="break-all pr-6">{title}</DialogTitle></DialogHeader>
      {step ? (
        <MessageForm {...step} user={user} onCancel={() => setStep(null)}
          onDone={() => { setStep(null); setVersion((n) => n + 1); onChange() }} />
      ) : (
        <div className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="break-all text-muted-foreground">{user.email}</p>
            <Button size="sm" variant="outline" onClick={() => setStep({ action: "warning" })}>
              <MailWarning className="mr-1 h-4 w-4" />Warn user
            </Button>
          </div>
          {!user.accepted && <p>This user has not accepted the file notice yet, so names and previews are hidden. They will be asked the next time they open VaultX.</p>}
          {!files && <p role="status" className="text-muted-foreground">Loading...</p>}
          {files?.length === 0 && <p className="text-muted-foreground">No files.</p>}
          <ul className="divide-y">
            {files?.map((f) => (
              <li key={f.id} className="flex items-center gap-1 py-2 sm:gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" title={label(f)}>{label(f)}</p>
                  <p className="text-xs text-muted-foreground">
                    {f.file_type.toUpperCase()} · {fmtBytes(f.size_bytes)} · {new Date(f.created_at).toLocaleDateString()}
                    {f.last_warned_at && ` · warned ${new Date(f.last_warned_at).toLocaleDateString()}`}
                  </p>
                </div>
                <Button size="icon" variant="ghost" title="Preview" aria-label={`Preview ${label(f)}`} disabled={!f.accepted} onClick={() => setPreview(f)}><Eye className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" title="Warn" aria-label={`Warn about ${label(f)}`} onClick={() => setStep({ action: "warning", file: f })}><MailWarning className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" title="Delete" aria-label={`Delete ${label(f)}`} onClick={() => setStep({ action: "delete", file: f })}><Trash2 className="h-4 w-4 text-destructive" /></Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <PreviewDialog doc={preview} onClose={() => { setPreview(null); onChange() }}
        getUrl={(d) => fileAction("preview", { documentId: d.id }).then((r) => r.url)} />
    </>
  )
}

export default function UserFiles({ user, onClose, onChange }) {
  return (
    <Dialog open={!!user} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        {user && <Body key={user.id} user={user} onChange={onChange} />}
      </DialogContent>
    </Dialog>
  )
}
