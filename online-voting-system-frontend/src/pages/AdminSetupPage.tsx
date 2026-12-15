import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Lock, Mail, ShieldCheck, User } from 'lucide-react'
import { getHomePathForRole, useAuth } from '../context/AuthContext'
import { ApiError, api } from '../services/api'
import { SidebarBallotLogo } from '../components/BallotIllustration'
import { ErrorAlert } from '../components/StateFeedback'

export function AdminSetupPage() {
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()

  const [checkingSetup, setCheckingSetup] = useState(true)
  const [setupAllowed, setSetupAllowed] = useState<boolean | null>(null)
  const [setupConfigured, setSetupConfigured] = useState(false)
  const [registrationAllowed, setRegistrationAllowed] = useState(false)
  const [statusError, setStatusError] = useState<string | null>(null)

  const [setupKey, setSetupKey] = useState('')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.auth
      .getAdminSetupStatus()
      .then((res) => {
        if (active) {
          setSetupAllowed(res.setup_allowed)
          setSetupConfigured(res.setup_key_configured)
          setRegistrationAllowed(res.registration_allowed)
          setStatusError(null)
        }
      })
      .catch((err) => {
        if (active) {
          setStatusError(
            err instanceof ApiError
              ? err.message
              : 'Unable to check initial admin setup status.',
          )
        }
      })
      .finally(() => {
        if (active) setCheckingSetup(false)
      })

    return () => {
      active = false
    }
  }, [])

  if (!authLoading && user) {
    return (
      <Navigate
        to={user.role === 'admin' ? '/admin/settings' : getHomePathForRole(user.role)}
        replace
      />
    )
  }

  if (checkingSetup) {
    return (
      <div className="min-h-screen bg-[#F5F8FE] flex items-center justify-center px-4">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 animate-spin rounded-full border-3 border-[#2563EB] border-t-transparent" />
          <p className="text-sm font-medium text-[#64748B]">Checking administrator setup status...</p>
        </div>
      </div>
    )
  }

  const initialSetupMode = setupAllowed === true && !registrationAllowed
  const registrationMode = registrationAllowed

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (!registrationMode && !initialSetupMode) {
      setErrorMsg('Initial administrator setup is unavailable. Reload and check the setup status.')
      return
    }
    if (initialSetupMode && !setupConfigured) {
      setErrorMsg('Configure INITIAL_ADMIN_SETUP_KEY with at least 32 characters in the backend environment.')
      return
    }

    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim().toLowerCase()

    if (!trimmedName || !trimmedEmail || !trimmedEmail.includes('@')) {
      setErrorMsg('Enter your full name and a valid email address.')
      return
    }
    if (initialSetupMode && !setupKey) {
      setErrorMsg('Enter the initial admin setup key.')
      return
    }
    if (password.length < 12 || password.length > 128) {
      setErrorMsg('Password must be between 12 and 128 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const registrationData = {
        full_name: trimmedName,
        email: trimmedEmail,
        password,
        confirm_password: confirmPassword,
      }
      const res = registrationMode
        ? await api.auth.registerAdmin(registrationData)
        : await api.auth.setupInitialAdmin({ ...registrationData, setup_key: setupKey })
      navigate('/admin/login', {
        replace: true,
        state: {
          setupSuccess: `${res.message} Please sign in.`,
        },
      })
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Unable to create the administrator account.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  if (setupAllowed === false && !registrationAllowed) {
    return (
      <div className="min-h-screen bg-[#F5F8FE] flex flex-col justify-center items-center px-4 py-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_6px_24px_rgba(27,37,89,0.06)] p-7 sm:p-8 text-center">
          <SidebarBallotLogo />
          <h1 className="mt-4 text-2xl font-bold text-[#1B2559]">Admin Registration Closed</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
            Public registration is disabled. For local development, enable it only with
            <code className="mx-1 rounded bg-[#F1F5F9] px-1">FLASK_DEBUG=true</code> and
            <code className="mx-1 rounded bg-[#F1F5F9] px-1">ADMIN_REGISTRATION_ENABLED=true</code>
            on a local SQLite backend. Otherwise, an existing administrator can create accounts from
            Settings.
          </p>
          <Link
            to="/admin/login"
            className="mt-6 inline-flex rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
          >
            Go to Admin Login
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F5F8FE] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_6px_24px_rgba(27,37,89,0.06)] p-7 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <SidebarBallotLogo />
          <span className="mt-3 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#E6F0FF] text-[#2563EB]">
            {registrationMode ? 'Admin Registration' : 'Initial Admin Setup'}
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#1B2559]">
            {registrationMode ? 'Create New Admin Account' : 'Admin Registration'}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            {registrationMode
              ? 'Enter your details to create an administrator account.'
              : 'Create the first admin account using the private setup key configured by the project owner.'}
          </p>
        </div>

        <div className="space-y-3 mb-4">
          {statusError ? <ErrorAlert message={statusError} /> : null}
          {errorMsg ? <ErrorAlert message={errorMsg} /> : null}
        </div>

        {registrationMode || initialSetupMode ? (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {initialSetupMode && !setupConfigured ? (
              <ErrorAlert message="Initial setup is locked until INITIAL_ADMIN_SETUP_KEY is set to at least 32 characters in the backend environment." />
            ) : null}
            {initialSetupMode ? (
              <div>
                <label
                  htmlFor="admin-setup-key"
                  className="block text-sm font-semibold text-[#1B2559] mb-1.5"
                >
                  Initial Admin Setup Key
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="admin-setup-key"
                    type="password"
                    autoComplete="off"
                    value={setupKey}
                    onChange={(e) => setSetupKey(e.target.value)}
                    placeholder="Provided by the project owner"
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                    required
                  />
                </div>
              </div>
            ) : null}
            <div>
              <label
                htmlFor="admin-setup-name"
                className="block text-sm font-semibold text-[#1B2559] mb-1.5"
              >
                Full Name
              </label>
              <div className="relative">
                <User className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-setup-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Election Administrator"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-setup-email"
                className="block text-sm font-semibold text-[#1B2559] mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-setup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@college.edu"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-setup-password"
                className="block text-sm font-semibold text-[#1B2559] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-setup-password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  maxLength={128}
                  placeholder="At least 12 characters"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-setup-confirm"
                className="block text-sm font-semibold text-[#1B2559] mb-1.5"
              >
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="admin-setup-confirm"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  maxLength={128}
                  placeholder="Re-enter password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || (initialSetupMode && !setupConfigured)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
            >
              {submitting
                ? 'Creating Administrator...'
                : registrationMode
                  ? 'Create Admin Account'
                  : 'Create Initial Admin Account'}
            </button>
          </form>
        ) : null}

        <div className="mt-6 pt-5 border-t border-[#E6ECF5] text-center text-sm text-[#64748B]">
          Already have an administrator account?{' '}
          <Link to="/admin/login" className="font-semibold text-[#2563EB] hover:underline">
            Go to Admin Login
          </Link>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-2 text-xs text-[#64748B]">
        <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
        <span>
          {registrationMode
            ? 'Local registration is limited to loopback requests with explicit backend opt-in.'
            : 'Initial setup is restricted to the private key configured by the project owner.'}
        </span>
      </div>
    </div>
  )
}
