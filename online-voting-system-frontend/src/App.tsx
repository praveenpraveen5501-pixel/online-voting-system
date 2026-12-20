import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, getHomePathForRole, useAuth } from './context/AuthContext'
import { ProtectedRoute } from './components/ProtectedRoute'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { AdminSetupPage } from './pages/AdminSetupPage'
import { AdminLoginPage } from './pages/AdminLoginPage'
import { AdminPortalPage } from './pages/AdminPortalPage'
import { AdminForgotPasswordPage } from './pages/AdminForgotPasswordPage'
import { AdminResetPasswordPage } from './pages/AdminResetPasswordPage'
import { AuditorLoginPage } from './pages/AuditorLoginPage'
import { WelcomePage } from './pages/WelcomePage'
import { VoterDashboardPage } from './pages/voter/VoterDashboardPage'
import { VoterElectionsPage } from './pages/voter/VoterElectionsPage'
import { VoterElectionDetailPage } from './pages/voter/VoterElectionDetailPage'
import { VoterHistoryPage } from './pages/voter/VoterHistoryPage'
import { VoterResultsPage } from './pages/voter/VoterResultsPage'
import { VoterNotificationsPage } from './pages/voter/VoterNotificationsPage'
import { VoterProfilePage } from './pages/voter/VoterProfilePage'
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage'
import { AdminElectionsPage } from './pages/admin/AdminElectionsPage'
import { AdminCandidatesPage } from './pages/admin/AdminCandidatesPage'
import { AdminVotersPage } from './pages/admin/AdminVotersPage'
import { AdminMonitorResultsPage } from './pages/admin/AdminMonitorResultsPage'
import { AdminAuditLogsPage } from './pages/admin/AdminAuditLogsPage'
import { AdminSettingsPage } from './pages/admin/AdminSettingsPage'
import { AuditorDashboardPage } from './pages/auditor/AuditorDashboardPage'
import { AuditorElectionsPage } from './pages/auditor/AuditorElectionsPage'
import { AuditorAuditLogsPage } from './pages/auditor/AuditorAuditLogsPage'
import { AuditorReportsPage } from './pages/auditor/AuditorReportsPage'

function RootRedirect() {
  const { user, loading } = useAuth()
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F8FE]">
        <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#2563EB] border-t-transparent" />
      </div>
    )
  }
  if (user && import.meta.env.MODE === 'admin' && user.role === 'voter') {
    return <CrossPortalRedirect portal="voter" />
  }
  if (
    user &&
    import.meta.env.MODE === 'voter' &&
    (user.role === 'admin' || user.role === 'auditor')
  ) {
    return <CrossPortalRedirect portal="admin" />
  }
  if (!user && import.meta.env.MODE === 'admin') {
    return <Navigate to="/admin/portal" replace />
  }
  return user ? <Navigate to={getHomePathForRole(user.role)} replace /> : <WelcomePage />
}

function CrossPortalRedirect({ portal }: { portal: 'admin' | 'voter' }) {
  const location = useLocation()
  const portalUrl =
    portal === 'admin'
      ? import.meta.env.VITE_ADMIN_PORTAL_URL
      : import.meta.env.VITE_VOTER_PORTAL_URL
  const destination = portalUrl
    ? `${portalUrl.replace(/\/$/, '')}${location.pathname}${location.search}${location.hash}`
    : null

  useEffect(() => {
    if (destination) {
      window.location.replace(destination)
    }
  }, [destination])

  if (destination) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F8FE]">
        <p className="text-sm font-medium text-[#64748B]">Opening the {portal} portal...</p>
      </div>
    )
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F5F8FE] px-4">
      <p className="text-sm text-[#475569]">
        This page is part of the separate {portal} portal. Configure its public URL for this build.
      </p>
      {portalUrl ? (
        <a
          href={`${portalUrl.replace(/\/$/, '')}${location.pathname}${location.search}${location.hash}`}
          className="text-sm font-semibold text-[#2563EB] hover:underline"
        >
          Open the {portal} portal
        </a>
      ) : null}
    </main>
  )
}

function DevelopmentRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/welcome" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/admin/portal" element={<AdminPortalPage />} />
      <Route path="/admin/register" element={<AdminSetupPage />} />
      <Route path="/admin/setup" element={<AdminSetupPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin/forgot-password" element={<AdminForgotPasswordPage />} />
      <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />
      {voterRouteElements()}
      {adminRouteElements()}
      {auditorRouteElements()}
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  )
}

function voterRouteElements() {
  return (
    <Route element={<ProtectedRoute allowedRoles={['voter']} />}>
      <Route path="/voter" element={<VoterDashboardPage />} />
      <Route path="/voter/elections" element={<VoterElectionsPage />} />
      <Route path="/voter/elections/:id" element={<VoterElectionDetailPage />} />
      <Route path="/voter/history" element={<VoterHistoryPage />} />
      <Route path="/voter/results" element={<VoterResultsPage />} />
      <Route path="/voter/notifications" element={<VoterNotificationsPage />} />
      <Route path="/voter/profile" element={<VoterProfilePage />} />
    </Route>
  )
}

function adminRouteElements() {
  return (
    <Route element={<ProtectedRoute allowedRoles={['admin']} loginPath="/admin/login" />}>
      <Route path="/admin" element={<AdminDashboardPage />} />
      <Route path="/admin/elections" element={<AdminElectionsPage />} />
      <Route path="/admin/candidates" element={<AdminCandidatesPage />} />
      <Route path="/admin/voters" element={<AdminVotersPage />} />
      <Route path="/admin/results" element={<AdminMonitorResultsPage />} />
      <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
      <Route path="/admin/settings" element={<AdminSettingsPage />} />
    </Route>
  )
}

function auditorRouteElements(loginPath = '/login') {
  return (
    <Route element={<ProtectedRoute allowedRoles={['auditor']} loginPath={loginPath} />}>
      <Route path="/auditor" element={<AuditorDashboardPage />} />
      <Route path="/auditor/elections" element={<AuditorElectionsPage />} />
      <Route path="/auditor/audit-logs" element={<AuditorAuditLogsPage />} />
      <Route path="/auditor/reports" element={<AuditorReportsPage />} />
    </Route>
  )
}

function AdminPortalRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin/portal" replace />} />
      <Route path="/welcome" element={<Navigate to="/admin/portal" replace />} />
      <Route path="/admin/portal" element={<AdminPortalPage />} />
      <Route path="/admin/register" element={<AdminSetupPage />} />
      <Route path="/admin/setup" element={<AdminSetupPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route path="/admin/forgot-password" element={<AdminForgotPasswordPage />} />
      <Route path="/admin/reset-password" element={<AdminResetPasswordPage />} />
      <Route path="/login" element={<Navigate to="/admin/login" replace />} />
      <Route path="/register" element={<Navigate to="/admin/login" replace />} />
      <Route path="/auditor/login" element={<AuditorLoginPage />} />
      <Route path="/voter/*" element={<CrossPortalRedirect portal="voter" />} />
      {adminRouteElements()}
      {auditorRouteElements('/auditor/login')}
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  )
}

function VoterPortalRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/welcome" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/admin/*" element={<CrossPortalRedirect portal="admin" />} />
      <Route path="/auditor/*" element={<CrossPortalRedirect portal="admin" />} />
      {voterRouteElements()}
      <Route path="*" element={<RootRedirect />} />
    </Routes>
  )
}

export default function App() {
  const routes =
    import.meta.env.MODE === 'admin' ? (
      <AdminPortalRoutes />
    ) : import.meta.env.MODE === 'voter' ? (
      <VoterPortalRoutes />
    ) : (
      <DevelopmentRoutes />
    )

  return (
    <AuthProvider>
      <BrowserRouter>
        {routes}
      </BrowserRouter>
    </AuthProvider>
  )
}
