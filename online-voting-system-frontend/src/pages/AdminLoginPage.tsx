import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react'
import { getHomePathForRole, useAuth } from '../context/AuthContext'
import { ApiError } from '../services/api'
import { SidebarBallotLogo } from '../components/BallotIllustration'
import { ErrorAlert, SuccessAlert } from '../components/StateFeedback'

export function AdminLoginPage() {
  const { user, loading, login, logout, sessionMessage, clearSessionMessage } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const setupSuccess =
    typeof (location.state as { setupSuccess?: unknown } | null)?.setupSuccess === 'string'
      ? (location.state as { setupSuccess: string }).setupSuccess
      : null
  const resetSuccess =
    typeof (location.state as { resetSuccess?: unknown } | null)?.resetSuccess === 'string'
      ? (location.state as { resetSuccess: string }).resetSuccess
      : null

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!loading && user && (!submitting || user.role === 'admin')) {
    return <Navigate to={getHomePathForRole(user.role)} replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    clearSessionMessage()

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter your administrator email and password.')
      return
    }

    setSubmitting(true)
    try {
      const loggedInUser = await login(trimmedEmail, password)
      if (loggedInUser.role !== 'admin') {
        await logout()
        setErrorMsg('This login page is for administrators only.')
        return
      }
      navigate('/admin', { replace: true })
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message)
      } else {
        setErrorMsg('Unable to sign in. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F8FE] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_6px_24px_rgba(27,37,89,0.06)] p-7 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <SidebarBallotLogo />
          <span className="mt-3 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F0FF] text-[#2563EB]">
            Administrator Portal
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#1B2559]">Admin Sign In</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Sign in with your administrator credentials to manage elections
          </p>
        </div>

        <div className="space-y-3 mb-4">
          {setupSuccess ? <SuccessAlert message={setupSuccess} /> : null}
          {resetSuccess ? <SuccessAlert message={resetSuccess} /> : null}
          {sessionMessage ? <ErrorAlert message={sessionMessage} /> : null}
          {errorMsg ? <ErrorAlert message={errorMsg} /> : null}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="admin-login-email"
              className="block text-sm font-semibold text-[#1B2559] mb-1.5"
            >
              Admin Email
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@college.edu"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#1B2559] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-login-password"
              className="block text-sm font-semibold text-[#1B2559] mb-1.5"
            >
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-12 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#1B2559] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#1B2559]"
              >
                {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Signing in...' : 'Sign In as Administrator'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#E6ECF5] space-y-2 text-center text-sm text-[#64748B]">
          <div>
            New administrator?{' '}
            <Link to="/admin/register" className="font-semibold text-[#2563EB] hover:underline">
              Create New Admin Account
            </Link>
          </div>
          {import.meta.env.MODE !== 'admin' ? (
            <div>
              Voter or Auditor?{' '}
              <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
                Standard Login
              </Link>
            </div>
          ) : null}
          <div>
            <Link
              to="/admin/forgot-password"
              className="font-semibold text-[#2563EB] hover:underline"
            >
              Forgot Password?
            </Link>
          </div>
          <div>
            <Link to="/admin/portal" className="font-semibold text-[#64748B] hover:underline">
              Back to Admin Portal
            </Link>
          </div>
          <details className="pt-2 text-left">
            <summary className="cursor-pointer font-semibold text-[#2563EB] hover:underline">
              Forgot your administrator password?
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
              Local recovery creates a single-use token in development mode. Email delivery is not
              configured, so public deployments report that reset delivery is unavailable instead
              of showing a false success.
            </p>
          </details>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-2 text-xs text-[#64748B]">
        <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
        <span>Protected by role-based backend authorization</span>
      </div>
    </div>
  )
}
