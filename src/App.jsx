import { BrowserRouter, Routes, Route } from "react-router-dom"
import { Toaster } from "@/components/ui/sonner"
import { AuthProvider } from "@/context/AuthContext"
import ProtectedRoute from "@/components/ui/ProtectedRoute"
import AppShell from "@/components/layout/AppShell"
import Login from "@/pages/Login"
import Register from "@/pages/Register"
import ForgotPassword from "@/pages/ForgotPassword"
import UpdatePassword from "@/pages/UpdatePassword"
import Overview from "@/pages/Overview"
import Placeholder from "@/pages/Placeholder"
import Documents from "@/pages/Documents"
import SharedFile from "@/pages/SharedFile"

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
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
              <Route path="*" element={<Placeholder />} />
            </Route>
          </Route>
        </Routes>
        <Toaster richColors />
      </AuthProvider>
    </BrowserRouter>
  )
}