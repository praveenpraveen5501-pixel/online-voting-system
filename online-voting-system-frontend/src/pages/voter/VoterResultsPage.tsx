import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Award, BarChart3 } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { Election, ElectionResults } from '../../types/api'
import { voterNavItems } from './voterNav'

export function VoterResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [publishedElections, setPublishedElections] = useState<Election[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [results, setResults] = useState<ElectionResults | null>(null)
  const [loadingList, setLoadingList] = useState(true)
  const [loadingResults, setLoadingResults] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadElections = useCallback(async () => {
    setLoadingList(true)
    setError(null)
    try {
      const { elections } = await api.voter.getElections()
      const published = elections.filter((e) => e.results_published)
      setPublishedElections(published)

      const requested = Number(searchParams.get('election'))
      if (requested && published.some((e) => e.id === requested)) {
        setSelectedId(requested)
      } else if (published.length > 0) {
        setSelectedId(published[0].id)
      } else {
        setSelectedId(null)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load elections.')
    } finally {
      setLoadingList(false)
    }
  }, [searchParams])

  useEffect(() => {
    loadElections()
  }, [loadElections])

  useEffect(() => {
    if (!selectedId) {
      setResults(null)
      return
    }
    let active = true
    setLoadingResults(true)
    setError(null)
    api.results
      .getPublished(selectedId)
      .then((data) => {
        if (active) setResults(data)
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof ApiError ? err.message : 'Results are not available.')
        }
      })
      .finally(() => {
        if (active) setLoadingResults(false)
      })
    return () => {
      active = false
    }
  }, [selectedId])

  return (
    <DashboardLayout
      navItems={voterNavItems}
      title="Election Results"
      subtitle="Official published election outcomes"
      notificationPath="/voter/notifications"
      profilePath="/voter/profile"
    >
      {loadingList ? (
        <LoadingState message="Checking published elections..." />
      ) : error && publishedElections.length === 0 ? (
        <ErrorAlert message={error} onRetry={loadElections} />
      ) : publishedElections.length === 0 ? (
        <EmptyState
          title="No published results yet"
          description="Results become visible here only after an election has completed and an administrator publishes them."
          icon={<BarChart3 className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-[#E6ECF5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <label htmlFor="voter-result-select" className="block text-xs font-semibold text-[#64748B] uppercase tracking-wider">
                Select Published Election
              </label>
              <select
                id="voter-result-select"
                value={selectedId ?? ''}
                onChange={(e) => {
                  const nextId = Number(e.target.value)
                  setSelectedId(nextId)
                  setSearchParams({ election: String(nextId) })
                }}
                className="mt-1.5 w-full sm:w-80 rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm font-medium text-[#1B2559] bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
              >
                {publishedElections.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            </div>
            <StatusBadge variant="published" label="Results Published" />
          </div>

          {error ? <ErrorAlert message={error} /> : null}

          {loadingResults ? (
            <LoadingState message="Loading official tally..." />
          ) : results ? (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#EAF2FF] rounded-2xl p-5 border border-[#DCE9FF]">
                  <div className="text-2xl font-bold text-[#1B2559]">{results.votes_cast}</div>
                  <div className="text-sm text-[#475569]">Total Votes Cast</div>
                </div>
                <div className="bg-[#EFEAFF] rounded-2xl p-5 border border-[#E4DCFF]">
                  <div className="text-2xl font-bold text-[#1B2559]">{results.eligible_voters}</div>
                  <div className="text-sm text-[#475569]">Eligible Voters</div>
                </div>
                <div className="bg-[#EAF2FF] rounded-2xl p-5 border border-[#DCE9FF]">
                  <div className="text-2xl font-bold text-[#1B2559]">
                    {results.participation_percent}%
                  </div>
                  <div className="text-sm text-[#475569]">Participation Rate</div>
                </div>
              </div>

              {results.winner || results.is_tie ? (
                <div className="rounded-2xl bg-[#EBF2FF] border border-[#BFDBFE] p-5 flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-[#2563EB] text-white flex items-center justify-center shrink-0">
                    <Award className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#2563EB]">
                      {results.is_tie ? 'Tie Result' : 'Declared Winner'}
                    </div>
                    <div className="text-base font-bold text-[#1B2559]">
                      {results.is_tie
                        ? 'Multiple candidates tied for the highest vote count.'
                        : results.winner}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-4">
                <h3 className="text-base font-bold text-[#1B2559]">Candidate Tally</h3>
                <div className="space-y-4">
                  {results.candidates.map((c) => (
                    <div key={c.candidate_id} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-semibold text-[#1B2559]">{c.candidate_name}</span>
                        <span className="text-[#475569] font-medium">
                          {c.votes} vote{c.votes === 1 ? '' : 's'} ({c.percentage}%)
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-[#EEF2F7] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2563EB]"
                          style={{ width: `${Math.min(100, c.percentage)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </DashboardLayout>
  )
}
