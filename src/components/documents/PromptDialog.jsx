import { useState } from "react"
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"

function PromptForm({ prompt, onClose }) {
  const [value, setValue] = useState(prompt.initial ?? "")
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    const v = value.trim()
    if (!v) return
    setBusy(true)
    await prompt.submit(v)
    setBusy(false)
    onClose()
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <DialogHeader>
        <DialogTitle>{prompt.title}</DialogTitle>
      </DialogHeader>
      <Input autoFocus value={value} maxLength={255} onChange={(e) => setValue(e.target.value)} />
      <DialogFooter>
        <Button type="submit" disabled={busy}>Save</Button>
      </DialogFooter>
    </form>
  )
}

export default function PromptDialog({ prompt, onClose }) {
  return (
    <Dialog open={!!prompt} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        {prompt && (
          <PromptForm
            key={`${prompt.title}\0${prompt.initial ?? ""}`}
            prompt={prompt}
            onClose={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}