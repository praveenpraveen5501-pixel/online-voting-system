import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Award, Calendar, CheckCircle2 } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { Election, ElectionResults } from '../../types/api'
import { formatDateTime } from '../../utils/format'
import { auditorNavItems } from './auditorNav'

export function AuditorElectionsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [elections, setElections] = useState<Election[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [results, setResults] = useState<ElectionResults | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingStats, setLoadingStats] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadElections = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.auditor.getElections()
      setElections(res.elections)
      const q = Number(searchParams.get('election'))
      if (q && res.elections.some((e) => e.id === q)) {
        setSelectedId(q)
      } else if (res.elections.length > 0 && selectedId === null) {
        setSelectedId(res.elections[0].id)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load elections.')
    } finally {
      setLoading(false)
    }
  }, [searchParams, selectedId])

  useEffect(() => {
    loadElections()
  }, [loadElections])

  const selectedElection = elections.find((e) => e.id === selectedId) ?? null

  const loadResults = useCallback(async () => {
    if (!selectedId) return
    setLoadingStats(true)
    setError(null)
    try {
      const res = await api.auditor.getElectionResults(selectedId)
      setResults(res)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load verification stats.')
    } finally {
      setLoadingStats(false)
    }
  }, [selectedId])

  useEffect(() => {
    loadResults()
  }, [loadResults])

  const candidateSum = results
    ? results.candidates.reduce((sum, c) => sum + c.votes, 0)
    : 0
  const tallyConsistent = results ? candidateSum === results.votes_cast : true

  return (
    <DashboardLayout
      navItems={auditorNavItems}
      title="Election Verification & Statistics"
      subtitle="Monitor live or completed tallies and verify ballot count consistency"
      roleBadge="Auditor"
    >
      {loading ? (
        <LoadingState message="Loading elections..." />
      ) : error && elections.length === 0 ? (
        <ErrorAlert message={error} onRetry={loadElections} />
      ) : elections.length === 0 ? (
        <EmptyState
          title="No elections found"
          description="No elections exist in the backend yet."
          icon={<Calendar className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-[#E6ECF5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <label
                htmlFor="auditor-election-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]"
              >
                Select Election to Inspect
              </label>
              <select
                id="auditor-election-select"
                value={selectedId ?? ''}
                onChange={(e) => {
                  const next = Number(e.target.value)
                  setSelectedId(next)
                  setSearchParams({ election: String(next) })
                }}
                className="mt-1.5 w-full sm:w-96 px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-medium text-[#1B2559] bg-white"
              >
                {elections.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} ({e.status})
                  </option>
                ))}
              </select>
            </div>

            {selectedElection ? (
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge variant={selectedElection.status} />
                <StatusBadge
                  variant={selectedElection.results_published ? 'published' : 'unpublished'}
                  label={selectedElection.results_published ? 'Published' : 'Unpublished'}
                />
              </div>
            ) : null}
          </div>

          {error ? <ErrorAlert message={error} onRetry={loadResults} /> : null}

          {loadingStats ? (
            <LoadingState message="Loading election tally and turnout..." />
          ) : results && selectedElection ? (
            <div className="space-y-5">
              {/* Integrity Check Banner */}
              <div
                className={`rounded-2xl border p-4 flex items-start gap-3 ${
                  tallyConsistent
                    ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                    : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                }`}
              >
                {tallyConsistent ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16A34A] mt-0.5" />
                ) : (
                  <AlertTriangle className="h-5 w-5 shrink-0 text-[#DC2626] mt-0.5" />
                )}
                <div className="text-sm">
                  <div className="font-bold">
                    {tallyConsistent
                      ? 'Tally Consistency Verified'
                      : 'Tally Discrepancy Detected'}
                  </div>
                  <p className="text-xs sm:text-sm mt-0.5">
                    Sum of candidate ballot counts ({candidateSum}) matches total ballots recorded
                    ({results.votes_cast}) · Window: {formatDateTime(selectedElection.start_time)} –{' '}
                    {formatDateTime(selectedElection.end_time)}.
                  </p>
                </div>
              </div>

              {/* KPI Grid */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#EAF2FF] rounded-2xl p-5 border border-[#DCE9FF]">
                  <div className="text-2xl font-bold text-[#1B2559]">
                    {results.eligible_voters}
                  </div>
                  <div className="text-sm text-[#475569]">Eligible Voters</div>
                </div>
                <div className="bg-[#EFEAFF] rounded-2xl p-5 border border-[#E4DCFF]">
                  <div className="text-2xl font-bold text-[#1B2559]">{results.votes_cast}</div>
                  <div className="text-sm text-[#475569]">Ballots Cast</div>
                </div>
                <div className="bg-[#EAF2FF] rounded-2xl p-5 border border-[#DCE9FF]">
                  <div className="text-2xl font-bold text-[#1B2559]">{results.remaining}</div>
                  <div className="text-sm text-[#475569]">Remaining Eligible</div>
                </div>
                <div className="bg-[#EFEAFF] rounded-2xl p-5 border border-[#E4DCFF]">
                  <div className="text-2xl font-bold text-[#1B2559]">
                    {results.participation_percent}%
                  </div>
                  <div className="text-sm text-[#475569]">Turnout Rate</div>
                </div>
              </div>

              {(results.winner || results.is_tie) && (
                <div className="rounded-2xl bg-[#EBF2FF] border border-[#BFDBFE] p-4 flex items-center gap-3">
                  <Award className="h-5 w-5 text-[#2563EB] shrink-0" />
                  <span className="text-sm font-semibold text-[#1B2559]">
                    {results.is_tie
                      ? 'Current tally indicates a tie.'
                      : `Leading / Declared Winner: ${results.winner}`}
                  </span>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-4">
                <h3 className="text-base font-bold text-[#1B2559]">
                  Candidate Distribution ({results.candidates.length} candidates)
                </h3>
                {results.candidates.length === 0 ? (
                  <p className="text-sm text-[#64748B]">No candidates in this election.</p>
                ) : (
                  <div className="space-y-4">
                    {results.candidates.map((c) => (
                      <div key={c.candidate_id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-[#1B2559]">{c.candidate_name}</span>
                          <span className="text-[#475569]">
                            {c.votes} vote{c.votes === 1 ? '' : 's'} ({c.percentage}%)
                          </span>
                        </div>
                        <div className="h-3 rounded-full bg-[#EEF2F7] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#2563EB]"
                            style={{ width: `${Math.min(100, c.percentage)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </DashboardLayout>
  )
}
