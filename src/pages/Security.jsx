import { useState } from "react"
import { toast } from "sonner"
import { useVault } from "@/context/VaultContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { AccountPanel, MfaPanel, PasswordPanel, SessionsPanel } from "@/components/security/SecurityPanels"

function OldItemsCard() {
  const { openOldItems } = useVault()
  const [recovery, setRecovery] = useState(false)
  const [secret, setSecret] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      await openOldItems(secret, recovery)
      toast.success("Your older items are back. You will not be asked again.")
    } catch (err) { toast.error(err.message); setBusy(false) }
  }

  return (
    <Card className="max-w-lg">
      <CardHeader><CardTitle>Bring back your older items</CardTitle></CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            VaultX no longer uses a master password. Items you saved before need your old one, one last time.
          </p>
          <div className="space-y-2">
            <Label htmlFor="old-secret">{recovery ? "Recovery code" : "Old master password"}</Label>
            <Input id="old-secret" type={recovery ? "text" : "password"} autoComplete="new-password" required value={secret}
              onChange={(e) => setSecret(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Working..." : "Bring back my items"}</Button>
          <button type="button" className="text-sm underline" onClick={() => { setRecovery((r) => !r); setSecret("") }}>
            {recovery ? "Use the old master password" : "Use the recovery code instead"}
          </button>
        </form>
      </CardContent>
    </Card>
  )
}

export default function Security() {
  const { hasOldItems } = useVault()
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Security Center</h1>
      {hasOldItems && <OldItemsCard />}
      <div className="max-w-lg space-y-6">
        <AccountPanel />
        <MfaPanel />
        <PasswordPanel />
        <SessionsPanel />
      </div>
    </div>
  )
}
