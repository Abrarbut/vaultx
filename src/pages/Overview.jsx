import { useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"

const FREE_TIER_BYTES = 1024 * 1024 * 1024 // 1 GB, verify against current Supabase docs

const fmt = (b) => {
  if (b < 1024) return `${b} B`
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`
  return `${(b / 1024 ** 3).toFixed(2)} GB`
}

export default function Overview() {
  const [docs, setDocs] = useState([])

  useEffect(() => {
    supabase
      .from("documents")
      .select("id,name,size_bytes,created_at")
      .order("created_at", { ascending: false })
      .then(({ data }) => setDocs(data ?? []))
  }, [])

  const used = docs.reduce((s, d) => s + d.size_bytes, 0)
  const pct = Math.min(100, (used / FREE_TIER_BYTES) * 100)

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Overview</h1>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader><CardTitle className="text-sm">Total files</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{docs.length}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Storage used</CardTitle></CardHeader>
          <CardContent className="text-2xl font-bold">{fmt(used)}</CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">Security status</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Signed in. Vault encryption arrives in Phase 2.
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-sm">Storage (app-calculated)</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          <Progress value={pct} />
          <p className="text-xs text-muted-foreground">
            {fmt(used)} of {fmt(FREE_TIER_BYTES)}. Calculated from your file records, not
            actual provider metrics.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-sm">Recent documents</CardTitle></CardHeader>
        <CardContent>
          {docs.length === 0 ? (
            <p className="text-sm text-muted-foreground">No documents yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {docs.slice(0, 5).map((d) => (
                <li key={d.id} className="flex justify-between">
                  <span className="truncate">{d.name}</span>
                  <span className="text-muted-foreground">{fmt(d.size_bytes)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}