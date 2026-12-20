import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { KeyRound, Lock } from 'lucide-react'
import { ApiError, api } from '../services/api'
import { SidebarBallotLogo } from '../components/BallotIllustration'
import { ErrorAlert } from '../components/StateFeedback'

export function AdminResetPasswordPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const routeState = location.state as { resetToken?: unknown } | null
  const fragmentToken = new URLSearchParams(location.hash.replace(/^#/, '')).get('token')
  const [token, setToken] = useState(
    typeof routeState?.resetToken === 'string'
      ? routeState.resetToken
      : fragmentToken ?? '',
  )
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (fragmentToken) {
      navigate('/admin/reset-password', {
        replace: true,
        state: { resetToken: fragmentToken },
      })
    }
  }, [fragmentToken, navigate])

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError(null)
    if (!token.trim()) {
      setError('Enter the reset token from your local recovery request.')
      return
    }
    if (password.length < 12 || password.length > 128) {
      setError('Password must be between 12 and 128 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const response = await api.auth.resetAdminPassword({
        token: token.trim(),
        password,
        confirm_password: confirmPassword,
      })
      navigate('/admin/login', {
        replace: true,
        state: { resetSuccess: response.message },
      })
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to reset the password. Request a new token and try again.',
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
          <h1 className="mt-2 text-2xl font-bold text-[#1B2559]">Reset Password</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Use your unexpired, single-use token to choose a new password.
          </p>
        </div>

        {error ? (
          <div className="mb-4">
            <ErrorAlert message={error} />
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-4">
          <label htmlFor="admin-reset-token" className="block text-sm font-semibold text-[#1B2559]">
            Reset Token
            <span className="relative mt-1.5 block">
              <KeyRound className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-reset-token"
                type="text"
                autoComplete="off"
                value={token}
                onChange={(event) => setToken(event.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                required
              />
            </span>
          </label>
          <label htmlFor="admin-reset-password" className="block text-sm font-semibold text-[#1B2559]">
            New Password
            <span className="relative mt-1.5 block">
              <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-reset-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={128}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                minLength={12}
                required
              />
            </span>
          </label>
          <label htmlFor="admin-reset-confirm" className="block text-sm font-semibold text-[#1B2559]">
            Confirm New Password
            <span className="relative mt-1.5 block">
              <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="admin-reset-confirm"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                maxLength={128}
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                minLength={12}
                required
              />
            </span>
          </label>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Resetting...' : 'Set New Password'}
          </button>
        </form>

        <div className="mt-6 border-t border-[#E6ECF5] pt-5 text-center text-sm">
          <Link to="/admin/forgot-password" className="font-semibold text-[#2563EB] hover:underline">
            Request another token
          </Link>
        </div>
      </div>
    </div>
  )
}
