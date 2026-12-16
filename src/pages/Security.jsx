import { useState } from "react"
import { toast } from "sonner"
import { Copy, Lock, ShieldCheck, Unlock } from "lucide-react"
import { useVault } from "@/context/VaultContext"
import { isStrong } from "@/lib/password"
import PasswordField from "@/components/PasswordField"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  AccountPanel, LockPanel, MasterPanel, MfaPanel, PasswordPanel, SessionsPanel,
} from "@/components/security/SecurityPanels"

const WEAK = "Use 12+ characters with upper, lower, number and symbol"

function SetupCard() {
  const { prepareSetup, commitSetup } = useVault()
  const [pw, setPw] = useState("")
  const [confirm, setConfirm] = useState("")
  const [pending, setPending] = useState(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  const create = async (e) => {
    e.preventDefault()
    if (!isStrong(pw)) return toast.error(WEAK)
    if (pw !== confirm) return toast.error("Passwords do not match")
    setBusy(true)
    try { setPending(await prepareSetup(pw)) } catch (err) { toast.error(err.message) }
    setBusy(false)
  }

  const finish = async () => {
    setBusy(true)
    try { await commitSetup(pending); toast.success("Vault created and unlocked") }
    catch (err) { toast.error(err.message) }
    setBusy(false)
  }

  if (pending)
    return (
      <Card className="max-w-lg">
        <CardHeader><CardTitle>Save your recovery code</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            This is the only way to recover your vault if you forget the master password.
            It is shown once and never stored. Without it, forgotten-password data is lost forever.
          </p>
          <div className="flex items-center gap-2 rounded-md border bg-muted p-3">
            <code className="flex-1 break-all text-sm">{pending.recoveryCode}</code>
            <Button variant="outline" size="icon" onClick={async () => {
              await navigator.clipboard.writeText(pending.recoveryCode)
              toast.success("Copied")
            }}><Copy className="h-4 w-4" /></Button>
          </div>
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={saved}
              onChange={(e) => setSaved(e.target.checked)} />
            I saved this code somewhere safe (password manager or printed copy).
          </label>
          <Button disabled={!saved || busy} onClick={finish} className="w-full">
            {busy ? "Saving..." : "Finish setup"}
          </Button>
        </CardContent>
      </Card>
    )

  return (
    <Card className="max-w-lg">
      <CardHeader><CardTitle>Set up your vault</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={create} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Your master password encrypts your secrets in this browser. It is separate from
            your login password and cannot be reset by anyone else.
          </p>
          <PasswordField label="Master password" id="master" value={pw} onChange={setPw} />
          <div className="space-y-2">
            <Label htmlFor="confirm">Confirm master password</Label>
            <Input id="confirm" type="password" autoComplete="new-password" required
              value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Deriving key..." : "Create vault"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

function UnlockCard() {
  const { unlock, recover } = useVault()
  const [mode, setMode] = useState("password")
  const [pw, setPw] = useState("")
  const [code, setCode] = useState("")
  const [newPw, setNewPw] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      if (mode === "password") await unlock(pw)
      else {
        if (!isStrong(newPw)) { setBusy(false); return toast.error(WEAK) }
        await recover(code, newPw)
        toast.success("Master password reset")
      }
    } catch (err) {
      toast.error(err.message)
    }
    setBusy(false)
  }

  return (
    <Card className="max-w-lg">
      <CardHeader><CardTitle>Unlock vault</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          {mode === "password" ? (
            <div className="space-y-2">
              <Label htmlFor="mp">Master password</Label>
              <Input id="mp" type="password" autoFocus required value={pw}
                onChange={(e) => setPw(e.target.value)} />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="rc">Recovery code</Label>
                <Input id="rc" required value={code} onChange={(e) => setCode(e.target.value)}
                  placeholder="XXXXXXXX-XXXXXXXX-..." />
              </div>
              <PasswordField label="New master password" id="newmp" value={newPw} onChange={setNewPw} />
            </>
          )}
          <Button type="submit" className="w-full" disabled={busy}>
            <Unlock className="mr-2 h-4 w-4" />
            {busy ? "Working..." : mode === "password" ? "Unlock" : "Reset and unlock"}
          </Button>
          <button type="button" className="text-sm underline"
            onClick={() => setMode(mode === "password" ? "recovery" : "password")}>
            {mode === "password" ? "Forgot master password? Use recovery code" : "Back to master password"}
          </button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function Security() {
  const { status, lock } = useVault()

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Security Center</h1>
      {status === "loading" && <p className="text-sm text-muted-foreground">Loading...</p>}
      {status === "none" && <SetupCard />}
      {status === "locked" && <UnlockCard />}
      {status === "unlocked" && (
        <Card className="max-w-lg">
          <CardContent className="space-y-4 pt-6">
            <p className="flex items-center gap-2 font-medium">
              <ShieldCheck className="h-5 w-5 text-green-600" />Vault unlocked
            </p>
            <p className="text-sm text-muted-foreground">
              It locks automatically after 5 minutes of inactivity, on refresh, and on sign out.
            </p>
            <Button variant="outline" onClick={lock}><Lock className="mr-2 h-4 w-4" />Lock now</Button>
          </CardContent>
        </Card>
      )}
      <div className="max-w-lg space-y-6">
        <AccountPanel />
        {(status === "locked" || status === "unlocked") && <MasterPanel />}
        <LockPanel />
        <MfaPanel />
        <PasswordPanel />
        <SessionsPanel />
      </div>
    </div>
  )
}