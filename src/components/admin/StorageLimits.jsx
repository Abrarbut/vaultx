import { useEffect, useState } from "react"
import { toast } from "sonner"
import { MB, declineStorage, getAllStorage, setStorage } from "@/lib/storage"
import { LIMITS } from "@/lib/monitor"
import { fmtBytes } from "@/lib/files"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

function UserLimit({ user, onDone }) {
  const waiting = user.wanted_bytes !== null
  const [mb, setMb] = useState(String(Math.round((user.wanted_bytes ?? user.limit_bytes) / MB)))
  const [busy, setBusy] = useState(false)
  const who = user.name || user.email

  const run = async (action, done) => {
    setBusy(true)
    try { await action(); toast.success(done); await onDone() } catch (e) { toast.error(e.message) }
    setBusy(false)
  }
  const grant = (e) => {
    e.preventDefault()
    run(() => setStorage(user.id, Number(mb)), `${who} now has ${fmtBytes(Number(mb) * MB)}`)
  }

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
      <div className="min-w-48 flex-1">
        <p className="font-medium">{user.name || "-"} {waiting && <Badge>Wants {fmtBytes(user.wanted_bytes)}</Badge>}</p>
        <p className="break-all text-muted-foreground">{user.email}</p>
        <p className="text-xs text-muted-foreground">{fmtBytes(user.used_bytes)} used of {fmtBytes(user.limit_bytes)}</p>
        {user.note && <p className="break-words">Reason: {user.note}</p>}
      </div>
      <form onSubmit={grant} className="flex flex-wrap items-center gap-2">
        <Input type="number" min={1} max={1048576} step={1} required className="w-24" aria-label={`Storage for ${user.email} in MB`}
          value={mb} onChange={(e) => setMb(e.target.value)} />
        <span className="text-muted-foreground">MB</span>
        <Button type="submit" size="sm" variant={waiting ? "default" : "outline"} disabled={busy}>{waiting ? "Grant" : "Save"}</Button>
        {waiting && (
          <Button type="button" size="sm" variant="outline" disabled={busy}
            onClick={() => run(() => declineStorage(user.id), `Request from ${who} declined`)}>Decline</Button>
        )}
      </form>
    </li>
  )
}

/** Requests for more storage first, then everyone's limit. */
export default function StorageLimits({ match, onChange }) {
  const [users, setUsers] = useState(undefined) // null: not switched on in the database
  const load = () => getAllStorage().then(setUsers).catch((e) => toast.error(e.message))
  useEffect(() => { load() }, [])
  if (users === undefined) return null

  const limited = users?.filter((u) => u.limit_bytes !== null) ?? []
  const waiting = limited.filter((u) => u.wanted_bytes !== null).length
  const granted = limited.reduce((sum, u) => sum + u.limit_bytes, 0)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          Storage limits {waiting > 0 && <Badge>{waiting} waiting</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {users === null ? (
          <p role="alert" className="text-destructive">
            Storage limits are not switched on yet. Run supabase/sql/phase13_storage_limits.sql in the Supabase SQL Editor.
          </p>
        ) : (
          <>
            <p className="text-muted-foreground">
              New users get 50 MB. Limits add up to {fmtBytes(granted)}; the free Supabase plan holds {fmtBytes(LIMITS.storage_bytes)} for everyone together.
            </p>
            {limited.length === 0 && <p className="text-muted-foreground">No other users yet.</p>}
            <ul className="max-h-96 divide-y overflow-auto">
              {limited.filter(match).map((u) => (
                <UserLimit key={`${u.id}-${u.limit_bytes}-${u.wanted_bytes}`} user={u}
                  onDone={async () => { await load(); onChange?.() }} />
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  )
}
