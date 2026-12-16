import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Check, X } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/context/AuthContext"
import { useVault } from "@/context/VaultContext"
import { isStrong } from "@/lib/password"
import PasswordField from "@/components/PasswordField"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const WEAK = "Use 12+ characters with upper, lower, number and symbol"
const fmt = (d) => (d ? new Date(d).toLocaleString() : "Unknown")

function Panel({ title, children }) {
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
      <CardContent className="space-y-3 text-sm">{children}</CardContent>
    </Card>
  )
}

const Check_ = ({ ok, text }) => (
  <li className={`flex items-center gap-2 ${ok ? "text-green-600" : "text-muted-foreground"}`}>
    {ok ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}{text}
  </li>
)

export function AccountPanel() {
  const { user, aal } = useAuth()
  const { status } = useVault()
  return (
    <Panel title="Account and security status">
      <p>Email: <strong>{user?.email}</strong></p>
      <p>Account created: {fmt(user?.created_at)}</p>
      <p>Last sign-in: {fmt(user?.last_sign_in_at)}</p>
      <ul className="space-y-1">
        <Check_ ok={!!user?.email_confirmed_at} text="Email verified" />
        <Check_ ok={aal?.nextLevel === "aal2"} text="Two-factor authentication enabled" />
        <Check_ ok={status === "locked" || status === "unlocked"} text="Vault master password set" />
      </ul>
    </Panel>
  )
}

export function MasterPanel() {
  const { changeMaster } = useVault()
  const [oldPw, setOldPw] = useState("")
  const [newPw, setNewPw] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!isStrong(newPw)) return toast.error(WEAK)
    setBusy(true)
    try {
      await changeMaster(oldPw, newPw)
      setOldPw(""); setNewPw("")
      toast.success("Master password changed. Your recovery code still works.")
    } catch (err) { toast.error(err.message) }
    setBusy(false)
  }

  return (
    <Panel title="Change master password">
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-2">
          <Label htmlFor="oldmp">Current master password</Label>
          <Input id="oldmp" type="password" required value={oldPw}
            onChange={(e) => setOldPw(e.target.value)} />
        </div>
        <PasswordField id="newmp2" label="New master password" value={newPw} onChange={setNewPw} />
        <Button type="submit" disabled={busy}>{busy ? "Working..." : "Change master password"}</Button>
      </form>
    </Panel>
  )
}

export function LockPanel() {
  const { idleMin, setIdleMin, lock, status } = useVault()
  return (
    <Panel title="Vault auto-lock">
      <div className="flex items-center gap-2">
        <span>Lock after</span>
        <select className="h-9 rounded-md border bg-background px-2" value={idleMin}
          onChange={(e) => setIdleMin(Number(e.target.value))}>
          {[1, 5, 15, 30].map((m) => <option key={m} value={m}>{m} min</option>)}
        </select>
        <span>of inactivity</span>
      </div>
      {status === "unlocked" && <Button variant="outline" onClick={lock}>Lock now</Button>}
    </Panel>
  )
}

export function MfaPanel() {
  const { refreshAal } = useAuth()
  const [factors, setFactors] = useState([])
  const [enroll, setEnroll] = useState(null)
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)

  const load = async () => {
    const { data, error } = await supabase.auth.mfa.listFactors()
    if (error) return toast.error(error.message)
    setFactors(data.totp ?? [])
  }
  useEffect(() => { load() }, [])

  const start = async () => {
    setBusy(true)
    const { data: list } = await supabase.auth.mfa.listFactors()
    for (const f of list?.all ?? [])
      if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: "totp", friendlyName: "VaultX",
    })
    setBusy(false)
    if (error) return toast.error(error.message)
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret })
  }

  const verify = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: enroll.id, code: code.trim(),
    })
    setBusy(false)
    if (error) return toast.error(error.message)
    setEnroll(null); setCode("")
    await refreshAal(); await load()
    toast.success("Two-factor authentication enabled")
  }

  const disable = async (id) => {
    if (!confirm("Disable two-factor authentication?")) return
    const { error } = await supabase.auth.mfa.unenroll({ factorId: id })
    if (error) return toast.error(error.message)
    await refreshAal(); await load()
    toast.success("Two-factor authentication disabled")
  }

  return (
    <Panel title="Two-factor authentication (authenticator app)">
      {factors.length > 0 && (
        <div className="flex items-center justify-between">
          <span className="text-green-600">Enabled</span>
          <Button variant="outline" onClick={() => disable(factors[0].id)}>Disable</Button>
        </div>
      )}
      {factors.length === 0 && !enroll && (
        <Button onClick={start} disabled={busy}>Set up 2FA</Button>
      )}
      {enroll && (
        <form onSubmit={verify} className="space-y-3">
          <p>Scan with Google Authenticator, Authy, or similar:</p>
          <img src={enroll.qr} alt="2FA QR code" className="h-44 w-44 bg-white p-2" />
          <p className="break-all text-xs text-muted-foreground">
            Or enter this key manually: <code>{enroll.secret}</code>
          </p>
          <Input inputMode="numeric" maxLength={6} placeholder="6-digit code" required
            value={code} onChange={(e) => setCode(e.target.value)} />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>Verify and enable</Button>
            <Button type="button" variant="outline" onClick={() => setEnroll(null)}>Cancel</Button>
          </div>
        </form>
      )}
    </Panel>
  )
}

export function PasswordPanel() {
  const [pw, setPw] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    if (!isStrong(pw)) return toast.error(WEAK)
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password: pw })
    setBusy(false)
    if (error) return toast.error(error.message)
    setPw("")
    toast.success("Login password changed")
  }

  return (
    <Panel title="Change login password">
      <form onSubmit={submit} className="space-y-3">
        <PasswordField id="newlogin" label="New login password" value={pw} onChange={setPw} />
        <Button type="submit" disabled={busy}>Change login password</Button>
      </form>
      <p className="text-xs text-muted-foreground">
        This is separate from your master password, which encrypts the vault.
      </p>
    </Panel>
  )
}

export function SessionsPanel() {
  const run = async (scope, msg) => {
    if (!confirm(msg)) return
    const { error } = await supabase.auth.signOut({ scope })
    if (error) return toast.error(error.message)
    if (scope === "others") toast.success("Other devices signed out")
  }
  return (
    <Panel title="Sessions">
      <p className="text-muted-foreground">
        If you lost a device or used a shared computer, sign out of other sessions.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline"
          onClick={() => run("others", "Sign out all other devices?")}>
          Sign out other devices
        </Button>
        <Button variant="outline"
          onClick={() => run("global", "Sign out everywhere, including this device?")}>
          Sign out everywhere
        </Button>
      </div>
    </Panel>
  )
}
