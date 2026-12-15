import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, KeyRound, LockKeyhole, UserPlus } from 'lucide-react'
import { SidebarBallotLogo } from '../components/BallotIllustration'
import { ApiError, api } from '../services/api'

export function AdminPortalPage() {
  const [setupStatus, setSetupStatus] = useState<{
    setup_allowed: boolean
    setup_key_configured: boolean
    registration_allowed: boolean
  } | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.auth
      .getAdminSetupStatus()
      .then((response) => {
        if (active) setSetupStatus(response)
      })
      .catch((error) => {
        if (active) {
          setStatusError(
            error instanceof ApiError ? error.message : 'Unable to check administrator setup.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [])

  return (
    <main className="min-h-screen bg-[#F5F8FE] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-xl rounded-2xl border border-[#E6ECF5] bg-white p-7 shadow-[0_6px_24px_rgba(27,37,89,0.06)] sm:p-9">
        <div className="flex flex-col items-center text-center">
          <SidebarBallotLogo />
          <span className="mt-4 rounded-full bg-[#E9EDFF] px-3 py-1 text-xs font-semibold text-[#4F63C8]">
            Administrator Portal
          </span>
          <h1 className="mt-3 text-2xl font-bold text-[#1B2559]">Choose an admin action</h1>
          <p className="mt-2 text-sm text-[#64748B]">
            Create an administrator account using the controlled setup workflow. Public
            administrator registration is never enabled in production.
          </p>
        </div>

        <div className="mt-7 space-y-3">
          {statusError ? (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {statusError}
            </p>
          ) : null}
          <Link
            to="/admin/login"
            className="flex items-center justify-between rounded-xl bg-[#2563EB] px-5 py-4 text-sm font-semibold text-white transition hover:bg-[#1D4ED8]"
          >
            <span className="flex items-center gap-3">
              <LockKeyhole className="h-5 w-5" />
              Admin Login
            </span>
            <span aria-hidden="true">→</span>
          </Link>
          <Link
            to="/admin/register"
            className="flex items-center justify-between rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-5 py-4 text-sm font-semibold text-[#1B2559] transition hover:border-[#B9C9F0] hover:bg-[#F1F5FF]"
          >
            <span className="flex items-center gap-3">
              <UserPlus className="h-5 w-5 text-[#6D5BD0]" />
              Create New Admin Account
            </span>
            <span aria-hidden="true">→</span>
          </Link>
          {setupStatus?.registration_allowed ? (
            <p className="rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-5 py-4 text-sm leading-relaxed text-[#475569]">
              Local administrator registration is enabled for this loopback development session.
            </p>
          ) : setupStatus?.setup_allowed && setupStatus.setup_key_configured ? (
            <p className="rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-5 py-4 text-sm leading-relaxed text-[#475569]">
              No administrator exists yet. The first account requires the private setup key
              configured by the project owner.
            </p>
          ) : setupStatus && !setupStatus.setup_allowed ? (
            <p className="rounded-xl border border-[#DCE5F5] bg-[#F8FAFF] px-5 py-4 text-sm leading-relaxed text-[#475569]">
              For an existing database, an administrator can also create accounts from Settings.
              Local self-registration requires explicit development-only backend settings.
            </p>
          ) : null}
          <Link
            to="/admin/forgot-password"
            className="flex items-center justify-between rounded-xl border border-[#E6DFFC] bg-[#FBF9FF] px-5 py-4 text-sm font-semibold text-[#5D4C9B] transition hover:border-[#D0C2F6] hover:bg-[#F7F2FF]"
          >
            <span className="flex items-center gap-3">
              <KeyRound className="h-5 w-5" />
              Forgot Password
            </span>
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        <div className="mt-6 border-t border-[#E6ECF5] pt-5 text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#64748B] hover:text-[#1B2559]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Welcome
          </Link>
        </div>
      </div>
    </main>
  )
}
