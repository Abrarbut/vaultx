import {
  LayoutDashboard,
  FileText,
  KeyRound,
  Terminal,
  CreditCard,
  StickyNote,
  Image,
  Archive,
  Star,
  ShieldCheck,
  Activity,
  Settings,
} from "lucide-react"

export const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard },
  { to: "/documents", label: "Documents", icon: FileText },
  { to: "/credentials", label: "Credentials", icon: KeyRound },
  { to: "/secrets", label: "Developer Secrets", icon: Terminal },
  { to: "/cards", label: "Payment Cards", icon: CreditCard },
  { to: "/notes", label: "Secure Notes", icon: StickyNote },
  { to: "/media", label: "Media & Files", icon: Image },
  { to: "/archives", label: "Archives", icon: Archive },
  { to: "/favorites", label: "Favorites", icon: Star },
  { to: "/security", label: "Security Center", icon: ShieldCheck },
  { to: "/monitor", label: "System Monitor", icon: Activity },
  { to: "/settings", label: "Settings", icon: Settings },
]
