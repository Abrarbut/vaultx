import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { TriangleAlert } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export const NOTICE = "The VaultX admin can view and remove uploaded files to stop harmful content."

/** The one-time notice about file checks, and any warnings from the admin. */
export default function Notices() {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let cancelled = false
    supabase.rpc("my_notices").then(({ data: d }) => { if (!cancelled) setData(d) })
    return () => { cancelled = true }
  }, [])
  if (!data) return null

  const accept = async () => {
    setBusy(true)
    const { error } = await supabase.rpc("accept_notice")
    setBusy(false)
    if (error) return toast.error(error.message)
    setData((d) => ({ ...d, accepted: true }))
  }
  const read = async (id) => {
    const { error } = await supabase.rpc("read_warning", { warning_id: id })
    if (error) return toast.error(error.message)
    setData((d) => ({ ...d, warnings: d.warnings.filter((w) => w.id !== id) }))
  }

  return (
    <>
      {data.warnings.map((w) => (
        <div key={w.id} role="alert" className="mb-4 flex flex-wrap items-start gap-3 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <div className="min-w-48 flex-1 space-y-1">
            <p className="font-medium">{w.kind === "removed" ? "The VaultX admin removed a file" : "Warning from the VaultX admin"}</p>
            {w.file_name && <p className="break-all">File: {w.file_name}</p>}
            <p className="whitespace-pre-wrap break-words">{w.message}</p>
            <p className="text-xs text-muted-foreground">{new Date(w.created_at).toLocaleString()}</p>
          </div>
          <Button size="sm" variant="outline" onClick={() => read(w.id)}>I understand</Button>
        </div>
      ))}
      <Dialog open={!data.accepted}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader><DialogTitle>Before you continue</DialogTitle></DialogHeader>
          <div className="space-y-3 text-sm">
            <p><strong>{NOTICE}</strong></p>
            <p>This covers the files in Documents, Media & Files and Archives, including files you uploaded earlier. The admin page cannot open your passwords, secrets, cards or notes.</p>
            <p><Link to="/privacy" className="underline">Read the Privacy page</Link></p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" onClick={accept} disabled={busy}>I accept</Button>
            <Button variant="outline" onClick={() => supabase.auth.signOut({ scope: "local" })}>Sign out</Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
