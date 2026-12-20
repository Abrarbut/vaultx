import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import {
  CreditCard, FileText, KeyRound, Star, StickyNote, Terminal,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

const ICONS = {
  documents: FileText,
  credentials: KeyRound,
  developer_secrets: Terminal,
  payment_cards: CreditCard,
  secure_notes: StickyNote,
}

const SOURCES = [
  { table: "documents", label: "Documents", to: "/documents", field: "name" },
  { table: "credentials", label: "Credentials", to: "/credentials", field: "name" },
  { table: "developer_secrets", label: "Developer Secrets", to: "/secrets", field: "name" },
  { table: "payment_cards", label: "Payment Cards", to: "/cards", field: "nickname" },
  { table: "secure_notes", label: "Secure Notes", to: "/notes", field: "title" },
]

export default function Favorites() {
  const [groups, setGroups] = useState(null)

  const load = () =>
    Promise.all(
      SOURCES.map(async (s) => {
        const { data, error } = await supabase
          .from(s.table).select(`id, ${s.field}, is_favorite`).eq("is_favorite", true).order(s.field)
        if (error) throw error
        return { ...s, items: data.map((r) => ({ id: r.id, label: r[s.field] })) }
      })
    )
      .then(setGroups)
      .catch((e) => toast.error(e.message))

  useEffect(() => { load() }, [])

  const unfavorite = async (table, id) => {
    const { error } = await supabase.from(table).update({ is_favorite: false }).eq("id", id)
    if (error) return toast.error(error.message)
    setGroups((g) =>
      g.map((gr) =>
        gr.table === table
          ? { ...gr, items: gr.items.filter((i) => i.id !== id) }
          : gr
      )
    )
    toast.success("Removed from favorites")
  }

  const total = groups?.reduce((n, g) => n + g.items.length, 0) ?? 0

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold">Favorites</h1>
        {total > 0 && <Badge variant="secondary" className="text-xs">{total}</Badge>}
      </div>
      {!groups && <p className="text-sm text-muted-foreground">Loading...</p>}
      {groups && total === 0 && (
        <div className="rounded-lg border border-dashed p-8 text-center">
          <Star className="mx-auto h-10 w-10 text-muted-foreground/40" />
          <p className="mt-2 text-sm text-muted-foreground">
            No favorites yet. Star items from Documents, Credentials, Secrets, Cards, or Notes to see them here.
          </p>
        </div>
      )}
      {groups?.filter((g) => g.items.length).map((g) => {
        const Icon = ICONS[g.table] ?? Star
        return (
          <div key={g.table} className="space-y-1">
            <h2 className="flex items-center gap-2 text-sm font-medium">
              <Icon className="h-4 w-4 text-muted-foreground" />
              <Link to={g.to} className="underline">{g.label}</Link>
              <Badge variant="outline" className="text-xs">{g.items.length}</Badge>
            </h2>
            <ul className="divide-y rounded-lg border text-sm">
              {g.items.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 p-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <Star className="h-4 w-4 shrink-0 fill-yellow-400 text-yellow-400" />
                    <span className="truncate">{i.label}</span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 shrink-0 text-xs text-muted-foreground"
                    onClick={() => unfavorite(g.table, i.id)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )
      })}
    </div>
  )
}
