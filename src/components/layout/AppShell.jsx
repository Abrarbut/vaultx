import { Suspense, useEffect, useState } from "react"
import { NavLink, Outlet, useNavigate } from "react-router-dom"
import {
  Lock, Menu, Search, LogOut, Settings, Shield, ShieldCheck, Unlock,
} from "lucide-react"
import { NAV } from "@/components/layout/nav"
import { supabase } from "@/lib/supabase"
import { recordVisit } from "@/lib/admin"
import { isAdmin } from "@/lib/monitor"
import { useAuth } from "@/context/AuthContext"
import { useVault } from "@/context/VaultContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export default function AppShell() {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const { user } = useAuth()
  const { status: vaultStatus, lock } = useVault()
  const navigate = useNavigate()
  const [admin, setAdmin] = useState(false)

  // Only hides the links. The database itself refuses admin data to everyone else.
  useEffect(() => {
    recordVisit()
    isAdmin().then(setAdmin).catch(() => setAdmin(false))
  }, [user?.id])

  const initial = (user?.email?.[0] ?? "U").toUpperCase()

  const signOut = async () => {
    await supabase.auth.signOut()
    navigate("/login")
  }

  const vaultColor = vaultStatus === "unlocked"
    ? "text-green-600"
    : vaultStatus === "locked"
      ? "text-yellow-600"
      : "text-muted-foreground"

  const VaultIcon = vaultStatus === "unlocked" ? ShieldCheck : Shield

  return (
    <div className="flex h-screen overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-background focus:p-2">Skip to content</a>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setOpen(false)} />
      )}

      <aside
        className={`fixed z-40 flex h-full w-64 flex-col border-r bg-background transition-transform md:static md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center gap-2 border-b px-4 font-semibold">
          <Lock className="h-5 w-5" /> VaultX
          {vaultStatus === "unlocked" && (
            <Badge variant="outline" className="ml-auto text-xs text-green-600">Open</Badge>
          )}
          {vaultStatus === "locked" && (
            <Badge variant="outline" className="ml-auto text-xs text-yellow-600">Locked</Badge>
          )}
        </div>
        <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-2">
          {NAV.filter((n) => admin || !n.adminOnly).map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`
              }
            >
              <Icon className="h-4 w-4" /> {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t p-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <VaultIcon className={`h-4 w-4 ${vaultColor}`} />
            <span>
              {vaultStatus === "unlocked"
                ? "Vault unlocked"
                : vaultStatus === "locked"
                  ? "Vault locked"
                  : vaultStatus === "none"
                    ? "Vault not set up"
                    : "Loading..."}
            </span>
            {vaultStatus === "unlocked" && (
              <button
                onClick={lock}
                className="ml-auto rounded p-1 hover:bg-muted"
                title="Lock vault"
              >
                <Lock className="h-3.5 w-3.5" />
              </button>
            )}
            {vaultStatus === "locked" && (
              <button
                onClick={() => navigate("/security")}
                className="ml-auto rounded p-1 hover:bg-muted"
                title="Unlock vault"
              >
                <Unlock className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center gap-3 border-b px-4">
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <form
            role="search"
            className="relative max-w-md flex-1"
            onSubmit={(e) => {
              e.preventDefault()
              navigate(q.trim() ? `/documents?q=${encodeURIComponent(q.trim())}` : "/documents")
            }}
          >
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              aria-label="Search documents"
              placeholder="Search documents..."
              className="pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </form>
          <div className="flex-1" />

          {/* Vault quick toggle */}
          {vaultStatus === "unlocked" && (
            <Button
              variant="ghost"
              size="icon"
              className="hidden sm:flex"
              title="Lock vault"
              onClick={lock}
            >
              <ShieldCheck className="h-5 w-5 text-green-600" />
            </Button>
          )}
          {vaultStatus === "locked" && (
            <Button
              variant="ghost"
              size="icon"
              className="hidden sm:flex"
              title="Unlock vault"
              onClick={() => navigate("/security")}
            >
              <Shield className="h-5 w-5 text-yellow-600" />
            </Button>
          )}

          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu" />}>
              <Avatar className="h-8 w-8">
                <AvatarFallback>{initial}</AvatarFallback>
              </Avatar>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="font-normal">
                  <p className="truncate text-sm font-medium">{user?.email}</p>
                  <p className="text-xs text-muted-foreground">
                    Vault: {vaultStatus === "unlocked" ? "Unlocked" : vaultStatus === "locked" ? "Locked" : "Not set up"}
                  </p>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => navigate("/settings")}>
                  <Settings className="mr-2 h-4 w-4" /> Settings
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/security")}>
                  <Shield className="mr-2 h-4 w-4" /> Security Center
                </DropdownMenuItem>
                {vaultStatus === "unlocked" && (
                  <DropdownMenuItem onClick={lock}>
                    <Lock className="mr-2 h-4 w-4" /> Lock vault
                  </DropdownMenuItem>
                )}
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={signOut}>
                  <LogOut className="mr-2 h-4 w-4" /> Sign out
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto p-4 outline-none md:p-6">
          <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading...</p>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
