import { useState } from "react"
import { toast } from "sonner"
import { Copy, Eye, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"

const face = "relative flex aspect-[1.586] w-full flex-col justify-between overflow-hidden rounded-2xl border border-neutral-700 bg-gradient-to-br from-neutral-800 to-black text-white shadow-lg"

function Front({ row, secrets, show }) {
  const number = show && secrets.number ? secrets.number : `${"•".repeat(12)}${row.last_four}`
  return (
    <div className={`${face} p-5`} data-testid="card-front">
      <div className="flex items-start justify-between gap-2">
        <span className="truncate font-semibold">{row.issuing_bank || "Bank card"}</span>
        <span className="text-xs uppercase tracking-widest text-neutral-300">{row.card_type}</span>
      </div>
      <div aria-hidden="true" className="grid h-8 w-11 grid-cols-3 gap-px overflow-hidden rounded-md bg-neutral-500 p-px">
        {Array.from({ length: 6 }, (_, i) => <span key={i} className="bg-neutral-300" />)}
      </div>
      <p className="whitespace-nowrap font-mono text-base tracking-wider sm:text-lg">{number.replace(/(.{4})(?=.)/g, "$1 ")}</p>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0"><p className="text-[10px] uppercase text-neutral-400">Name</p><p className="truncate text-sm">{secrets.cardholder || "-"}</p></div>
        <div><p className="text-[10px] uppercase text-neutral-400">Expires</p>
          <p className="font-mono text-sm">{String(row.expiry_month).padStart(2, "0")}/{String(row.expiry_year).slice(-2)}</p></div>
        <span className="text-sm font-bold uppercase italic">{row.network === "other" ? "" : row.network}</span>
      </div>
    </div>
  )
}

function Back({ secrets, show }) {
  return (
    <div className={`${face} py-5`} data-testid="card-back">
      <div aria-hidden="true" className="h-10 bg-neutral-950" />
      <div className="flex items-center gap-3 px-5">
        <div aria-hidden="true" className="h-8 flex-1 rounded bg-neutral-300" />
        <span className="text-xs text-neutral-400">CVV</span>
        <span className="rounded bg-white px-2 py-1 font-mono text-sm text-black">{secrets.cvv ? (show ? secrets.cvv : "•••") : "-"}</span>
      </div>
      <p className="line-clamp-2 px-5 text-xs text-neutral-300">{secrets.notes}</p>
    </div>
  )
}

function Body({ row, secrets }) {
  const [show, setShow] = useState(false)
  const copy = async (label, value) => {
    try { await navigator.clipboard.writeText(value); toast.success(`${label} copied`) }
    catch { toast.error("Could not copy") }
  }
  const more = [["Country", secrets.country], ["Billing info", secrets.billing]].filter(([, v]) => v)
  return (
    <>
      <DialogHeader><DialogTitle>{row.nickname}</DialogTitle></DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Front row={row} secrets={secrets} show={show} />
        <Back secrets={secrets} show={show} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => setShow((v) => !v)}>
          {show ? <EyeOff className="mr-2 h-4 w-4" /> : <Eye className="mr-2 h-4 w-4" />}{show ? "Hide details" : "Show details"}
        </Button>
        {secrets.number && <Button variant="outline" onClick={() => copy("Card number", secrets.number)}><Copy className="mr-2 h-4 w-4" />Copy number</Button>}
      </div>
      {more.map(([k, v]) => <p key={k} className="text-sm"><span className="text-muted-foreground">{k}: </span>{v}</p>)}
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
