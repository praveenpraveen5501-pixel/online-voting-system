import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Calendar, CheckCircle2, Lock, ShieldCheck, UserCheck } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { useAuth } from '../../context/AuthContext'
import { ApiError, api } from '../../services/api'
import type { Candidate, CastVoteResponse, Election, VotingStatus } from '../../types/api'
import { formatDateTime } from '../../utils/format'
import { saveStoredReceipt, voterNavItems } from './voterNav'

export function VoterElectionDetailPage() {
  const { id } = useParams<{ id: string }>()
  const electionId = Number(id)
  const { user } = useAuth()

  const [election, setElection] = useState<Election | null>(null)
  const [candidates, setCandidates] = useState<Candidate[]>([])
  const [votingStatus, setVotingStatus] = useState<VotingStatus | null>(null)
  const [selectedCandidateId, setSelectedCandidateId] = useState<number | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [receipt, setReceipt] = useState<CastVoteResponse | null>(null)
  const [voteError, setVoteError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!Number.isFinite(electionId)) {
      setError('Invalid election ID.')
      setLoading(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [electionRes, candidatesRes, statusRes] = await Promise.all([
        api.voter.getElection(electionId),
        api.voter.getCandidates(electionId),
        api.voter.getVotingStatus(electionId),
      ])
      setElection(electionRes)
      setCandidates(candidatesRes.candidates)
      setVotingStatus(statusRes)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load election details.')
    } finally {
      setLoading(false)
    }
  }, [electionId])

  useEffect(() => {
    load()
  }, [load])

  const selectedCandidate = candidates.find((c) => c.id === selectedCandidateId) ?? null
  const canVote =
    Boolean(election) &&
    election?.status === 'active' &&
    Boolean(votingStatus?.eligible) &&
    !votingStatus?.has_voted &&
    !receipt

  const handleConfirmVote = async () => {
    if (!selectedCandidateId || !election) return
    setSubmitting(true)
    setVoteError(null)
    try {
      const res = await api.voter.castVote(election.id, selectedCandidateId)
      setReceipt(res)
      setVotingStatus({ eligible: true, has_voted: true })
      setConfirmOpen(false)
      if (user) {
        saveStoredReceipt(user.id, {
          electionId: election.id,
          electionTitle: election.title,
          receiptId: res.receipt_id,
          submittedAt: new Date().toISOString(),
        })
      }
    } catch (err) {
      setConfirmOpen(false)
      setVoteError(err instanceof ApiError ? err.message : 'Failed to record vote.')
      await load()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <DashboardLayout
      navItems={voterNavItems}
      title={election?.title ?? 'Election Details'}
      subtitle="Review candidates and cast your ballot"
      notificationPath="/voter/notifications"
      profilePath="/voter/profile"
    >
      <div className="mb-4">
        <Link
          to="/voter/elections"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#2563EB] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Elections
        </Link>
      </div>

      {loading ? (
        <LoadingState message="Loading election and candidates..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : election ? (
        <div className="space-y-6">
          {/* Voting Confirmation Screen after successful submission */}
          {receipt ? (
            <section className="bg-white rounded-2xl border border-[#BBF7D0] shadow-[0_4px_20px_rgba(27,37,89,0.06)] p-6 sm:p-8 text-center max-w-2xl mx-auto">
              <div className="h-14 w-14 rounded-full bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="text-2xl font-bold text-[#1B2559]">Vote Confirmed</h3>
              <p className="mt-2 text-sm text-[#475569]">
                {receipt.message} for <strong>{election.title}</strong>.
              </p>

              <div className="mt-6 rounded-xl bg-[#F5F8FE] border border-[#DCE9FF] p-4">
                <div className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
                  Official Ballot Receipt ID
                </div>
                <div className="mt-1 text-lg font-mono font-bold text-[#1B2559] break-all">
                  {receipt.receipt_id}
                </div>
                <p className="mt-2 text-xs text-[#64748B]">
                  For ballot secrecy, your candidate selection is not displayed or stored with your
                  identity.
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  to="/voter/history"
                  className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
                >
                  View Voting History
                </Link>
                <Link
                  to="/voter"
                  className="px-5 py-2.5 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#334155] hover:bg-[#F8FAFC]"
                >
                  Return to Dashboard
                </Link>
              </div>
            </section>
          ) : (
            <>
              {/* Election Info Card */}
              <section className="bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge variant={election.status} />
                    <span className="text-xs font-semibold bg-[#F1F5F9] text-[#475569] px-2.5 py-0.5 rounded-full">
                      {election.category}
                    </span>
                    {votingStatus?.eligible ? (
                      <StatusBadge variant="eligible" label="Eligible" />
                    ) : (
                      <StatusBadge variant="rejected" label="Not Eligible" />
                    )}
                    {votingStatus?.has_voted ? (
                      <StatusBadge variant="voted" label="Already Voted" />
                    ) : null}
                  </div>

                  {election.results_published ? (
                    <Link
                      to={`/voter/results?election=${election.id}`}
                      className="px-4 py-2 rounded-xl bg-[#EAF2FF] text-[#2563EB] text-xs sm:text-sm font-semibold hover:bg-[#DCE9FF]"
                    >
                      View Published Results
                    </Link>
                  ) : null}
                </div>

                <h3 className="mt-3 text-xl font-bold text-[#1B2559]">{election.title}</h3>
                <p className="mt-2 text-sm text-[#475569]">
                  {election.description || 'No additional description provided.'}
                </p>

                <div className="mt-4 pt-4 border-t border-[#F1F5F9] flex flex-wrap gap-5 text-xs sm:text-sm text-[#64748B]">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-[#2563EB]" />
                    <span>Starts: {formatDateTime(election.start_time)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-[#2563EB]" />
                    <span>Ends: {formatDateTime(election.end_time)}</span>
                  </div>
                </div>
              </section>

              {voteError ? <ErrorAlert message={voteError} /> : null}

              {/* Status banners when voting is not open */}
              {!votingStatus?.eligible ? (
                <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B] flex items-center gap-3">
                  <Lock className="h-5 w-5 shrink-0" />
                  <span>You are not marked eligible to vote in this election.</span>
                </div>
              ) : votingStatus.has_voted ? (
                <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-sm text-[#1E3A8A] flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2563EB]" />
                  <span>
                    Your vote for this election has already been recorded. Individual ballot choices
                    are kept confidential.
                  </span>
                </div>
              ) : election.status !== 'active' ? (
                <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#92400E] flex items-center gap-3">
                  <Lock className="h-5 w-5 shrink-0" />
                  <span>
                    {election.status === 'upcoming'
                      ? 'Voting has not started yet. You can review candidates below.'
                      : 'This election has ended. Voting is closed.'}
                  </span>
                </div>
              ) : null}

              {/* Candidate List / Ballot */}
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-lg font-bold text-[#1B2559]">
                    Candidates ({candidates.length})
                  </h4>
                  {canVote ? (
                    <span className="text-xs font-medium text-[#64748B]">
                      Select one candidate below to cast your vote
                    </span>
                  ) : null}
                </div>

                {candidates.length === 0 ? (
                  <EmptyState
                    title="No candidates listed"
                    description="No candidates have been added to this election yet."
                    icon={<UserCheck className="h-6 w-6" />}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {candidates.map((candidate) => {
                      const isSelected = selectedCandidateId === candidate.id
                      return (
                        <label
                          key={candidate.id}
                          className={`rounded-2xl border p-5 transition-all flex flex-col justify-between gap-3 ${
                            canVote ? 'cursor-pointer' : ''
                          } ${
                            isSelected
                              ? 'bg-[#EAF2FF] border-[#2563EB] ring-2 ring-[#2563EB]/20'
                              : 'bg-white border-[#E6ECF5] hover:border-[#BFDBFE]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3">
                              <div className="h-11 w-11 rounded-full bg-[#EFEAFF] text-[#5B5CE6] font-bold text-base flex items-center justify-center shrink-0">
                                {candidate.name.charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <h5 className="text-base font-bold text-[#1B2559]">
                                  {candidate.name}
                                </h5>
                                {candidate.description ? (
                                  <p className="text-xs text-[#64748B] mt-0.5">
                                    {candidate.description}
                                  </p>
                                ) : null}
                              </div>
                            </div>

                            {canVote ? (
                              <input
                                type="radio"
                                name="candidate_selection"
                                checked={isSelected}
                                onChange={() => setSelectedCandidateId(candidate.id)}
                                className="h-4 w-4 accent-[#2563EB] mt-1 shrink-0"
                              />
                            ) : null}
                          </div>

                          <div className="rounded-xl bg-[#F8FAFC] border border-[#EEF2F7] p-3 text-sm text-[#475569]">
                            <span className="block text-[11px] font-semibold uppercase tracking-wide text-[#64748B] mb-1">
                              Manifesto
                            </span>
                            {candidate.manifesto || 'No manifesto statement provided.'}
                          </div>
                        </label>
                      )
                    })}
                  </div>
                )}

                {canVote && candidates.length > 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E6ECF5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5 text-sm text-[#475569]">
                      <ShieldCheck className="h-5 w-5 text-[#2563EB] shrink-0" />
                      <span>
                        {selectedCandidate
                          ? `Selected: ${selectedCandidate.name}`
                          : 'Please select a candidate before submitting your vote.'}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={!selectedCandidate || submitting}
                      onClick={() => setConfirmOpen(true)}
                      className="px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      Cast Vote
                    </button>
                  </div>
                ) : null}
              </section>
            </>
          )}
        </div>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        title="Confirm Your Vote"
        description={
          selectedCandidate
            ? `Are you sure you want to cast your vote for "${selectedCandidate.name}"? Once submitted, your vote cannot be changed or cast again.`
            : ''
        }
        confirmLabel="Submit Ballot"
        loading={submitting}
        onConfirm={handleConfirmVote}
        onCancel={() => setConfirmOpen(false)}
      />
    </DashboardLayout>
  )
}
