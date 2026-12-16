import { Navigate, Outlet } from "react-router-dom"
import { useAuth } from "@/context/AuthContext"

export default function ProtectedRoute() {
  const { user, loading, needsMfa } = useAuth()
  if (loading)
    return <div className="flex h-screen items-center justify-center">Loading...</div>
  return user && !needsMfa ? <Outlet /> : <Navigate to="/login" replace />
}
