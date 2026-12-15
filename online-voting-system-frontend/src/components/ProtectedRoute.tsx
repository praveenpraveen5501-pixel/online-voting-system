import { Navigate, Outlet } from 'react-router-dom'
import { getHomePathForRole, useAuth } from '../context/AuthContext'
import type { UserRole } from '../types/api'

interface ProtectedRouteProps {
  allowedRoles: UserRole[]
  loginPath?: string
}

export function ProtectedRoute({ allowedRoles, loginPath = '/login' }: ProtectedRouteProps) {
  const { user, loading } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F8FE]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#2563EB] border-t-transparent" />
          <p className="text-sm font-medium text-[#64748B]">Checking session...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to={loginPath} replace />
  }

  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />
  }

  return <Outlet />
}
