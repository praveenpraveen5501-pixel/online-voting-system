import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, History } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { useAuth } from '../../context/AuthContext'
import { ApiError, api } from '../../services/api'
import type { Election } from '../../types/api'
import { formatDateRange } from '../../utils/format'
import { readStoredReceipts, voterNavItems } from './voterNav'

export function VoterHistoryPage() {
  const { user } = useAuth()
  const [votedElections, setVotedElections] = useState<Election[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { elections } = await api.voter.getElections()
      const statuses = await Promise.all(
        elections.map(async (e) => ({
          election: e,
          status: await api.voter.getVotingStatus(e.id),
        })),
      )
      setVotedElections(statuses.filter((x) => x.status.has_voted).map((x) => x.election))
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load voting history.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const receipts = user ? readStoredReceipts(user.id) : []
  const receiptByElection = new Map(receipts.map((r) => [r.electionId, r.receiptId]))

  return (
    <DashboardLayout
      navItems={voterNavItems}
      title="Voting History"
      subtitle="Elections in which your ballot has been recorded"
      notificationPath="/voter/notifications"
      profilePath="/voter/profile"
    >
      {loading ? (
        <LoadingState message="Loading your voting history..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : votedElections.length === 0 ? (
        <EmptyState
          title="No votes recorded yet"
          description="Once you cast a vote in an eligible election, your participation record will appear here."
          icon={<History className="h-6 w-6" />}
          action={
            <Link
              to="/voter/elections"
              className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8]"
            >
              Browse Elections
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E6ECF5] text-xs font-semibold text-[#64748B] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Election</th>
                    <th className="py-3.5 px-5">Category</th>
                    <th className="py-3.5 px-5">Schedule</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5">Receipt (Session)</th>
                    <th className="py-3.5 px-5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7] text-sm">
                  {votedElections.map((election) => {
                    const receiptId = receiptByElection.get(election.id)
                    return (
                      <tr key={election.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-4 px-5 font-semibold text-[#1B2559]">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0" />
                            <span>{election.title}</span>
                          </div>
                        </td>
                        <td className="py-4 px-5 text-[#475569]">{election.category}</td>
                        <td className="py-4 px-5 text-[#475569]">
                          {formatDateRange(election.start_time, election.end_time)}
                        </td>
                        <td className="py-4 px-5">
                          <StatusBadge variant={election.status} />
                        </td>
                        <td className="py-4 px-5 font-mono text-xs text-[#475569]">
                          {receiptId ?? 'Confidential'}
                        </td>
                        <td className="py-4 px-5 text-right">
                          {election.results_published ? (
                            <Link
                              to={`/voter/results?election=${election.id}`}
                              className="text-sm font-semibold text-[#2563EB] hover:underline"
                            >
                              View Results
                            </Link>
                          ) : (
                            <Link
                              to={`/voter/elections/${election.id}`}
                              className="text-sm font-semibold text-[#475569] hover:text-[#1B2559]"
                            >
                              Details
                            </Link>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-xs text-[#64748B]">
            To preserve ballot confidentiality, individual candidate choices are never retrieved or
            displayed in voting history.
          </p>
        </div>
      )}
    </DashboardLayout>
  )
}
