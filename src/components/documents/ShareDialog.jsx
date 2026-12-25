import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Copy } from "lucide-react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createShare, listShares, revokeShare } from "@/lib/shares"

const selectCls = "h-9 w-full rounded-md border bg-background px-2 text-sm"

function status(s) {
  if (s.revoked_at) return "Revoked"
  if (new Date(s.expires_at) <= new Date()) return "Expired"
  return "Active"
}

function ShareBody({ doc }) {
  const [shares, setShares] = useState([])
  const [hours, setHours] = useState(24)
  const [allowDownload, setAllowDownload] = useState(true)
  const [password, setPassword] = useState("")
  const [confirmed, setConfirmed] = useState(false)
  const [newUrl, setNewUrl] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    listShares(doc.id).then(setShares).catch((e) => toast.error(e.message))
  }, [doc.id])

  useEffect(() => {
    let cancelled = false
    listShares(doc.id)
      .then((data) => { if (!cancelled) setShares(data) })
      .catch((e) => { if (!cancelled) toast.error(e.message) })
    return () => { cancelled = true }
  }, [doc.id])

  const create = async () => {
    setBusy(true)
    try {
      const { url } = await createShare(doc.id, {
        hours: Number(hours), allowDownload, password: password || null,
      })
      setNewUrl(url)
      setPassword("")
      load()
    } catch (e) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (id) => {
    try { await revokeShare(id); load() } catch (e) { toast.error(e.message) }
  }

  const copy = async () => {
    await navigator.clipboard.writeText(newUrl)
    toast.success("Link copied")
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="truncate">Share "{doc.name}"</DialogTitle>
      </DialogHeader>

      <div className="space-y-3">
        <div className="space-y-1">
          <p className="text-sm font-medium">Expires in</p>
          <select aria-label="Expires in" className={selectCls} value={hours} onChange={(e) => setHours(e.target.value)}>
            <option value={1}>1 hour</option>
            <option value={24}>1 day</option>
            <option value={168}>7 days</option>
            <option value={720}>30 days</option>
          </select>
        </div>

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={allowDownload}
            onChange={(e) => setAllowDownload(e.target.checked)} />
          Allow download (otherwise view-only, best effort)
        </label>

        <div className="space-y-1">
          <p className="text-sm font-medium">Password (optional)</p>
          {/* "new-password" stops the browser from filling in the login password here */}
          <Input aria-label="Password (optional)" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)} />
          This document is non-sensitive and safe to share by link.
        </label>

        <Button className="w-full" disabled={!confirmed || busy} onClick={create}>
          {busy ? "Creating..." : "Create link"}
        </Button>
      </div>

      {newUrl && (
        <div className="space-y-1 rounded-md border p-3">
          <p className="text-xs text-muted-foreground">
            Copy this now. It will not be shown again.
          </p>
          <div className="flex gap-2">
            <Input aria-label="Share link URL" readOnly value={newUrl} onFocus={(e) => e.target.select()} />
            <Button variant="outline" size="icon" aria-label="Copy link" onClick={copy}><Copy className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium">Existing links</p>
        {shares.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
        {shares.map((s) => {
          const st = status(s)
          return (
            <div key={s.id} className="flex items-center justify-between gap-2 rounded-md border p-2 text-xs">
              <div>
                <p className="font-medium">
                  {st} · {s.allow_download ? "download" : "view-only"}
                  {s.password_hash ? " · password" : ""}
                </p>
                <p className="text-muted-foreground">
                  Expires {new Date(s.expires_at).toLocaleString()} · {s.access_count} access(es)
                </p>
              </div>
              {st === "Active" && (
                <Button size="sm" variant="outline" onClick={() => revoke(s.id)}>Revoke</Button>
              )}
            </div>
          )
        })}
      </div>
    </>
  )
}

export default function ShareDialog({ doc, onClose }) {
  return (
    <Dialog open={!!doc} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        {doc && <ShareBody key={doc.id} doc={doc} />}
      </DialogContent>
    </Dialog>
  )
}