import { useState } from "react"
import { toast } from "sonner"
import { Copy, Eye, EyeOff } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

function Row({ label, value, secret, mono }) {
  const [show, setShow] = useState(false)
  if (!value) return null
  const copy = async () => {
    try { await navigator.clipboard.writeText(value.replace(/ (?=\d{4})/g, "")); toast.success(`${label} copied`) }
    catch { toast.error("Could not copy") }
  }
  return (
    <div className="flex items-center gap-2 border-b py-1.5 text-sm last:border-0">
      <dt className="w-32 shrink-0 text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 flex-1 break-words ${mono ? "font-mono" : ""}`}>{secret && !show ? secret : value}</dd>
      {secret && (
        <>
          <Button variant="ghost" size="icon" aria-label={`${show ? "Hide" : "Show"} ${label}`} onClick={() => setShow((v) => !v)}>
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="icon" aria-label={`Copy ${label}`} onClick={copy}><Copy className="h-4 w-4" /></Button>
        </>
      )}
    </div>
  )
}

function Body({ row, secrets: s }) {
  return (
    <>
      <DialogHeader><DialogTitle>{row.nickname}</DialogTitle></DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        {[["Front", s.front], ["Back", s.back]].map(([label, src]) => (
          <figure key={label} className="space-y-1">
            <figcaption className="text-xs font-medium text-muted-foreground">{label}</figcaption>
            {src
              ? <img src={src} alt={`${label} of ${row.nickname}`} className="mx-auto max-h-[45vh] rounded-lg object-contain shadow" />
              : <div className="flex h-36 items-center justify-center rounded-lg border border-dashed text-xs text-muted-foreground">No photo</div>}
          </figure>
        ))}
      </div>
      <dl>
        <Row label="Card number" mono value={s.number?.replace(/(.{4})(?=.)/g, "$1 ")} secret={`•••• •••• •••• ${row.last_four}`} />
        <Row label="Expiry" value={`${String(row.expiry_month).padStart(2, "0")}/${row.expiry_year}`} />
        <Row label="CVV" mono value={s.cvv} secret="•••" />
        <Row label="Cardholder" value={s.cardholder} />
        <Row label="Bank" value={row.issuing_bank} />
        <Row label="Country" value={s.country} />
        <Row label="Billing info" value={s.billing} />
        <Row label="Notes" value={s.notes} />
      </dl>
      <div className="flex gap-1"><Badge variant="outline">{row.card_type}</Badge><Badge variant="outline">{row.network}</Badge></div>
    </>
  )
}

export default function CardView({ view, onClose }) {
  return (
    <Dialog open={!!view} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">{view && <Body {...view} />}</DialogContent>
    </Dialog>
  )
}
