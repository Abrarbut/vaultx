import { useEffect, useState } from "react"
import { useParams } from "react-router-dom"
import { Download, Lock } from "lucide-react"
import { accessShare } from "@/lib/shares"
import { fmtBytes, previewKind } from "@/lib/files"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

function SharedText({ url }) {
  const [text, setText] = useState("Loading...")
  useEffect(() => {
    let cancelled = false
    fetch(url).then((r) => r.text()).then((t) => { if (!cancelled) setText(t.slice(0, 200_000)) })
      .catch(() => { if (!cancelled) setText("Could not load this file.") })
    return () => { cancelled = true }
  }, [url])
  return <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap break-words text-sm">{text}</pre>
}

export default function SharedFile() {
  const { token } = useParams()
  const [state, setState] = useState({ phase: "loading" })
  const [password, setPassword] = useState("")

  const applyShareResult = (r) => {
    if (r.url) return setState({ phase: "ready", file: r })
    if (r.needsPassword)
      return setState({
        phase: "password",
        error: r.status === 401 ? "Wrong password" : r.status === 429 ? r.error : "",
      })
    setState({ phase: "error" })
  }

  const fetchShare = async (pw) => {
    try {
      applyShareResult(await accessShare(token, pw))
    } catch {
      setState({ phase: "error" })
    }
  }

  useEffect(() => {
    let cancelled = false
    accessShare(token)
      .then((r) => {
        if (!cancelled) applyShareResult(r)
      })
      .catch(() => {
        if (!cancelled) setState({ phase: "error" })
      })
    return () => {
      cancelled = true
    }
  }, [token])

  const f = state.file
  const kind = f ? previewKind(f.name) : null

  return (
    <div className="flex min-h-dvh items-center justify-center p-4">
      <Card className="w-full max-w-3xl">
        <CardHeader><CardTitle>VaultX shared file</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          {state.phase === "loading" && <p className="text-sm text-muted-foreground">Loading...</p>}

          {state.phase === "error" && (
            <p className="text-sm text-muted-foreground">
              This link is unavailable. It may have expired or been revoked.
            </p>
          )}

          {state.phase === "password" && (
            <form
              className="max-w-sm space-y-3"
              onSubmit={(e) => { e.preventDefault(); fetchShare(password) }}
            >
              <p className="flex items-center gap-2 text-sm"><Lock className="h-4 w-4" />Password required</p>
              <Input aria-label="Password" type="password" autoComplete="new-password" autoFocus value={password}
                onChange={(e) => setPassword(e.target.value)} />
              {state.error && <p className="text-sm text-destructive">{state.error}</p>}
              <Button type="submit">Unlock</Button>
            </form>
          )}

          {state.phase === "ready" && (
            <>
              <div>
                <p className="break-all font-medium">{f.name}</p>
                <p className="text-sm text-muted-foreground">{fmtBytes(f.size)}</p>
              </div>
              {f.allowDownload && (
                <Button render={<a href={f.url} />} nativeButton={false}>
                  <Download className="mr-2 h-4 w-4" />Download
                </Button>
              )}
              {kind === "image" && f.url && !f.allowDownload && (
                <img src={f.url} alt={f.name} className="max-h-[70vh] object-contain" />
              )}
              {kind === "pdf" && !f.allowDownload && (
                <iframe src={f.url} title={f.name} className="h-[70vh] w-full" />
              )}
              {kind === "audio" && !f.allowDownload && <audio controls src={f.url} className="w-full" />}
              {kind === "video" && !f.allowDownload && <video controls src={f.url} className="max-h-[70vh] w-full" />}
              {kind === "text" && !f.allowDownload && <SharedText url={f.url} />}
              {!f.allowDownload && !kind && (
                <p className="text-sm text-muted-foreground">No preview available for this file type.</p>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}