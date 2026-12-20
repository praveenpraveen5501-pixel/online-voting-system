import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Lock, Mail, ShieldCheck } from 'lucide-react'
import { getHomePathForRole, useAuth } from '../context/AuthContext'
import { ApiError } from '../services/api'
import { SidebarBallotLogo } from '../components/BallotIllustration'
import { ErrorAlert } from '../components/StateFeedback'

export function AuditorLoginPage() {
  const { user, loading, login, logout, sessionMessage, clearSessionMessage } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!loading && user && (!submitting || user.role === 'auditor')) {
    return <Navigate to={getHomePathForRole(user.role)} replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    clearSessionMessage()

    const trimmedEmail = email.trim()
    if (!trimmedEmail || !password) {
      setErrorMsg('Please enter your auditor email and password.')
      return
    }

    setSubmitting(true)
    try {
      const loggedInUser = await login(trimmedEmail, password)
      if (loggedInUser.role !== 'auditor') {
        await logout()
        setErrorMsg('This login page is for auditors only.')
        return
      }
      navigate('/auditor', { replace: true })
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
            Auditor Portal
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#1B2559]">Auditor Sign In</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Sign in with your auditor credentials to review election activity
          </p>
        </div>

        <div className="space-y-3 mb-4">
          {sessionMessage ? <ErrorAlert message={sessionMessage} /> : null}
          {errorMsg ? <ErrorAlert message={errorMsg} /> : null}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="auditor-login-email" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
              Auditor Email
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="auditor-login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="auditor@college.edu"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#1B2559] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="auditor-login-password" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="auditor-login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm text-[#1B2559] placeholder:text-[#94A3B8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Signing in...' : 'Sign In as Auditor'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#E6ECF5] text-center text-sm text-[#64748B]">
          Administrator?{' '}
          <Link to="/admin/login" className="font-semibold text-[#2563EB] hover:underline">
            Admin Login
          </Link>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-2 text-xs text-[#64748B]">
        <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
        <span>Protected by role-based backend authorization</span>
      </div>
    </div>
  )
}
