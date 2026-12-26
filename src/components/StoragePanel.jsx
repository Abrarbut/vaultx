import { useEffect, useState } from "react"
import { toast } from "sonner"
import { SIZES_MB, MB, getMyStorage, requestStorage } from "@/lib/storage"
import { fmtBytes } from "@/lib/files"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"

function RequestForm({ storage, onSent }) {
  const sizes = SIZES_MB.filter((mb) => mb * MB > storage.limit)
  const [mb, setMb] = useState(sizes[0])
  const [note, setNote] = useState("")
  const [busy, setBusy] = useState(false)

  const send = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await requestStorage(mb, note)
      toast.success("Request sent to the admin")
      await onSent()
    } catch (err) { toast.error(err.message) }
    setBusy(false)
  }

  if (sizes.length === 0) return null
  return (
    <form onSubmit={send} className="space-y-3 rounded-lg border p-3">
      <p className="font-medium">How much storage do you need in total?</p>
      <div className="flex flex-wrap gap-2">
        {sizes.map((s) => (
          <Button key={s} type="button" variant={s === mb ? "default" : "outline"} aria-pressed={s === mb} onClick={() => setMb(s)}>
            {fmtBytes(s * MB)}
          </Button>
        ))}
      </div>
      <div className="space-y-2">
        <Label htmlFor="storage-note">Reason (optional)</Label>
        <Input id="storage-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <Button type="submit" disabled={busy}>{busy ? "Sending..." : "Send request"}</Button>
    </form>
  )
}

/** Space used, and asking the admin for more. appBytes is shown until limits are switched on in the database. */
export default function StoragePanel({ appBytes }) {
  const [storage, setStorage] = useState(null)
  const [asking, setAsking] = useState(false)
  const load = () => getMyStorage().then(setStorage).catch(() => {})
  useEffect(() => { load() }, [])

  if (!storage || storage.limit === null)
    return (
      <p className="flex justify-between">
        <span>Used</span>
        <span className="font-medium">{fmtBytes(storage?.used ?? appBytes)}{storage && " (no limit)"}</span>
      </p>
    )

  const { used, limit, request } = storage
  const pct = Math.min(100, (used / limit) * 100)
  const pending = request?.status === "pending"
  return (
    <div className="space-y-3">
      <div className="flex justify-between">
        <span>Used</span>
        <span className="font-medium">{fmtBytes(used)} of {fmtBytes(limit)}</span>
      </div>
      <Progress value={pct} aria-label="Storage used" />
      {used >= limit && <p className="text-destructive">Your storage is full. Delete files or ask for more.</p>}
      {pending && <p>You asked for {fmtBytes(request.wanted)}. Waiting for the admin.</p>}
      {request?.status === "approved" && <p>The admin approved your request. You now have {fmtBytes(limit)}.</p>}
      {request?.status === "declined" && <p>The admin declined your request for {fmtBytes(request.wanted)}.</p>}
      {asking
        ? <RequestForm storage={storage} onSent={async () => { await load(); setAsking(false) }} />
        : limit < SIZES_MB.at(-1) * MB && (
          <Button variant="outline" onClick={() => setAsking(true)}>{pending ? "Change request" : "Ask for more storage"}</Button>
        )}
    </div>
  )
}
