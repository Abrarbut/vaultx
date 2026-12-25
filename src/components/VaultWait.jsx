import { useVault } from "@/context/VaultContext"
import { Button } from "@/components/ui/button"

/** Shown for the short moment before saved items can be opened. */
export default function VaultWait({ title }) {
  const { status, retry } = useVault()
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {status === "error" ? (
        <>
          <p className="text-sm text-muted-foreground">Could not load your account. Check your internet connection.</p>
          <Button onClick={retry}>Try again</Button>
        </>
      ) : <p role="status" className="text-sm text-muted-foreground">Loading...</p>}
    </div>
  )
}
