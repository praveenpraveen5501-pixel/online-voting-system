import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  Bell,
  Calendar,
  CheckCircle2,
  Megaphone,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatCard } from '../../components/StatCard'
import { ElectionCardIllustration } from '../../components/BallotIllustration'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { Election, VoterNotification, VoterProfileResponse, VotingStatus } from '../../types/api'
import { formatDateRange, formatRelativeTime } from '../../utils/format'
import { voterNavItems } from './voterNav'

interface ElectionWithStatus {
  election: Election
  votingStatus: VotingStatus
}

export function VoterDashboardPage() {
  const [items, setItems] = useState<ElectionWithStatus[]>([])
  const [notifications, setNotifications] = useState<VoterNotification[]>([])
  const [profile, setProfile] = useState<VoterProfileResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDashboard = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [electionsRes, notificationsRes, profileRes] = await Promise.all([
        api.voter.getElections(),
        api.voter.getNotifications(),
        api.voter.getProfile(),
      ])

      const statusPairs = await Promise.all(
        electionsRes.elections.map(async (election) => {
          const votingStatus = await api.voter.getVotingStatus(election.id)
          return { election, votingStatus }
        }),
      )

      setItems(statusPairs)
      setNotifications(notificationsRes.notifications)
      setProfile(profileRes)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load dashboard data.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDashboard()
  }, [loadDashboard])

  const eligibleItems = items.filter((item) => item.votingStatus.eligible)
  const votedCount = eligibleItems.filter((item) => item.votingStatus.has_voted).length
  const openToVoteCount = eligibleItems.filter(
    (item) => item.election.status === 'active' && !item.votingStatus.has_voted,
  ).length
  const unreadCount = notifications.filter((n) => !n.is_read).length

  const featuredElection =
    eligibleItems.find(
      (item) => item.election.status === 'active' && !item.votingStatus.has_voted,
    ) ??
    eligibleItems.find((item) => item.election.status === 'active') ??
    eligibleItems.find((item) => item.election.status === 'upcoming') ??
    eligibleItems[0] ??
    items.find((item) => item.election.status === 'active') ??
    items.find((item) => item.election.status === 'upcoming') ??
    items[0] ??
    null

  return (
    <DashboardLayout
      navItems={voterNavItems}
      unreadCount={unreadCount}
      notificationPath="/voter/notifications"
      profilePath="/voter/profile"
    >
      {loading ? (
        <LoadingState message="Loading your voting dashboard..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadDashboard} />
      ) : (
        <div className="space-y-6">
          {/* Top KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            <StatCard
              tone="blue"
              icon={<Users className="h-6 w-6" />}
              value={eligibleItems.length}
              label="Eligible Elections"
              subtext={
                profile?.verification_status
                  ? `Verification: ${profile.verification_status}`
                  : undefined
              }
            />
            <StatCard
              tone="lavender"
              icon={<CheckCircle2 className="h-6 w-6" />}
              value={votedCount}
              label="You Have Voted"
              subtext={eligibleItems.length ? `Out of ${eligibleItems.length} eligible` : undefined}
            />
            <StatCard
              tone="blue"
              icon={<BarChart3 className="h-6 w-6" />}
              value={openToVoteCount}
              label="Open Ballots Now"
              subtext={openToVoteCount > 0 ? 'Ready for your vote' : 'No pending active ballots'}
            />
          </div>

          {/* Middle 2-Column Row */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Current Election Card */}
            <section className="lg:col-span-7 bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] p-5 sm:p-6 flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Megaphone className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-[#1B2559]">Current Election</h3>
                </div>
                <Link
                  to="/voter/elections"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  View All <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {featuredElection ? (
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center flex-1">
                  <div className="sm:col-span-5 h-full">
                    <ElectionCardIllustration />
                  </div>
                  <div className="sm:col-span-7 flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-2">
                        <StatusBadge variant={featuredElection.election.status} />
                        <span className="text-xs font-semibold text-[#64748B] bg-[#F1F5F9] px-2.5 py-0.5 rounded-full">
                          {featuredElection.election.category}
                        </span>
                        {featuredElection.votingStatus.has_voted ? (
                          <StatusBadge variant="voted" label="Voted" />
                        ) : featuredElection.votingStatus.eligible ? (
                          <StatusBadge variant="eligible" label="Eligible" />
                        ) : (
                          <StatusBadge variant="rejected" label="Not Eligible" />
                        )}
                      </div>
                      <h4 className="text-lg font-bold text-[#1B2559]">
                        {featuredElection.election.title}
                      </h4>
                      <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#475569]">
                        <Calendar className="h-3.5 w-3.5 text-[#64748B]" />
                        <span>
                          {formatDateRange(
                            featuredElection.election.start_time,
                            featuredElection.election.end_time,
                          )}
                        </span>
                      </div>
                      <p className="mt-2.5 text-sm text-[#475569] line-clamp-3">
                        {featuredElection.election.description ||
                          'Review candidates and submit your ballot securely.'}
                      </p>
                    </div>

                    <div className="pt-1">
                      <Link
                        to={`/voter/elections/${featuredElection.election.id}`}
                        className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors shadow-sm"
                      >
                        {featuredElection.election.status === 'active' &&
                        featuredElection.votingStatus.eligible &&
                        !featuredElection.votingStatus.has_voted
                          ? 'View Details & Vote'
                          : 'View Details'}
                      </Link>
                    </div>
                  </div>
                </div>
              ) : (
                <EmptyState
                  title="No elections available yet"
                  description={
                    profile?.verification_status === 'pending'
                      ? 'Your voter registration is currently pending admin approval. Check back after approval.'
                      : 'There are no elections available right now.'
                  }
                />
              )}
            </section>

            {/* Recent Notifications */}
            <section className="lg:col-span-5 bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] p-5 sm:p-6 flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Bell className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-[#1B2559]">Recent Notifications</h3>
                </div>
                <Link
                  to="/voter/notifications"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  View All <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {notifications.length > 0 ? (
                <ul className="divide-y divide-[#EEF2F7]">
                  {notifications.slice(0, 4).map((n) => (
                    <li key={n.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-[#2563EB] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#1B2559] truncate">
                            {n.title}
                          </div>
                          <p className="text-xs text-[#64748B] line-clamp-2 mt-0.5">{n.message}</p>
                        </div>
                      </div>
                      <span className="text-xs text-[#94A3B8] shrink-0">
                        {formatRelativeTime(n.created_at)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
                  <div className="h-10 w-10 rounded-full bg-[#EAF2FF] text-[#2563EB] flex items-center justify-center mb-2.5">
                    <Bell className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-[#1B2559]">No notifications</p>
                  <p className="text-xs text-[#64748B] mt-1 max-w-xs">
                    You have no system notifications right now.
                  </p>
                </div>
              )}
            </section>
          </div>

          {/* Bottom Security Banner */}
          <div className="rounded-2xl bg-[#EBF2FF] border border-[#DBEAFE] px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-full bg-[#D7E6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm sm:text-base font-bold text-[#1B2559]">
                  Your vote is secure and confidential.
                </h4>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Together for a fair and transparent election.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
