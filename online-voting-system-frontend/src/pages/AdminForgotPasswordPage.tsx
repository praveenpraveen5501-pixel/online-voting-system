import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { Mail, ShieldCheck } from 'lucide-react'
import { getHomePathForRole, useAuth } from '../context/AuthContext'
import { ApiError, api } from '../services/api'
import { SidebarBallotLogo } from '../components/BallotIllustration'
import { ErrorAlert, SuccessAlert } from '../components/StateFeedback'

export function AdminForgotPasswordPage() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [resetToken, setResetToken] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!loading && user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    setMessage(null)
    setResetToken(null)

    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail || !normalizedEmail.includes('@')) {
      setError('Enter the email address for your administrator account.')
      return
    }

    setSubmitting(true)
    try {
      const response = await api.auth.requestAdminPasswordReset({ email: normalizedEmail })
      setMessage(response.message)
      setResetToken(response.reset_token ?? null)
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to request a password reset. Please try again.',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F8FE] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_6px_24px_rgba(27,37,89,0.06)] p-7 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <SidebarBallotLogo />
          <span className="mt-3 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EEEAFE] text-[#6D5BD0]">
            Administrator Portal
          </span>
          <h1 className="mt-2 text-2xl font-bold text-[#1B2559]">Forgot Password</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Request a time-limited password reset for your administrator account.
          </p>
        </div>

        <div className="space-y-3 mb-4">
          {error ? <ErrorAlert message={error} /> : null}
          {message ? <SuccessAlert message={message} /> : null}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label
            htmlFor="admin-forgot-email"
            className="block text-sm font-semibold text-[#1B2559]"
          >
            Admin Email
            <span className="relative mt-1.5 block">
              <Mail className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@college.edu"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />
            </span>
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Requesting...' : 'Request Password Reset'}
          </button>
        </form>

        {resetToken ? (
          <div className="mt-4 rounded-xl border border-[#D9D2FF] bg-[#F7F5FF] p-4">
            <p className="text-sm font-semibold text-[#453A83]">Local development reset token</p>
            <code className="mt-2 block break-all rounded-lg bg-white p-3 text-xs text-[#334155]">
              {resetToken}
            </code>
            <p className="mt-2 text-xs text-[#64748B]">
              No email was sent. This token is shown only in local SQLite development and expires
              after 15 minutes.
            </p>
            <button
              type="button"
              onClick={() => navigate('/admin/reset-password', { state: { resetToken } })}
              className="mt-3 w-full rounded-xl bg-[#6D5BD0] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5A49BC] cursor-pointer"
            >
              Continue to Reset Password
            </button>
          </div>
        ) : null}

        <div className="mt-6 border-t border-[#E6ECF5] pt-5 text-center text-sm">
          <Link to="/admin/login" className="font-semibold text-[#2563EB] hover:underline">
            Back to Admin Login
          </Link>
        </div>
      </div>
      <div className="mt-6 flex items-center gap-2 text-xs text-[#64748B]">
        <ShieldCheck className="h-4 w-4 text-[#2563EB]" />
        <span>Reset tokens are single-use and time-limited.</span>
      </div>
    </div>
  )
}
