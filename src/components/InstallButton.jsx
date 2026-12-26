import { useState } from "react"
import { Download } from "lucide-react"
import { askToInstall, installSteps, isAndroid, isApplePhone, useInstalled } from "@/lib/install"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export default function InstallButton({ className }) {
  const installed = useInstalled()
  const [open, setOpen] = useState(false)
  if (installed) return null

  return (
    <>
      <Button type="button" variant="outline" className={className}
        onClick={async () => { if (!(await askToInstall())) setOpen(true) }}>
        <Download className="mr-2 h-4 w-4" /> Install app
      </Button>
      {isAndroid() && (
        <a href="/VaultX.apk" download className="mt-2 block text-center text-sm underline">Or download the APK file</a>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Install VaultX</DialogTitle>
            <DialogDescription>
              {isApplePhone() && "iPhones and iPads cannot open APK files. These steps add the same app. "}
              If you already installed it, open VaultX from your apps instead.
            </DialogDescription>
          </DialogHeader>
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {installSteps().map((s) => <li key={s}>{s}</li>)}
          </ol>
        </DialogContent>
      </Dialog>
    </>
  )
}
