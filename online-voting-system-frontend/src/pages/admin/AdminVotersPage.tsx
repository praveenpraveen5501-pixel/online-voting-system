import { useCallback, useEffect, useState } from 'react'
import { Check, Search, UserPlus, Users, XCircle } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { StatusBadge } from '../../components/StatusBadge'
import {
  BackendNoteBanner,
  EmptyState,
  ErrorAlert,
  LoadingState,
  SuccessAlert,
} from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { AdminVoter, Election, VerificationStatus } from '../../types/api'
import { adminNavItems } from './adminNav'

export function AdminVotersPage() {
  const [voters, setVoters] = useState<AdminVoter[]>([])
  const [elections, setElections] = useState<Election[]>([])
  const [selectedElectionId, setSelectedElectionId] = useState<number | ''>('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | VerificationStatus>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [verifyAction, setVerifyAction] = useState<{
    voter: AdminVoter
    status: VerificationStatus
  } | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [votersRes, electionsRes] = await Promise.all([
        api.admin.getVoters(),
        api.admin.getElections(),
      ])
      setVoters(votersRes.voters)
      setElections(electionsRes.elections)
      if (electionsRes.elections.length > 0 && selectedElectionId === '') {
        setSelectedElectionId(electionsRes.elections[0].id)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load voters.')
    } finally {
      setLoading(false)
    }
  }, [selectedElectionId])

  useEffect(() => {
    load()
  }, [load])

  const handleVerifyConfirm = async () => {
    if (!verifyAction) return
    setBusy(true)
    setFeedback(null)
    try {
      const res = await api.admin.verifyVoter(verifyAction.voter.id, verifyAction.status)
      setFeedback({
        type: 'success',
        text: `${verifyAction.voter.full_name}: ${res.message} (${res.status}).`,
      })
      setVerifyAction(null)
      await load()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update verification.',
      })
      setVerifyAction(null)
    } finally {
      setBusy(false)
    }
  }

  const handleAssignEligibility = async (voter: AdminVoter) => {
    if (!selectedElectionId) {
      setFeedback({ type: 'error', text: 'Please select an election first.' })
      return
    }
    setFeedback(null)
    try {
      const res = await api.admin.assignEligibility(Number(selectedElectionId), voter.id)
      const electionTitle =
        elections.find((e) => e.id === Number(selectedElectionId))?.title ??
        `Election #${selectedElectionId}`
      setFeedback({
        type: 'success',
        text: `${res.message}: ${voter.full_name} → ${electionTitle}.`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to assign eligibility.',
      })
    }
  }

  const filtered = voters.filter((v) => {
    const matchesStatus = statusFilter === 'all' || v.verification_status === statusFilter
    const q = search.trim().toLowerCase()
    const matchesQuery =
      !q ||
      v.full_name.toLowerCase().includes(q) ||
      v.email.toLowerCase().includes(q) ||
      String(v.id).includes(q)
    return matchesStatus && matchesQuery
  })

  return (
    <DashboardLayout
      navItems={adminNavItems}
      title="Registered Voters"
      subtitle="Verify voter registrations and assign election eligibility"
      roleBadge="Administrator"
    >
      <div className="space-y-5">
        <BackendNoteBanner
          title="Eligibility Listing Note"
          message="You can assign approved voters to any election using POST /api/admin/elections/<id>/eligibility. Note that the backend does not currently expose a GET endpoint to list which voters are already assigned to an election."
        />

        {feedback ? (
          feedback.type === 'success' ? (
            <SuccessAlert message={feedback.text} />
          ) : (
            <ErrorAlert message={feedback.text} />
          )
        ) : null}

        {/* Filter & Election target bar */}
        <div className="bg-white rounded-2xl border border-[#E6ECF5] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email, or ID..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559]"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | VerificationStatus)}
              className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] bg-white"
            >
              <option value="all">All Verification Statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-[#64748B] shrink-0">Assign to Election:</span>
            <select
              value={selectedElectionId}
              onChange={(e) => setSelectedElectionId(e.target.value ? Number(e.target.value) : '')}
              className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] bg-white max-w-xs"
            >
              {elections.length === 0 ? (
                <option value="">No elections</option>
              ) : (
                elections.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} ({e.status})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        {loading ? (
          <LoadingState message="Loading voters..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No voters found"
            description="No registered voters match your current search or filter."
            icon={<Users className="h-6 w-6" />}
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E6ECF5] text-xs font-semibold text-[#64748B] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Voter</th>
                    <th className="py-3.5 px-5">Phone</th>
                    <th className="py-3.5 px-5">Account</th>
                    <th className="py-3.5 px-5">Verification</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7] text-sm">
                  {filtered.map((v) => (
                    <tr key={v.id} className="hover:bg-[#FAFBFD]">
                      <td className="py-4 px-5">
                        <div className="font-semibold text-[#1B2559]">
                          {v.full_name}{' '}
                          <span className="text-xs font-mono text-[#94A3B8]">#{v.id}</span>
                        </div>
                        <div className="text-xs text-[#64748B]">{v.email}</div>
                      </td>
                      <td className="py-4 px-5 text-[#475569]">{v.phone || '—'}</td>
                      <td className="py-4 px-5">
                        <StatusBadge variant="approved" label={v.account_status} />
                      </td>
                      <td className="py-4 px-5">
                        <StatusBadge variant={v.verification_status ?? 'pending'} />
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex flex-wrap items-center justify-end gap-2">
                          {v.verification_status !== 'approved' ? (
                            <button
                              type="button"
                              onClick={() => setVerifyAction({ voter: v, status: 'approved' })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#DCFCE7] text-[#15803D] hover:bg-[#BBF7D0] text-xs font-semibold cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Approve
                            </button>
                          ) : null}

                          {v.verification_status !== 'rejected' ? (
                            <button
                              type="button"
                              onClick={() => setVerifyAction({ voter: v, status: 'rejected' })}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#FEE2E2] text-[#B91C1C] hover:bg-[#FECACA] text-xs font-semibold cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => handleAssignEligibility(v)}
                            disabled={v.verification_status !== 'approved' || !selectedElectionId}
                            title={
                              v.verification_status === 'approved'
                                ? 'Assign eligibility to selected election'
                                : 'Voter must be approved first'
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E6F0FF] text-[#2563EB] hover:bg-[#DCE9FF] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            Assign Eligibility
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(verifyAction)}
        title="Update Voter Verification"
        description={
          verifyAction
            ? `Set verification status for "${verifyAction.voter.full_name}" (${verifyAction.voter.email}) to "${verifyAction.status}"?`
            : ''
        }
        confirmLabel={verifyAction?.status === 'rejected' ? 'Reject Voter' : 'Approve Voter'}
        tone={verifyAction?.status === 'rejected' ? 'danger' : 'primary'}
        loading={busy}
        onConfirm={handleVerifyConfirm}
        onCancel={() => setVerifyAction(null)}
      />
    </DashboardLayout>
  )
}
