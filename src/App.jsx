import { BrowserRouter, Routes, Route } from "react-router-dom"
import { Toaster } from "@/components/ui/sonner"
import { AuthProvider } from "@/context/AuthContext"
import { VaultProvider } from "@/context/VaultContext"
import ProtectedRoute from "@/components/ui/ProtectedRoute"
import AppShell from "@/components/layout/AppShell"
import Login from "@/pages/Login"
import Register from "@/pages/Register"
import ForgotPassword from "@/pages/ForgotPassword"
import UpdatePassword from "@/pages/UpdatePassword"
import Overview from "@/pages/Overview"
import Placeholder from "@/pages/Placeholder"
import Documents from "@/pages/Documents"
import Security from "@/pages/Security"
import SharedFile from "@/pages/SharedFile"
import Credentials from "@/pages/Credentials"
import Secrets from "@/pages/Secrets"
import Cards from "@/pages/Cards"
import Notes from "@/pages/Notes"
import Monitor from "@/pages/Monitor"
import Backup from "@/pages/Backup"


export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <VaultProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/update-password" element={<UpdatePassword />} />
            <Route path="/s/:token" element={<SharedFile />} />

            <Route element={<ProtectedRoute />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<Overview />} />
                <Route path="/documents" element={<Documents />} />
                <Route path="/security" element={<Security />} />
                <Route path="/credentials" element={<Credentials />} />
                <Route path="/secrets" element={<Secrets />} />
                <Route path="/cards" element={<Cards />} />
                <Route path="/notes" element={<Notes />} />
                <Route path="/media" element={<Documents key="media" title="Media & Files" only={["image", "audio", "video"]} />} />
                <Route path="/archives" element={<Documents key="archives" title="Archives" only={["archive"]} />} />
                <Route path="/monitor" element={<Monitor />} />
                <Route path="/backup" element={<Backup />} />
                <Route path="*" element={<Placeholder />} />
              </Route>
            </Route>
          </Routes>
          <Toaster richColors />
        </VaultProvider>
      </AuthProvider>
    </BrowserRouter>
  )
}