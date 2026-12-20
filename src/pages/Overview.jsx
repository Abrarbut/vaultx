import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import {
  Activity, CreditCard, FileText, FolderOpen, KeyRound, Lock,
  Plus, Shield, ShieldCheck, ShieldX, StickyNote, Star, Terminal,
  Upload, TrendingUp,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/context/AuthContext"
import { useVault } from "@/context/VaultContext"
import { fmtBytes } from "@/lib/files"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"

const FREE_TIER_BYTES = 1024 * 1024 * 1024

function StatCard({ icon: Icon, label, value, sub, to }) {
  const inner = (
    <Card className="transition-colors hover:bg-muted/50">
      <CardContent className="flex items-center gap-4 p-4">
        <div className="rounded-lg bg-muted p-2.5">
          <Icon className="h-5 w-5 text-muted-foreground" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-2xl font-bold">{value}</p>
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          {sub && <p className="truncate text-xs text-muted-foreground">{sub}</p>}
        </div>
      </CardContent>
    </Card>
  )
  return to ? <Link to={to}>{inner}</Link> : inner
}

function QuickAction({ icon: Icon, label, to, onClick }) {
  if (onClick)
    return (
      <Button variant="outline" className="h-auto flex-col gap-1.5 px-4 py-3" onClick={onClick}>
        <Icon className="h-5 w-5" /><span className="text-xs">{label}</span>
      </Button>
    )
  return (
    <Button variant="outline" className="h-auto flex-col gap-1.5 px-4 py-3" render={<Link to={to} />}>
      <Icon className="h-5 w-5" /><span className="text-xs">{label}</span>
    </Button>
  )
}

function SecurityStatus() {
  const { user, aal } = useAuth()
  const { status } = useVault()
  const emailVerified = !!user?.email_confirmed_at
  const mfaEnabled = aal?.nextLevel === "aal2"
  const vaultSet = status === "locked" || status === "unlocked"
  const vaultOpen = status === "unlocked"
  const score = [emailVerified, mfaEnabled, vaultSet].filter(Boolean).length

  const color = score === 3 ? "text-green-600" : score >= 2 ? "text-yellow-600" : "text-red-500"
  const StatusIcon = score === 3 ? ShieldCheck : score >= 2 ? Shield : ShieldX
  const label = score === 3 ? "Excellent" : score >= 2 ? "Good" : "Needs attention"

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between text-sm">
          Security Status
          <Link to="/security" className="text-xs font-normal text-muted-foreground underline">Manage</Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2">
          <StatusIcon className={`h-6 w-6 ${color}`} />
          <div>
            <p className={`font-medium ${color}`}>{label}</p>
            <p className="text-xs text-muted-foreground">{score}/3 checks passed</p>
          </div>
        </div>
        <div className="space-y-1.5 text-sm">
          <div className="flex items-center justify-between">
            <span>Email verified</span>
            <Badge variant={emailVerified ? "default" : "destructive"}>
              {emailVerified ? "Yes" : "No"}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span>Two-factor auth</span>
            <Badge variant={mfaEnabled ? "default" : "secondary"}>
              {mfaEnabled ? "Enabled" : "Off"}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span>Vault encryption</span>
            <Badge variant={vaultSet ? "default" : "secondary"}>
              {vaultOpen ? "Unlocked" : vaultSet ? "Locked" : "Not set up"}
            </Badge>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export default function Overview() {
  const navigate = useNavigate()
  const [stats, setStats] = useState(null)
  const [recentDocs, setRecentDocs] = useState([])
  const [favDocs, setFavDocs] = useState([])
  const [recentActivity, setRecentActivity] = useState([])

  useEffect(() => {
    let cancelled = false

    async function load() {
      const [docs, creds, secrets, cards, notes, folders] = await Promise.all([
        supabase.from("documents").select("id,name,size_bytes,created_at,is_favorite,last_accessed_at").order("created_at", { ascending: false }),
        supabase.from("credentials").select("id", { count: "exact", head: true }),
        supabase.from("developer_secrets").select("id", { count: "exact", head: true }),
        supabase.from("payment_cards").select("id", { count: "exact", head: true }),
        supabase.from("secure_notes").select("id", { count: "exact", head: true }),
        supabase.from("folders").select("id", { count: "exact", head: true }),
      ])

      if (cancelled) return

      const docList = docs.data ?? []
      const totalBytes = docList.reduce((s, d) => s + d.size_bytes, 0)

      setStats({
        documents: docList.length,
        credentials: creds.count ?? 0,
        secrets: secrets.count ?? 0,
        cards: cards.count ?? 0,
        notes: notes.count ?? 0,
        folders: folders.count ?? 0,
        totalBytes,
      })

      setRecentDocs(docList.slice(0, 5))
      setFavDocs(docList.filter((d) => d.is_favorite).slice(0, 5))

      const activity = docList
        .filter((d) => d.last_accessed_at)
        .sort((a, b) => new Date(b.last_accessed_at) - new Date(a.last_accessed_at))
        .slice(0, 5)
      setRecentActivity(activity)
    }

    load().catch(() => {})
    return () => { cancelled = true }
  }, [])

  const pct = stats ? Math.min(100, (stats.totalBytes / FREE_TIER_BYTES) * 100) : 0
  const level = pct >= 90 ? "text-red-500" : pct >= 75 ? "text-yellow-600" : "text-muted-foreground"

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Overview</h1>
        <Button onClick={() => navigate("/documents")}>
          <Upload className="mr-2 h-4 w-4" />Upload files
        </Button>
      </div>

      {/* Quick Actions */}
      <div className="flex flex-wrap gap-2">
        <QuickAction icon={Upload} label="Upload" to="/documents" />
        <QuickAction icon={KeyRound} label="Add credential" to="/credentials" />
        <QuickAction icon={Terminal} label="Add secret" to="/secrets" />
        <QuickAction icon={CreditCard} label="Add card" to="/cards" />
        <QuickAction icon={StickyNote} label="New note" to="/notes" />
        <QuickAction icon={FolderOpen} label="Folders" to="/documents" />
      </div>

      {/* Stats Grid */}
      {stats && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <StatCard icon={FileText} label="Documents" value={stats.documents} to="/documents" />
          <StatCard icon={KeyRound} label="Credentials" value={stats.credentials} to="/credentials" />
          <StatCard icon={Terminal} label="Secrets" value={stats.secrets} to="/secrets" />
          <StatCard icon={CreditCard} label="Cards" value={stats.cards} to="/cards" />
          <StatCard icon={StickyNote} label="Notes" value={stats.notes} to="/notes" />
          <StatCard icon={FolderOpen} label="Folders" value={stats.folders} to="/documents" />
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Storage */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm">
              Storage
              <Link to="/settings" className="text-xs font-normal text-muted-foreground underline">Details</Link>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Progress value={pct} />
            <p className={`text-xs ${level}`}>
              {stats ? fmtBytes(stats.totalBytes) : "..."} of {fmtBytes(FREE_TIER_BYTES)} used ({pct.toFixed(1)}%)
            </p>
            <p className="text-xs text-muted-foreground">Calculated from file records, not provider metrics.</p>
          </CardContent>
        </Card>

        {/* Security */}
        <SecurityStatus />

        {/* Recent Activity */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm">
              Recent Activity
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground">No recent activity.</p>
            ) : (
              <ul className="space-y-2">
                {recentActivity.map((d) => (
                  <li key={d.id} className="flex items-center justify-between text-sm">
                    <span className="truncate">{d.name}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {new Date(d.last_accessed_at).toLocaleDateString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Recent Documents */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm">
              Recent Documents
              <Link to="/documents" className="text-xs font-normal text-muted-foreground underline">View all</Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {recentDocs.length === 0 ? (
              <p className="text-sm text-muted-foreground">No documents yet. Upload your first file.</p>
            ) : (
              <ul className="space-y-2">
                {recentDocs.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{d.name}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-xs text-muted-foreground">{fmtBytes(d.size_bytes)}</span>
                      <span className="text-xs text-muted-foreground">
                        {new Date(d.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Favorites Preview */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-1.5">
                <Star className="h-4 w-4 text-yellow-500" />Favorites
              </span>
              <Link to="/favorites" className="text-xs font-normal text-muted-foreground underline">View all</Link>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {favDocs.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Star your important items for quick access.
              </p>
            ) : (
              <ul className="space-y-2">
                {favDocs.map((d) => (
                  <li key={d.id} className="flex items-center gap-2 text-sm">
                    <Star className="h-3.5 w-3.5 shrink-0 fill-yellow-400 text-yellow-400" />
                    <span className="truncate">{d.name}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
