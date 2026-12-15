import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Bell, LogOut, Menu, X } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { getFirstName, getInitials } from '../utils/format'
import { SidebarBallotLogo } from './BallotIllustration'

export interface NavItem {
  to: string
  label: string
  icon: ReactNode
  end?: boolean
}

interface DashboardLayoutProps {
  navItems: NavItem[]
  title?: string
  subtitle?: string
  unreadCount?: number
  notificationPath?: string
  profilePath?: string
  roleBadge?: string
  children: ReactNode
}

export function DashboardLayout({
  navItems,
  title,
  subtitle,
  unreadCount = 0,
  notificationPath,
  profilePath,
  roleBadge,
  children,
}: DashboardLayoutProps) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const handleLogout = async () => {
    setLoggingOut(true)
    await logout()
    navigate('/login', { replace: true })
  }

  const headerTitle = title ?? `Welcome back, ${getFirstName(user?.full_name)}!`
  const headerSubtitle =
    subtitle ??
    (user?.role === 'admin'
      ? 'Manage elections, candidates, voters, and reports.'
      : user?.role === 'auditor'
        ? 'Verify election activity, audit logs, and statistics.'
        : "Let's make your voice count.")

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#FAFBFD] border-r border-[#E8EEF8] px-4 py-6">
      <div className="flex flex-col items-center text-center mb-8 px-2">
        <SidebarBallotLogo />
        <h1 className="mt-2.5 text-lg font-bold leading-snug text-[#1B2559]">
          Online
          <br />
          Voting System
        </h1>
        {roleBadge ? (
          <span className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E6F0FF] text-[#2563EB]">
            {roleBadge}
          </span>
        ) : null}
      </div>

      <nav className="flex-1 space-y-1.5" aria-label="Sidebar Navigation">
        {navItems.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              `flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm transition-colors ${
                isActive
                  ? 'bg-[#E6F0FF] text-[#2563EB] font-semibold'
                  : 'text-[#334155] hover:bg-[#F1F5FB] font-medium'
              }`
            }
          >
            <span className="shrink-0">{item.icon}</span>
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full flex items-center gap-3 px-4 py-2.5 rounded-xl text-sm font-medium text-[#334155] hover:bg-[#FEE2E2]/60 hover:text-[#B91C1C] transition-colors cursor-pointer"
        >
          <LogOut className="h-[18px] w-[18px] shrink-0" />
          <span>{loggingOut ? 'Logging out...' : 'Logout'}</span>
        </button>
      </nav>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#F5F8FE] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-50">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[#64748B] hover:text-[#1B2559]"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="px-4 sm:px-8 pt-5 pb-4 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-white border border-[#E6ECF5] text-[#1B2559] hover:bg-[#F1F5FB] cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-bold text-[#1B2559] truncate">
                {headerTitle}
              </h2>
              <p className="text-sm text-[#64748B] truncate">{headerSubtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {notificationPath ? (
              <Link
                to={notificationPath}
                className="relative p-2.5 rounded-full bg-white border border-[#E6ECF5] text-[#334155] hover:bg-[#F1F5FB] transition-colors"
                aria-label="Notifications"
              >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 ? (
                  <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#EF4444]" />
                ) : null}
              </Link>
            ) : null}

            {profilePath ? (
              <Link
                to={profilePath}
                title={user?.full_name}
                className="h-10 w-10 rounded-full bg-[#2563EB] text-white text-sm font-bold flex items-center justify-center shadow-sm hover:bg-[#1D4ED8] transition-colors"
              >
                {getInitials(user?.full_name)}
              </Link>
            ) : (
              <div
                title={`${user?.full_name} (${user?.role})`}
                className="h-10 w-10 rounded-full bg-[#2563EB] text-white text-sm font-bold flex items-center justify-center shadow-sm"
              >
                {getInitials(user?.full_name)}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 pb-8">{children}</main>
      </div>
    </div>
  )
}
