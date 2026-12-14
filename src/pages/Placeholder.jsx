import { useLocation } from "react-router-dom"
import { NAV } from "@/components/layout/AppShell"

export default function Placeholder() {
  const { pathname } = useLocation()
  const item = NAV.find((n) => n.to === pathname)
  const Icon = item?.icon
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      {Icon && <Icon className="h-12 w-12 text-muted-foreground" />}
      <h1 className="text-2xl font-semibold">{item?.label ?? "Not found"}</h1>
      <p className="text-muted-foreground">This module is coming in a later phase.</p>
    </div>
  )
}