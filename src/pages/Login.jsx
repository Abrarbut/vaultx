import { useState } from "react"
import { Link, Navigate } from "react-router-dom"
import { toast } from "sonner"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

export default function Login() {
  const { user, loading, needsMfa, refreshAal } = useAuth()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [busy, setBusy] = useState(false)

  if (user && !loading && !needsMfa) return <Navigate to="/" replace />

  const onSubmit = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) toast.error(error.message)
  }

  const onVerify = async (e) => {
    e.preventDefault()
    setBusy(true)
    const { data: list } = await supabase.auth.mfa.listFactors()
    const factor = list?.totp?.[0]
    if (!factor) {
      setBusy(false)
      return toast.error("No authenticator found")
    }
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: factor.id,
      code: code.trim(),
    })
    setBusy(false)
    if (error) return toast.error(error.message)
    await refreshAal()
  }

  if (user && needsMfa)
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader><CardTitle>Two-factor authentication</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={onVerify} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="code">6-digit code from your authenticator app</Label>
                <Input id="code" inputMode="numeric" autoComplete="one-time-code" autoFocus
                  maxLength={6} required value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
              <Button type="submit" className="w-full" disabled={busy}>
                {busy ? "Verifying..." : "Verify"}
              </Button>
            </form>
            <button className="mt-4 text-sm underline" onClick={() => supabase.auth.signOut()}>
              Sign out
            </button>
          </CardContent>
        </Card>
      </div>
    )

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader><CardTitle>Sign in to VaultX</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" required value={email}
                onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" required value={password}
                onChange={(e) => setPassword(e.target.value)} />
            </div>
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? "Signing in..." : "Sign in"}
            </Button>
          </form>
          <div className="mt-4 flex justify-between text-sm">
            <Link to="/forgot-password" className="underline">Forgot password?</Link>
            <Link to="/register" className="underline">Create account</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
