import { lazy, Suspense } from "react"
import { BrowserRouter, Routes, Route } from "react-router-dom"
import { Toaster } from "@/components/ui/sonner"
import { AuthProvider } from "@/context/AuthContext"
import { VaultProvider } from "@/context/VaultContext"
import ProtectedRoute from "@/components/ui/ProtectedRoute"
import ErrorBoundary from "@/components/ErrorBoundary"
import AppShell from "@/components/layout/AppShell"
import Login from "@/pages/Login"
import Register from "@/pages/Register"
import ForgotPassword from "@/pages/ForgotPassword"
import UpdatePassword from "@/pages/UpdatePassword"
import Overview from "@/pages/Overview"
import NotFound from "@/pages/NotFound"

const Documents = lazy(() => import("@/pages/Documents"))
const Credentials = lazy(() => import("@/pages/Credentials"))
const Secrets = lazy(() => import("@/pages/Secrets"))
const Cards = lazy(() => import("@/pages/Cards"))
const Notes = lazy(() => import("@/pages/Notes"))
const Security = lazy(() => import("@/pages/Security"))
const Backup = lazy(() => import("@/pages/Backup"))
const Admin = lazy(() => import("@/pages/Admin"))
const Privacy = lazy(() => import("@/pages/Privacy"))
const Monitor = lazy(() => import("@/pages/Monitor"))
const Profile = lazy(() => import("@/pages/Profile"))
const Settings = lazy(() => import("@/pages/Settings"))
const Favorites = lazy(() => import("@/pages/Favorites"))
const SharedFile = lazy(() => import("@/pages/SharedFile"))

// On phones, messages at the bottom would cover buttons such as Save
const PHONE = window.matchMedia("(max-width: 767px)").matches

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <VaultProvider>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route path="/register" element={<Register />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/update-password" element={<UpdatePassword />} />
              <Route
                path="/privacy"
                element={
                  <Suspense fallback={<p className="p-4 text-sm" role="status">Loading...</p>}>
                    <Privacy />
                  </Suspense>
                }
              />
              <Route
                path="/s/:token"
                element={
                  <Suspense fallback={<p className="p-4 text-sm" role="status">Loading...</p>}>
                    <SharedFile />
                  </Suspense>
                }
              />

              <Route element={<ProtectedRoute />}>
                <Route element={<AppShell />}>
                  <Route path="/" element={<Overview />} />
                  <Route path="/documents" element={<Documents />} />
                  <Route path="/credentials" element={<Credentials />} />
                  <Route path="/secrets" element={<Secrets />} />
                  <Route path="/cards" element={<Cards />} />
                  <Route path="/notes" element={<Notes />} />
                  <Route path="/media" element={<Documents key="media" title="Media & Files" only={["image", "audio", "video"]} />} />
                  <Route path="/archives" element={<Documents key="archives" title="Archives" only={["archive"]} />} />
                  <Route path="/favorites" element={<Favorites />} />
                  <Route path="/security" element={<Security />} />
                  <Route path="/backup" element={<Backup />} />
                  <Route path="/admin" element={<Admin />} />
                  <Route path="/monitor" element={<Monitor />} />
                  <Route path="/profile" element={<Profile />} />
                  <Route path="/settings" element={<Settings />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
            </Routes>
            <Toaster richColors position={PHONE ? "top-center" : "bottom-right"} mobileOffset={{ top: 64 }} />
          </VaultProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  )
}
