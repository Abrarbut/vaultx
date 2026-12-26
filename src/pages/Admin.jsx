import { useCallback, useEffect, useState } from "react"
import { Link, useOutletContext } from "react-router-dom"
import { toast } from "sonner"
import { FolderOpen, RefreshCw } from "lucide-react"
import { getActivity, getAudit, getOverview, getUsers } from "@/lib/admin"
import StorageLimits from "@/components/admin/StorageLimits"
import UserFiles from "@/components/admin/UserFiles"
import { isAdmin } from "@/lib/monitor"
import { fmtBytes } from "@/lib/files"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const when = (t) => (t ? new Date(t).toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "Never")

function Table({ head, rows, empty }) {
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">{empty}</p>
  return (
    <div className="max-h-96 overflow-auto">
      <table className="w-full whitespace-nowrap text-sm">
        <thead className="sticky top-0 bg-card text-left text-muted-foreground">
          <tr>{head.map((h) => <th key={h} className="py-1 pr-4 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {rows.map(({ key, cells }) => (
            <tr key={key}>{cells.map((c, i) => <td key={head[i]} className="py-1.5 pr-4">{c}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

const Stat = ({ label, value }) => (
  <Card>
    <CardHeader><CardTitle className="text-sm">{label}</CardTitle></CardHeader>
    <CardContent><p className="text-2xl font-bold">{value}</p></CardContent>
  </Card>
)

export default function Admin() {
  const [admin, setAdmin] = useState(null)
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [period, setPeriod] = useState("daily")
  const [filter, setFilter] = useState("")
  const [selected, setSelected] = useState(null)
  const { loadWaiting } = useOutletContext()

  const load = useCallback(async () => {
    setBusy(true)
    try {
      const [overview, users, activity, audit] = await Promise.all([getOverview(), getUsers(), getActivity(), getAudit()])
      setData({ overview, users, activity, audit, loadedAt: Date.now() })
    } catch (e) { toast.error(e.message) }
    setBusy(false)
  }, [])

  useEffect(() => {
    isAdmin()
      .then((a) => { setAdmin(a); if (a) load() })
      .catch(() => setAdmin(false))
  }, [load])

  if (admin === null) return <p className="text-sm text-muted-foreground">Loading...</p>
  if (!admin)
    return (
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">Admin</h1>
        <p className="text-sm text-muted-foreground">This page is available to the owner only.</p>
      </div>
    )

  const match = (r) => `${r.name ?? ""} ${r.email ?? r.user_email ?? ""}`.toLowerCase().includes(filter.trim().toLowerCase())
  const today = data?.overview.daily.at(-1)
  const month = data?.overview.monthly.at(-1)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Admin</h1>
        <div className="flex gap-2">
          <Button variant="outline" render={<Link to="/monitor" />} nativeButton={false}>System Monitor</Button>
          <Button variant="outline" onClick={load} disabled={busy}>
            <RefreshCw className="mr-2 h-4 w-4" />Refresh
          </Button>
        </div>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Registered users" value={data.overview.users} />
            <Stat label="Active today" value={today.active} />
            <Stat label="Logins today" value={today.logins} />
            <Stat label="Active this month" value={month.active} />
            <Stat label="Logins this month" value={month.logins} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between text-sm">
                Logins and active users
                <span className="flex gap-1">
                  {["daily", "monthly"].map((p) => (
                    <Button key={p} size="sm" variant={period === p ? "default" : "outline"}
                      aria-pressed={period === p} onClick={() => setPeriod(p)}>
                      {p === "daily" ? "Daily" : "Monthly"}
                    </Button>
                  ))}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Table head={[period === "daily" ? "Day" : "Month", "Logins", "Active users"]}
                rows={data.overview[period].toReversed().map((r) => ({
                  key: r.period, cells: [r.period, r.logins, r.active],
                }))} />
            </CardContent>
          </Card>

          <Input aria-label="Filter by name or email" placeholder="Filter by name or email..."
            className="max-w-sm" value={filter} onChange={(e) => setFilter(e.target.value)} />

          <StorageLimits key={data.loadedAt} match={match} onChange={loadWaiting} />

          <Card>
            <CardHeader><CardTitle className="text-sm">see Users and what they store</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y text-sm lg:hidden">
                {data.users.filter(match).map((u) => (
                  <li key={u.id} className="space-y-1 py-3 first:pt-0 last:pb-0">
                    <p className="font-medium">{u.name || "-"}</p>
                    <p className="break-all text-muted-foreground">{u.email}</p>
                    <p className="text-xs text-muted-foreground">Last active {when(u.last_active_at)}</p>
                    <p className="text-xs text-muted-foreground">
                      {fmtBytes(u.storage_bytes)} · {u.credentials} credentials · {u.secrets} secrets · {u.cards} cards · {u.notes} notes · {u.warnings} warnings
                    </p>
                    <Button size="sm" variant="outline" onClick={() => setSelected(u)}>
                      <FolderOpen className="mr-1 h-4 w-4" />Files ({u.documents})
                    </Button>
                  </li>
                ))}
              </ul>
              <div className="hidden lg:block">
              <Table empty="No users found."
                head={["Name", "Email", "Files", "File types", "Storage", "Joined", "Last login", "Last active",
                  "Logins (30 days)", "Credentials", "Secrets", "Cards", "Notes", "Share links", "Warnings"]}
                rows={data.users.filter(match).map((u) => ({
                  key: u.id,
                  cells: [u.name || "-", u.email,
                    <Button key="f" size="sm" variant="outline" aria-label={`Open files of ${u.email}`} onClick={() => setSelected(u)}>
                      <FolderOpen className="mr-1 h-4 w-4" />{u.documents}
                    </Button>,
                    Object.entries(u.file_types).map(([t, n]) => `${t} ${n}`).join(", ") || "-",
                    fmtBytes(u.storage_bytes), when(u.created_at), when(u.last_sign_in_at), when(u.last_active_at),
                    u.logins_30d, u.credentials, u.secrets, u.cards, u.notes, u.shares, u.warnings],
                }))} />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Recent activity (last 200)</CardTitle></CardHeader>
            <CardContent>
              <Table empty="No activity found." head={["Time", "User", "Action", "Module"]}
                rows={data.activity.filter(match).map((a, i) => ({
                  key: `${a.created_at}-${i}`,
                  cells: [when(a.created_at), a.email, <Badge key="a" variant="outline">{a.action}</Badge>, a.module],
                }))} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="text-sm">Admin actions on files (last 200)</CardTitle></CardHeader>
            <CardContent>
              <Table empty="No admin actions yet." head={["Time", "Admin", "User", "Action", "File"]}
                rows={data.audit.filter(match).map((a, i) => ({
                  key: `${a.created_at}-${i}`,
                  cells: [when(a.created_at), a.admin_email ?? "-", a.user_email, <Badge key="a" variant="outline">{a.action}</Badge>, a.file_name ?? "-"],
                }))} />
            </CardContent>
          </Card>
          <UserFiles user={selected} onClose={() => setSelected(null)} onChange={load} />
        </>
      )}
    </div>
  )
}
