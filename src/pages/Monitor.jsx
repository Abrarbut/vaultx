import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ExternalLink, RefreshCw } from "lucide-react"
import { LIMITS, getHistory, getUsage, isAdmin, level, snapshot } from "@/lib/monitor"
import { fmtBytes } from "@/lib/files"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const VARIANT = {
  ok: "outline", info: "secondary", warning: "secondary",
  critical: "destructive", "quota reached": "destructive",
}

function Quota({ title, used, limit, fmt, tag }) {
  const pct = (used / limit) * 100
  const lv = level(pct)
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between text-sm">
          {title}
          <span className="flex gap-1">
            <Badge variant="outline">{tag}</Badge>
            {lv !== "ok" && <Badge variant={VARIANT[lv]}>{lv}</Badge>}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <Progress value={Math.min(100, pct)} />
        <p className="text-xs text-muted-foreground">
          {fmt(used)} of {fmt(limit)} ({pct.toFixed(1)}%)
        </p>
      </CardContent>
    </Card>
  )
}

const Stat = ({ label, value, tag }) => (
  <Card>
    <CardHeader><CardTitle className="text-sm">{label}</CardTitle></CardHeader>
    <CardContent>
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted-foreground">{tag}</p>
    </CardContent>
  </Card>
)

export default function Monitor() {
  const [admin, setAdmin] = useState(null)
  const [usage, setUsage] = useState(null)
  const [history, setHistory] = useState([])
  const [busy, setBusy] = useState(false)

  const load = async () => {
    setBusy(true)
    try {
      await snapshot() // one row per day, updated in place
      const [u, h] = await Promise.all([getUsage(), getHistory()])
      setUsage(u); setHistory(h)
    } catch (e) { toast.error(e.message) }
    setBusy(false)
  }

  useEffect(() => {
    isAdmin()
      .then((a) => { setAdmin(a); if (a) load() })
      .catch(() => setAdmin(false))
  }, [])

  if (admin === null) return <p className="text-sm text-muted-foreground">Loading...</p>
  if (!admin)
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">System Monitor</h1>
        <p className="text-sm text-muted-foreground">This page is available to the owner only.</p>
      </div>
    )

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">System Monitor</h1>
        <Button variant="outline" onClick={load} disabled={busy}>
          <RefreshCw className="mr-2 h-4 w-4" />Refresh
        </Button>
      </div>

      {usage && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <Quota title="Database size" used={usage.db_bytes} limit={LIMITS.db_bytes}
              fmt={fmtBytes} tag="measured" />
            <Quota title="File storage" used={usage.storage_bytes} limit={LIMITS.storage_bytes}
              fmt={fmtBytes} tag="measured" />
            <Quota title="Active users (30 days)" used={usage.active_30d} limit={LIMITS.active_30d}
              fmt={(n) => n} tag="estimate" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Files" value={usage.file_count} tag="app-calculated" />
            <Stat label="File bytes (records)" value={fmtBytes(usage.app_bytes)} tag="app-calculated" />
            <Stat label="Total downloads" value={usage.downloads} tag="app-calculated" />
            <Stat label="Active share links" value={usage.active_shares} tag="app-calculated" />
            <Stat label="Registered users" value={usage.user_count} tag="measured" />
          </div>

          <Card>
            <CardHeader><CardTitle className="text-sm">Storage per user (top 20, app-calculated)</CardTitle></CardHeader>
            <CardContent>
              {usage.per_user.length === 0 ? (
                <p className="text-sm text-muted-foreground">No files yet.</p>
              ) : (
                <ul className="divide-y text-sm">
                  {usage.per_user.map((u) => (
                    <li key={u.user} className="flex justify-between py-1">
                      <code>{u.user}…</code>
                      <span>{u.files} files · {fmtBytes(u.bytes)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">History (daily snapshots, last 30)</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr><th>Day</th><th>Database</th><th>Storage</th><th>Files</th><th>Users</th><th>Downloads</th></tr>
                </thead>
                <tbody>
                  {history.map((r) => (
                    <tr key={r.day}>
                      <td>{r.day}</td><td>{fmtBytes(r.db_bytes)}</td><td>{fmtBytes(r.storage_bytes)}</td>
                      <td>{r.file_count}</td><td>{r.user_count}</td><td>{r.downloads}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}

      <Card>
        <CardHeader><CardTitle className="text-sm">Not available inside the app</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p className="text-muted-foreground">
            Bandwidth and egress, Edge Function invocations, and Cloudflare requests are only
            reported by the providers. Check them in the dashboards:
          </p>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <a href="https://supabase.com/dashboard" target="_blank" rel="noopener noreferrer">
                Supabase usage <ExternalLink className="ml-1 h-3 w-3" />
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href="https://dash.cloudflare.com" target="_blank" rel="noopener noreferrer">
                Cloudflare analytics <ExternalLink className="ml-1 h-3 w-3" />
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
