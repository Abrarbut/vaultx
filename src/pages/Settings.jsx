import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import {
  Download, Globe, Info, Lock, LogOut, Moon, Palette, Shield, Sun, Trash2, User,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/context/AuthContext"
import { useVault } from "@/context/VaultContext"
import { getTheme, setTheme } from "@/lib/theme"
import { fmtBytes } from "@/lib/files"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"

const FREE_TIER_BYTES = 1024 * 1024 * 1024

function Panel({ icon: Icon, title, children }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {Icon && <Icon className="h-4 w-4 text-muted-foreground" />}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">{children}</CardContent>
    </Card>
  )
}

export default function Settings() {
  const { user, aal } = useAuth()
  const { status: vaultStatus, idleMin, setIdleMin } = useVault()
  const navigate = useNavigate()
  const [name, setName] = useState("")
  const [themeVal, setThemeState] = useState(getTheme)
  const [usage, setUsage] = useState(null)
  const [typed, setTyped] = useState("")
  const [busy, setBusy] = useState(false)
  const initial = (user?.email?.[0] ?? "U").toUpperCase()

  useEffect(() => {
    supabase.from("profiles").select("display_name").maybeSingle()
      .then(({ data }) => setName(data?.display_name ?? ""))

    Promise.all([
      supabase.from("documents").select("size_bytes"),
      supabase.from("credentials").select("id", { count: "exact", head: true }),
      supabase.from("developer_secrets").select("id", { count: "exact", head: true }),
      supabase.from("payment_cards").select("id", { count: "exact", head: true }),
      supabase.from("secure_notes").select("id", { count: "exact", head: true }),
      supabase.from("folders").select("id", { count: "exact", head: true }),
    ]).then(([docs, creds, secrets, cards, notes, folders]) => {
      const docList = docs.data ?? []
      setUsage({
        files: docList.length,
        bytes: docList.reduce((s, d) => s + d.size_bytes, 0),
        credentials: creds.count ?? 0,
        secrets: secrets.count ?? 0,
        cards: cards.count ?? 0,
        notes: notes.count ?? 0,
        folders: folders.count ?? 0,
      })
    })
  }, [])

  const saveName = async () => {
    const { error } = await supabase.from("profiles")
      .update({ display_name: name.trim() }).eq("id", user.id)
    if (error) return toast.error(error.message)
    toast.success("Profile saved")
  }

  const signOutAll = async () => {
    if (!confirm("Sign out from all devices including this one?")) return
    await supabase.auth.signOut({ scope: "global" })
    navigate("/login")
  }

  const deleteAccount = async () => {
    if (!window.confirm("Permanently delete your account and ALL data? This cannot be undone.")) return
    setBusy(true)
    const { error } = await supabase.functions.invoke("delete-account", { body: { confirm: typed } })
    setBusy(false)
    if (error)
      return toast.error("Could not delete the account. If you use 2FA, verify it again this session.")
    await supabase.auth.signOut({ scope: "local" })
    navigate("/login")
  }

  const pct = usage ? Math.min(100, (usage.bytes / FREE_TIER_BYTES) * 100) : 0

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Settings</h1>

      {/* Profile */}
      <Panel icon={User} title="Profile">
        <div className="flex items-center gap-4">
          <Avatar className="h-16 w-16 text-xl">
            <AvatarFallback>{initial}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="font-medium">{name || user?.email}</p>
            <p className="truncate text-muted-foreground">{user?.email}</p>
            <p className="text-xs text-muted-foreground">
              Joined {user?.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}
            </p>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="dn">Display name</Label>
          <Input id="dn" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button onClick={saveName}>Save profile</Button>
      </Panel>

      {/* Appearance */}
      <Panel icon={Palette} title="Appearance">
        <p className="text-muted-foreground">Choose how VaultX looks on this device.</p>
        <div className="flex gap-2">
          {[
            { value: "light", icon: Sun, label: "Light" },
            { value: "dark", icon: Moon, label: "Dark" },
            { value: "system", icon: Globe, label: "System" },
          ].map(({ value, icon: Icon, label }) => (
            <Button
              key={value}
              variant={themeVal === value ? "default" : "outline"}
              className="flex-1"
              onClick={() => { setThemeState(value); setTheme(value) }}
            >
              <Icon className="mr-2 h-4 w-4" />{label}
            </Button>
          ))}
        </div>
      </Panel>

      {/* Vault & Security Preferences */}
      <Panel icon={Shield} title="Security preferences">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">Auto-lock timeout</p>
            <p className="text-xs text-muted-foreground">Lock the vault after inactivity</p>
          </div>
          <select
            aria-label="Auto-lock timeout"
            className="h-9 rounded-md border bg-background px-2"
            value={idleMin}
            onChange={(e) => setIdleMin(Number(e.target.value))}
          >
            {[1, 5, 15, 30].map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">Vault status</p>
            <p className="text-xs text-muted-foreground">Encryption for credentials, secrets, cards, notes</p>
          </div>
          <Badge variant={vaultStatus === "unlocked" ? "default" : "secondary"}>
            {vaultStatus === "unlocked" ? "Unlocked" : vaultStatus === "locked" ? "Locked" : vaultStatus === "none" ? "Not set up" : "Loading"}
          </Badge>
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="font-medium">Two-factor authentication</p>
            <p className="text-xs text-muted-foreground">Extra protection on sign-in</p>
          </div>
          <Badge variant={aal?.nextLevel === "aal2" ? "default" : "secondary"}>
            {aal?.nextLevel === "aal2" ? "Enabled" : "Off"}
          </Badge>
        </div>
        <Link to="/security" className="text-sm underline">
          Manage in Security Center
        </Link>
      </Panel>

      {/* Storage & Data */}
      <Panel icon={Info} title="Storage & data">
        {usage ? (
          <>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span>Used</span>
                <span className="font-medium">{fmtBytes(usage.bytes)} of {fmtBytes(FREE_TIER_BYTES)}</span>
              </div>
              <Progress value={pct} />
              <p className="text-xs text-muted-foreground">App-calculated from file records.</p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Files", val: usage.files },
                { label: "Folders", val: usage.folders },
                { label: "Credentials", val: usage.credentials },
                { label: "Secrets", val: usage.secrets },
                { label: "Cards", val: usage.cards },
                { label: "Notes", val: usage.notes },
              ].map(({ label, val }) => (
                <div key={label} className="rounded-md border p-2">
                  <p className="text-lg font-bold">{val}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p className="text-muted-foreground">Loading...</p>
        )}
        <div className="flex gap-2">
          <Button variant="outline" render={<Link to="/backup" />}>
            <Download className="mr-2 h-4 w-4" />Backup & Export
          </Button>
        </div>
      </Panel>

      {/* Sessions */}
      <Panel icon={LogOut} title="Sessions">
        <p className="text-muted-foreground">
          Manage your active sessions across devices.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={async () => {
            const { error } = await supabase.auth.signOut({ scope: "others" })
            if (error) return toast.error(error.message)
            toast.success("Other devices signed out")
          }}>
            Sign out other devices
          </Button>
          <Button variant="outline" onClick={signOutAll}>
            Sign out everywhere
          </Button>
        </div>
      </Panel>

      {/* About */}
      <Panel icon={Lock} title="About VaultX">
        <p className="text-muted-foreground">
          VaultX is a secure personal digital vault for documents, credentials, developer
          secrets, payment cards, and notes. Your sensitive data is encrypted client-side
          with AES-256-GCM and an Argon2id-derived key.
        </p>
        <div className="flex gap-2 text-xs text-muted-foreground">
          <span>Version 1.0.0</span>
          <span>·</span>
          <span>Encryption: AES-256-GCM</span>
          <span>·</span>
          <span>KDF: Argon2id</span>
        </div>
      </Panel>

      {/* Danger Zone */}
      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-destructive">
            <Trash2 className="h-4 w-4" />Danger zone
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Permanently deletes your account, files and every vault item. Download a backup first.
            Type your email to confirm.
          </p>
          <Input
            aria-label="Type your email to confirm"
            placeholder={user?.email}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <Button
            variant="destructive"
            disabled={busy || typed.trim().toLowerCase() !== user?.email?.toLowerCase()}
            onClick={deleteAccount}
          >
            {busy ? "Deleting..." : "Delete my account permanently"}
          </Button>
        </CardContent>
      </Card>
    </div>
  )
}
