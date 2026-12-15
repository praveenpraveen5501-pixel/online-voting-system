import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, CheckCircle2, Vote } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { Election, ElectionStatus, VotingStatus } from '../../types/api'
import { formatDateRange } from '../../utils/format'
import { voterNavItems } from './voterNav'

interface ElectionWithStatus {
  election: Election
  votingStatus: VotingStatus
}

type FilterTab = 'all' | ElectionStatus

export function VoterElectionsPage() {
  const [elections, setElections] = useState<ElectionWithStatus[]>([])
  const [filter, setFilter] = useState<FilterTab>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { elections } = await api.voter.getElections()
      const withStatus = await Promise.all(
        elections.map(async (election) => ({
          election,
          votingStatus: await api.voter.getVotingStatus(election.id),
        })),
      )
      setElections(withStatus)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load elections.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered =
    filter === 'all' ? elections : elections.filter((x) => x.election.status === filter)
  const ineligibleCount = elections.filter((x) => !x.votingStatus.eligible).length

  return (
    <DashboardLayout
      navItems={voterNavItems}
      title="Available Elections"
      subtitle="Upcoming, active, and past elections with your voting eligibility"
      notificationPath="/voter/notifications"
      profilePath="/voter/profile"
    >
      {loading ? (
        <LoadingState message="Loading elections..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap gap-1.5 bg-white p-1.5 rounded-xl border border-[#E6ECF5]">
              {(['all', 'active', 'upcoming', 'completed'] as FilterTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold capitalize transition-colors cursor-pointer ${
                    filter === tab
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#475569] hover:bg-[#F1F5FB]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {ineligibleCount > 0 ? (
              <span className="text-xs text-[#64748B]">
                All elections are shown. You can vote only in elections where your account is
                eligible;{' '}
                {ineligibleCount === 1 ? '1 election is' : `${ineligibleCount} elections are`} not
                available for your account to vote in.
              </span>
            ) : null}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="No matching elections"
              description="There are no elections matching this filter right now."
              icon={<Vote className="h-6 w-6" />}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {filtered.map(({ election, votingStatus }) => (
                <article
                  key={election.id}
                  className="bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] p-6 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2">
                        <StatusBadge variant={election.status} />
                        <span className="text-xs font-semibold text-[#475569] bg-[#F1F5F9] px-2.5 py-0.5 rounded-full">
                          {election.category}
                        </span>
                      </div>
                      {votingStatus.has_voted ? (
                        <StatusBadge variant="voted" label="Voted" />
                      ) : votingStatus.eligible ? (
                        <StatusBadge variant="eligible" label="Eligible" />
                      ) : (
                        <StatusBadge variant="rejected" label="Not Eligible" />
                      )}
                    </div>

                    <h3 className="text-lg font-bold text-[#1B2559]">{election.title}</h3>
                    <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-[#64748B]">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{formatDateRange(election.start_time, election.end_time)}</span>
                    </div>
                    <p className="mt-3 text-sm text-[#475569]">
                      {election.description || 'No description provided for this election.'}
                    </p>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-3 border-t border-[#F1F5F9]">
                    <div className="text-xs text-[#64748B] flex items-center gap-1.5">
                      {votingStatus.has_voted ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-[#2563EB]" />
                          <span>Ballot recorded</span>
                        </>
                      ) : !votingStatus.eligible ? (
                        <span>You are not eligible to vote in this election</span>
                      ) : election.status === 'active' ? (
                        <span>Open for voting</span>
                      ) : election.status === 'upcoming' ? (
                        <span>Voting not yet open</span>
                      ) : (
                        <span>Election closed</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {election.results_published ? (
                        <Link
                          to={`/voter/results?election=${election.id}`}
                          className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#1B2559] hover:bg-[#F8FAFC]"
                        >
                          Results
                        </Link>
                      ) : null}
                      <Link
                        to={`/voter/elections/${election.id}`}
                        className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold transition-colors"
                      >
                        {election.status === 'active' &&
                        votingStatus.eligible &&
                        !votingStatus.has_voted
                          ? 'Vote Now'
                          : 'View Details'}
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  )
}
