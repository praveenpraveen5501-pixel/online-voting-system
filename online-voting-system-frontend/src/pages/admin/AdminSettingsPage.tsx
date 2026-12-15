import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { CheckCircle2, Lock, Mail, Server, User } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { BackendNoteBanner, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { useAuth } from '../../context/AuthContext'
import { API_BASE_URL, ApiError, api } from '../../services/api'
import type { HealthResponse } from '../../types/api'
import { adminNavItems } from './adminNav'

export function AdminSettingsPage() {
  const { user } = useAuth()
  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [reportMsg, setReportMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [adminName, setAdminName] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [adminPassword, setAdminPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [creatingAdmin, setCreatingAdmin] = useState(false)
  const [adminError, setAdminError] = useState<string | null>(null)
  const [adminSuccess, setAdminSuccess] = useState<string | null>(null)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmNewPassword, setConfirmNewPassword] = useState('')
  const [changingPassword, setChangingPassword] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [h, r] = await Promise.all([api.health.check(), api.admin.getReportInfo()])
      setHealth(h)
      setReportMsg(r.message)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to verify backend status.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleCreateAdministrator = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAdminError(null)
    setAdminSuccess(null)

    const fullName = adminName.trim()
    const email = adminEmail.trim().toLowerCase()
    if (!fullName || !email || !email.includes('@')) {
      setAdminError('Enter the administrator’s full name and a valid email address.')
      return
    }
    if (adminPassword.length < 12 || adminPassword.length > 128) {
      setAdminError('Password must be between 12 and 128 characters long.')
      return
    }
    if (adminPassword !== confirmPassword) {
      setAdminError('Passwords do not match.')
      return
    }

    setCreatingAdmin(true)
    try {
      const response = await api.admin.createAdministrator({
        full_name: fullName,
        email,
        password: adminPassword,
        confirm_password: confirmPassword,
      })
      setAdminSuccess(`${response.message}: ${response.user.email}`)
      setAdminName('')
      setAdminEmail('')
      setAdminPassword('')
      setConfirmPassword('')
    } catch (err) {
      setAdminError(err instanceof ApiError ? err.message : 'Unable to create administrator account.')
    } finally {
      setCreatingAdmin(false)
    }
  }

  const handleChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPasswordError(null)
    setPasswordSuccess(null)

    if (newPassword.length < 12 || newPassword.length > 128) {
      setPasswordError('New password must be between 12 and 128 characters long.')
      return
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordError('Passwords do not match.')
      return
    }

    setChangingPassword(true)
    try {
      const response = await api.admin.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmNewPassword,
      })
      setPasswordSuccess(response.message)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmNewPassword('')
    } catch (err) {
      setPasswordError(
        err instanceof ApiError ? err.message : 'Unable to change the administrator password.',
      )
    } finally {
      setChangingPassword(false)
    }
  }

  return (
    <DashboardLayout
      navItems={adminNavItems}
      title="Settings & System Status"
      subtitle="Backend health, administrator profile, and API capability overview"
      roleBadge="Administrator"
    >
      {loading ? (
        <LoadingState message="Checking backend status..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-3">
              <div className="flex items-center gap-2 text-[#1B2559] font-bold">
                <Server className="h-5 w-5 text-[#2563EB]" />
                <h3>Backend Connection</h3>
              </div>
              <div className="text-sm space-y-2 text-[#475569]">
                <div className="flex items-center justify-between">
                  <span>API Health</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#15803D]">
                    <CheckCircle2 className="h-4 w-4" />
                    {health?.status ?? 'ok'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Service</span>
                  <span className="font-mono text-xs">{health?.service}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Configured Base URL</span>
                  <span className="font-mono text-xs">{API_BASE_URL || 'Vite /api proxy'}</span>
                </div>
                {reportMsg ? (
                  <p className="pt-2 text-xs text-[#64748B] border-t border-[#F1F5F9]">
                    {reportMsg}
                  </p>
                ) : null}
              </div>
            </section>

            <section className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-3">
              <h3 className="text-base font-bold text-[#1B2559]">Signed-in Administrator</h3>
              <div className="text-sm space-y-2 text-[#475569]">
                <div className="flex justify-between">
                  <span>Name</span>
                  <span className="font-semibold text-[#1B2559]">{user?.full_name}</span>
                </div>
                <div className="flex justify-between">
                  <span>Email</span>
                  <span>{user?.email}</span>
                </div>
                <div className="flex justify-between">
                  <span>Role</span>
                  <span className="capitalize font-semibold text-[#2563EB]">{user?.role}</span>
                </div>
                <div className="flex justify-between">
                  <span>Account Status</span>
                  <span>{user?.account_status}</span>
                </div>
              </div>
            </section>
          </div>

          <BackendNoteBanner
            title="Admin Notifications & Settings Endpoints"
            message="Profile details are shown below. Admin password changes are available here. Email-based password recovery remains disabled until SMTP is configured; local development can use the time-limited reset token flow."
          />

          <section className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#1B2559]">Change Password</h3>
              <p className="mt-1 text-sm text-[#64748B]">
                Confirm your current password and choose a new password of at least 12 characters.
              </p>
            </div>
            {passwordError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {passwordError}
              </div>
            ) : null}
            {passwordSuccess ? (
              <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                {passwordSuccess}
              </div>
            ) : null}
            <form onSubmit={handleChangePassword} className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="block text-sm font-semibold text-[#1B2559]">
                Current Password
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="mt-1.5 w-full px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-normal text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                  required
                />
              </label>
              <label className="block text-sm font-semibold text-[#1B2559]">
                New Password
                <input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  maxLength={128}
                  className="mt-1.5 w-full px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-normal text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                  minLength={12}
                  required
                />
              </label>
              <label className="block text-sm font-semibold text-[#1B2559]">
                Confirm New Password
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(event) => setConfirmNewPassword(event.target.value)}
                  maxLength={128}
                  className="mt-1.5 w-full px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-normal text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                  minLength={12}
                  required
                />
              </label>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={changingPassword}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#6D5BD0] hover:bg-[#5A49BC] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {changingPassword ? 'Updating Password...' : 'Update Password'}
                </button>
              </div>
            </form>
          </section>

          <section className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#1B2559]">Create Administrator Account</h3>
              <p className="mt-1 text-sm text-[#64748B]">
                Only a signed-in administrator can create another administrator. Public setup remains
                closed after the first account.
              </p>
            </div>
            {adminError ? (
              <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {adminError}
              </div>
            ) : null}
            {adminSuccess ? (
              <div role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                {adminSuccess}
              </div>
            ) : null}
            <form onSubmit={handleCreateAdministrator} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block text-sm font-semibold text-[#1B2559]">
                Full Name
                <span className="relative mt-1.5 block">
                  <User className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoComplete="name"
                    value={adminName}
                    onChange={(event) => setAdminName(event.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-normal text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                    required
                  />
                </span>
              </label>
              <label className="block text-sm font-semibold text-[#1B2559]">
                Email Address
                <span className="relative mt-1.5 block">
                  <Mail className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={adminEmail}
                    onChange={(event) => setAdminEmail(event.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-normal text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                    required
                  />
                </span>
              </label>
              <label className="block text-sm font-semibold text-[#1B2559]">
                Password
                <span className="relative mt-1.5 block">
                  <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={adminPassword}
                    onChange={(event) => setAdminPassword(event.target.value)}
                    maxLength={128}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-normal text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                    minLength={12}
                    required
                  />
                </span>
              </label>
              <label className="block text-sm font-semibold text-[#1B2559]">
                Confirm Password
                <span className="relative mt-1.5 block">
                  <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    maxLength={128}
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm font-normal text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                    minLength={12}
                    required
                  />
                </span>
              </label>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={creatingAdmin}
                  className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {creatingAdmin ? 'Creating Account...' : 'Create Admin Account'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </DashboardLayout>
  )
}
