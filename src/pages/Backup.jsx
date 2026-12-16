import { useEffect, useState } from "react"
import { toast } from "sonner"
import { Download, Upload } from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { useVault } from "@/context/VaultContext"
import { isStrong } from "@/lib/password"
import { fmtBytes } from "@/lib/files"
import {
  createDataBackup, createFilesBackup, inspectFiles, listBackups, parseDataBackup,
  restoreData, restoreFiles, verifyDecryption,
} from "@/lib/backup"
import PasswordField from "@/components/PasswordField"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

function save(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

const Section = ({ title, children }) => (
  <Card>
    <CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader>
    <CardContent className="space-y-3 text-sm">{children}</CardContent>
  </Card>
)

function Last({ b, label }) {
  if (!b) return <p className="text-destructive">No {label} backup yet.</p>
  const d = Math.floor((Date.now() - new Date(b.created_at)) / 864e5)
  return (
    <p className={d > 30 ? "text-destructive" : "text-muted-foreground"}>
      Last {label} backup: {d === 0 ? "today" : `${d} day(s) ago`} ({fmtBytes(b.size_bytes)})
      {d > 30 ? ". Overdue." : ""}
    </p>
  )
}

export default function Backup() {
  const { user } = useAuth()
  const vault = useVault()
  const [backups, setBackups] = useState([])
  const [pw, setPw] = useState("")
  const [pw2, setPw2] = useState("")
  const [busy, setBusy] = useState("")
  const [progress, setProgress] = useState("")
  const [file, setFile] = useState(null)
  const [restorePw, setRestorePw] = useState("")
  const [report, setReport] = useState([])

  const refresh = () => listBackups().then(setBackups).catch(() => {})
  useEffect(() => { refresh() }, [])
  const isZip = !!file && file.name.toLowerCase().endsWith(".zip")
  const lastOf = (k) => backups.find((b) => b.kind === k)

  const run = async (name, fn) => {
    setBusy(name); setReport([])
    try { await fn() } catch (e) { toast.error(e.message) }
    finally { setBusy(""); setProgress("") }
  }

  const dataBackup = () => run("data", async () => {
    if (!isStrong(pw)) throw new Error("Use 12+ characters with upper, lower, number and symbol")
    if (pw !== pw2) throw new Error("Passwords do not match")
    const { blob, name } = await createDataBackup(pw)
    save(blob, name)
    setPw(""); setPw2("")
    await refresh()
    toast.success("Encrypted backup downloaded")
  })

  const filesBackup = () => run("files", async () => {
    const { blob, name } = await createFilesBackup((i, n) => setProgress(`${i + 1}/${n}`))
    save(blob, name)
    await refresh()
    toast.success("Files backup downloaded")
  })

  const test = () => run("test", async () => {
    if (isZip) return setReport(inspectFiles(await file.arrayBuffer()))
    const data = await parseDataBackup(await file.text(), restorePw)
    const lines = [
      `Created: ${new Date(data.created_at).toLocaleString()}`,
      ...Object.entries(data.tables).map(([t, r]) => `${t}: ${r.length}`),
      `Vault key record: ${data.vault_settings ? "included" : "missing"}`,
    ]
    if (vault.status === "unlocked") {
      const d = await verifyDecryption(vault, data)
      lines.push(d.failed
        ? `FAILED: ${d.failed} of ${d.checked} encrypted items do not decrypt with your current vault key`
        : `OK: all ${d.checked} encrypted items decrypt`)
    } else lines.push("Unlock the vault to also test decryption.")
    setReport(lines)
  })

  const restore = () => run("restore", async () => {
    if (!confirm("Restore into this account? Existing items are never overwritten.")) return
    if (isZip) {
      const r = await restoreFiles(await file.arrayBuffer(), user.id,
        (i, n) => setProgress(`${i + 1}/${n}`))
      return setReport([
        `Restored: ${r.restored}`,
        `Skipped (already exist): ${r.skipped}`,
        `Failed: ${r.failed.length}${r.failed.length ? ` (${r.failed.join(", ")})` : ""}`,
      ])
    }
    const data = await parseDataBackup(await file.text(), restorePw)
    const fresh = vault.status === "none"
    if (!fresh && vault.status !== "unlocked") throw new Error("Unlock the vault first")
    let restoreEncrypted = fresh ? !!data.vault_settings : true
    if (!fresh && (await verifyDecryption(vault, data)).failed) restoreEncrypted = false
    const r = await restoreData(data, { userId: user.id, restoreEncrypted, restoreVault: fresh })
    setReport([
      ...Object.entries(r).map(([t, v]) => `${t}: ${v.added} added, ${v.skipped} skipped`),
      restoreEncrypted ? "" : "Encrypted items were skipped: this backup uses a different vault key.",
      fresh && restoreEncrypted
        ? "Reload the page, then unlock with the master password the backup was made with."
        : "",
    ].filter(Boolean))
    await refresh()
  })

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-semibold">Backup and Recovery</h1>

      <Section title="Status">
        <Last b={lastOf("data")} label="data" />
        <Last b={lastOf("files")} label="files" />
      </Section>

      <Section title="1. Data backup (encrypted)">
        <p className="text-muted-foreground">
          Credentials, secrets, cards, notes, folders, tags and your wrapped vault key, in one
          file encrypted with a backup password. Use a different password from your master
          password, and store it in a password manager. If you lose it, the backup is unreadable.
        </p>
        <PasswordField id="bkpw" label="Backup password" value={pw} onChange={setPw} />
        <div className="space-y-2">
          <Label htmlFor="bkpw2">Confirm backup password</Label>
          <Input id="bkpw2" type="password" autoComplete="new-password" value={pw2}
            onChange={(e) => setPw2(e.target.value)} />
        </div>
        <Button onClick={dataBackup} disabled={!!busy}>
          <Download className="mr-2 h-4 w-4" />{busy === "data" ? "Encrypting..." : "Download data backup"}
        </Button>
      </Section>

      <Section title="2. Files backup (zip)">
        <p className="text-muted-foreground">
          All uploaded documents plus their metadata. The zip is NOT encrypted, so keep it on an
          encrypted disk or in private storage. Large libraries use a lot of browser memory.
        </p>
        <Button onClick={filesBackup} disabled={!!busy}>
          <Download className="mr-2 h-4 w-4" />
          {busy === "files" ? `Zipping ${progress}...` : "Download files backup"}
        </Button>
      </Section>

      <Section title="3. Test or restore a backup">
        <p className="text-muted-foreground">
          Always run Test first. It changes nothing. Restore never overwrites existing items.
          For a full recovery, restore the data backup first, then the files zip.
        </p>
        <Input type="file" accept=".vaultx,.zip,.json"
          onChange={(e) => { setFile(e.target.files[0] ?? null); setReport([]) }} />
        {file && !isZip && (
          <Input type="password" placeholder="Backup password" autoComplete="off"
            value={restorePw} onChange={(e) => setRestorePw(e.target.value)} />
        )}
        <div className="flex gap-2">
          <Button variant="outline" onClick={test} disabled={!file || !!busy}>
            {busy === "test" ? "Testing..." : "Test backup"}
          </Button>
          <Button onClick={restore} disabled={!file || !!busy}>
            <Upload className="mr-2 h-4 w-4" />
            {busy === "restore" ? `Restoring ${progress}...` : "Restore"}
          </Button>
        </div>
        {report.length > 0 && (
          <ul className="space-y-1 rounded-md border bg-muted p-3 text-xs">
            {report.map((l, i) => <li key={i}>{l}</li>)}
          </ul>
        )}
      </Section>
    </div>
  )
}
