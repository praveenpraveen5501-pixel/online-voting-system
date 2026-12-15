import { useCallback, useEffect, useState } from 'react'
import { BarChart3, Download, Printer } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatusBadge } from '../../components/StatusBadge'
import {
  BackendNoteBanner,
  EmptyState,
  ErrorAlert,
  LoadingState,
} from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { Election, ElectionResults } from '../../types/api'
import { downloadCsv } from '../../utils/format'
import { auditorNavItems } from './auditorNav'

interface ElectionAuditReportRow {
  election: Election
  results: ElectionResults
}

export function AuditorReportsPage() {
  const [rows, setRows] = useState<ElectionAuditReportRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const { elections } = await api.auditor.getElections()
      const detailed = await Promise.all(
        elections.map(async (election) => ({
          election,
          results: await api.auditor.getElectionResults(election.id),
        })),
      )
      setRows(detailed)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to build election reports.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <DashboardLayout
      navItems={auditorNavItems}
      title="Election Reports"
      subtitle="Aggregated turnout and candidate tally summaries across all elections"
      roleBadge="Auditor"
    >
      {loading ? (
        <LoadingState message="Compiling election audit reports..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : (
        <div className="space-y-5">
          <div className="no-print space-y-4">
            <BackendNoteBanner
              title="Auditor Report Export"
              message="Backend PDF generation (/api/admin/reports/<id>.pdf) is restricted to administrators. You can export verified CSV summaries or print this official audit report directly from your browser."
            />

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                disabled={rows.length === 0}
                onClick={() =>
                  downloadCsv(
                    'auditor-election-summary.csv',
                    [
                      'Election ID',
                      'Title',
                      'Category',
                      'Status',
                      'Published',
                      'Eligible Voters',
                      'Votes Cast',
                      'Turnout %',
                      'Winner / Tie',
                    ],
                    rows.map(({ election, results }) => [
                      election.id,
                      election.title,
                      election.category,
                      election.status,
                      election.results_published ? 'Yes' : 'No',
                      results.eligible_voters,
                      results.votes_cast,
                      `${results.participation_percent}%`,
                      results.is_tie ? 'Tie' : results.winner ?? 'N/A',
                    ]),
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white text-sm font-semibold text-[#1B2559] hover:bg-[#F8FAFC] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                Export CSV Summary
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                Print Report
              </button>
            </div>
          </div>

          {rows.length === 0 ? (
            <EmptyState
              title="No elections to report"
              description="No elections exist in the system yet."
              icon={<BarChart3 className="h-6 w-6" />}
            />
          ) : (
            <div className="space-y-4">
              {rows.map(({ election, results }) => (
                <section
                  key={election.id}
                  className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#1B2559]">{election.title}</h3>
                        <StatusBadge variant={election.status} />
                        <StatusBadge
                          variant={election.results_published ? 'published' : 'unpublished'}
                          label={election.results_published ? 'Published' : 'Unpublished'}
                        />
                      </div>
                      <p className="text-xs text-[#64748B] mt-1">
                        Category: {election.category} · Eligible: {results.eligible_voters} · Cast:{' '}
                        {results.votes_cast} · Turnout: {results.participation_percent}%
                      </p>
                    </div>
                    <div className="text-sm font-semibold text-[#2563EB]">
                      {results.is_tie
                        ? 'Outcome: Tie'
                        : results.winner
                          ? `Leader/Winner: ${results.winner}`
                          : 'No votes cast'}
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E6ECF5] text-xs font-semibold text-[#64748B] uppercase">
                          <th className="py-2 pr-4">Candidate</th>
                          <th className="py-2 px-4">Votes</th>
                          <th className="py-2 pl-4 text-right">Share</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {results.candidates.map((c) => (
                          <tr key={c.candidate_id}>
                            <td className="py-2.5 pr-4 font-medium text-[#1B2559]">
                              {c.candidate_name}
                            </td>
                            <td className="py-2.5 px-4 text-[#475569]">{c.votes}</td>
                            <td className="py-2.5 pl-4 text-right font-semibold text-[#1B2559]">
                              {c.percentage}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  )
}
