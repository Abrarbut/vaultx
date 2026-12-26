import { Suspense, useCallback, useEffect, useState } from "react"
import { NavLink, Outlet, useNavigate } from "react-router-dom"
import {
  LogOut, Menu, Search, Settings, Shield, User,
} from "lucide-react"
import Notices from "@/components/Notices"
import { NAV } from "@/components/layout/nav"
import { supabase } from "@/lib/supabase"
import { recordVisit } from "@/lib/admin"
import { isAdmin } from "@/lib/monitor"
import { countWaiting } from "@/lib/storage"
import { getProfile } from "@/lib/profile"
import { useAuth } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import ProfilePhoto from "@/components/ProfilePhoto"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem,
  DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export default function AppShell() {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState("")
  const { user } = useAuth()
  const navigate = useNavigate()
  const [admin, setAdmin] = useState(false)
  const [profile, setProfile] = useState(null)
  const [profileFailed, setProfileFailed] = useState(false)

  // Only hides the links. The database itself refuses admin data to everyone else.
  useEffect(() => {
    recordVisit()
    isAdmin().then(setAdmin).catch(() => setAdmin(false))
  }, [user?.id])

  // Shown next to Admin in the menu: people waiting for more storage
  const [waiting, setWaiting] = useState(0)
  const loadWaiting = useCallback(() => countWaiting().then(setWaiting).catch(() => {}), [])
  useEffect(() => { if (admin) loadWaiting() }, [admin, loadWaiting])

  const loadProfile = useCallback(() =>
    getProfile()
      .then((p) => { setProfile(p); setProfileFailed(false) })
      .catch(() => setProfileFailed(true)), [])
  useEffect(() => { loadProfile() }, [user?.id, loadProfile])

  const signOut = async () => {
    await supabase.auth.signOut()
    navigate("/login")
  }

  return (
    <div className="flex h-dvh overflow-hidden">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-background focus:p-2">Skip to content</a>
      {open && (
        <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setOpen(false)} />
      )}

      <aside
        className={`fixed z-40 flex h-full w-64 max-w-[85vw] flex-col border-r bg-card transition-transform md:static md:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-14 items-center gap-2 border-b px-4 font-semibold">
          <img src="/favicon.svg" alt="" className="h-8 w-8" /> VaultX
        </div>
        <nav aria-label="Main" className="flex-1 space-y-1 overflow-y-auto p-2">
          {NAV.filter((n) => admin || !n.adminOnly).map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === "/"}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors md:py-2 ${
                  isActive ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`
              }
            >
              <Icon className="h-4 w-4" /> {label}
              {to === "/admin" && waiting > 0 && (
                <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-medium text-primary-foreground" aria-label={`${waiting} waiting`}>{waiting}</span>
              )}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-card px-3 sm:gap-3 sm:px-4">
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu" onClick={() => setOpen(true)}>
            <Menu className="h-5 w-5" />
          </Button>
          <form
            role="search"
            className="relative min-w-0 max-w-md flex-1"
            onSubmit={(e) => {
              e.preventDefault()
              navigate(q.trim() ? `/documents?q=${encodeURIComponent(q.trim())}` : "/documents")
            }}
          >
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="search" autoComplete="off"
              aria-label="Search documents"
              placeholder="Search documents..."
              className="pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </form>
          <div className="hidden flex-1 sm:block" />

          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu" />}>
              <ProfilePhoto profile={profile} email={user?.email} className="size-8 text-sm" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="font-normal">
                  {profile?.display_name && <p className="truncate text-sm font-medium">{profile.display_name}</p>}
                  <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem onClick={() => navigate("/profile")}>
                  <User className="mr-2 h-4 w-4" /> Profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/settings")}>
                  <Settings className="mr-2 h-4 w-4" /> Settings
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/security")}>
                  <Shield className="mr-2 h-4 w-4" /> Security Center
                </DropdownMenuItem>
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

        <main id="main" tabIndex={-1} className="flex-1 overflow-y-auto overflow-x-hidden p-4 pb-10 outline-none md:p-6">
          <Notices key={user?.id} />
          <Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading...</p>}>
            <Outlet context={{ profile, setProfile, loadProfile, profileFailed, loadWaiting }} />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
