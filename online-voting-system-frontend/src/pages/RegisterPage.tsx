import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { FileText, Lock, Mail, Phone, User } from 'lucide-react'
import { getHomePathForRole, useAuth } from '../context/AuthContext'
import { ApiError, api } from '../services/api'
import { SidebarBallotLogo } from '../components/BallotIllustration'
import { ErrorAlert, SuccessAlert } from '../components/StateFeedback'

export function RegisterPage() {
  const { user, loading } = useAuth()

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [verificationDetails, setVerificationDetails] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  if (!loading && user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    const trimmedName = fullName.trim()
    const trimmedEmail = email.trim().toLowerCase()

    if (!trimmedName || !trimmedEmail) {
      setErrorMsg('Full name and email address are required.')
      return
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.')
      return
    }

    setSubmitting(true)
    try {
      const res = await api.auth.register({
        full_name: trimmedName,
        email: trimmedEmail,
        password,
        phone: phone.trim() || undefined,
        verification_details: verificationDetails.trim() || undefined,
      })
      setSuccessMsg(
        `${res.message}. An administrator must approve your verification before you can be assigned election eligibility.`,
      )
      setFullName('')
      setEmail('')
      setPhone('')
      setVerificationDetails('')
      setPassword('')
      setConfirmPassword('')
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message)
      } else {
        setErrorMsg('Registration failed. Please try again.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F8FE] flex flex-col justify-center items-center px-4 py-10">
      <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_6px_24px_rgba(27,37,89,0.06)] p-7 sm:p-8">
        <div className="flex flex-col items-center text-center mb-6">
          <SidebarBallotLogo />
          <h1 className="mt-3 text-2xl font-bold text-[#1B2559]">Voter Registration</h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Register to participate in upcoming elections
          </p>
        </div>

        <div className="space-y-3 mb-4">
          {errorMsg ? <ErrorAlert message={errorMsg} /> : null}
          {successMsg ? <SuccessAlert message={successMsg} /> : null}
        </div>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label htmlFor="reg-name" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
              Full Name
            </label>
            <div className="relative">
              <User className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reg-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Morgan"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-email" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="alex@college.edu"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-phone" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
                Phone <span className="font-normal text-[#64748B]">(Optional)</span>
              </label>
              <div className="relative">
                <Phone className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+1 555 010 2020"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="reg-details" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
              Student / Member ID <span className="font-normal text-[#64748B]">(Optional verification note)</span>
            </label>
            <div className="relative">
              <FileText className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="reg-details"
                type="text"
                value={verificationDetails}
                onChange={(e) => setVerificationDetails(e.target.value)}
                placeholder="e.g. CS-2026-042"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="reg-pass" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-confirm" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="reg-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]"
                  required
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Creating account...' : 'Register'}
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#E6ECF5] text-center text-sm text-[#64748B]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
            Sign in
          </Link>
        </div>
      </div>
    </div>
  )
}
