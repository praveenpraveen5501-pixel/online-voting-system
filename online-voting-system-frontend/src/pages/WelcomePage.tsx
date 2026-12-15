import { Link } from 'react-router-dom'
import { ArrowRight, ShieldCheck, Vote } from 'lucide-react'
import { SidebarBallotLogo } from '../components/BallotIllustration'

export function WelcomePage() {
  return (
    <main className="min-h-screen bg-[#F5F8FE] px-4 py-12 flex items-center justify-center">
      <div className="w-full max-w-4xl">
        <header className="mb-10 flex flex-col items-center text-center">
          <SidebarBallotLogo />
          <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-[#6D5BD0]">
            Secure access to your voting system
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#1B2559] sm:text-4xl">
            Welcome to Online Voting
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#64748B]">
            Choose the portal that matches your account. Administrators manage elections; voters
            review elections and cast ballots.
          </p>
        </header>

        <div className="grid gap-5 md:grid-cols-2">
          <Link
            to="/admin/portal"
            className="group rounded-2xl border border-[#DCE5F5] bg-white p-7 shadow-[0_6px_24px_rgba(27,37,89,0.05)] transition hover:-translate-y-0.5 hover:border-[#B9C9F0] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E9EDFF] text-[#4F63C8]">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <h2 className="mt-5 text-xl font-bold text-[#1B2559]">Admin Portal</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Sign in, register with an authorized code, or recover administrator access.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#2563EB]">
              Open Admin Portal
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>

          <Link
            to="/login"
            className="group rounded-2xl border border-[#E6DFFC] bg-white p-7 shadow-[0_6px_24px_rgba(27,37,89,0.05)] transition hover:-translate-y-0.5 hover:border-[#D0C2F6] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#8B5CF6]/40"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F1EAFE] text-[#8055C8]">
              <Vote className="h-6 w-6" />
            </span>
            <h2 className="mt-5 text-xl font-bold text-[#1B2559]">Voter Portal</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#64748B]">
              Sign in or create a voter account to view elections and your voting activity.
            </p>
            <span className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#6D5BD0]">
              Open Voter Portal
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </div>
    </main>
  )
}
