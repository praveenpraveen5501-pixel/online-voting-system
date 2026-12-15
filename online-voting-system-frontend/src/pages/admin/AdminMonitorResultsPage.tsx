import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Award, BarChart3, CheckCircle2, Download, FileText } from 'lucide-react'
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
import type { Election, ElectionParticipation, ElectionResults } from '../../types/api'
import { downloadCsv } from '../../utils/format'
import { adminNavItems } from './adminNav'

export function AdminMonitorResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [elections, setElections] = useState<Election[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [participation, setParticipation] = useState<ElectionParticipation | null>(null)
  const [results, setResults] = useState<ElectionResults | null>(null)
  const [loading, setLoading] = useState(true)
  const [detailLoading, setDetailLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [downloadingPdf, setDownloadingPdf] = useState(false)

  const loadElections = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.admin.getElections()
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

  const loadSelectedDetails = useCallback(async () => {
    if (!selectedElection) return
    setDetailLoading(true)
    setError(null)
    try {
      const part = await api.admin.getParticipation(selectedElection.id)
      setParticipation(part)
      if (selectedElection.results_published) {
        const res = await api.results.getPublished(selectedElection.id)
        setResults(res)
      } else {
        setResults(null)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load participation/results.')
    } finally {
      setDetailLoading(false)
    }
  }, [selectedElection])

  useEffect(() => {
    loadSelectedDetails()
  }, [loadSelectedDetails])

  const handleDownloadPdf = async () => {
    if (!selectedElection) return
    setDownloadingPdf(true)
    setFeedback(null)
    try {
      const response = await fetch(api.admin.getReportPdfUrl(selectedElection.id), {
        credentials: 'include',
      })
      if (!response.ok) {
        throw new Error(`Failed to generate PDF report (${response.status})`)
      }
      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `election-${selectedElection.id}-report.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setFeedback({ type: 'success', text: 'PDF report downloaded.' })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to download PDF report.',
      })
    } finally {
      setDownloadingPdf(false)
    }
  }

  const handlePublish = async () => {
    if (!selectedElection) return
    setPublishing(true)
    setFeedback(null)
    try {
      const res = await api.admin.publishResults(selectedElection.id)
      setFeedback({ type: 'success', text: res.message })
      setConfirmPublish(false)
      await loadElections()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to publish results.',
      })
      setConfirmPublish(false)
    } finally {
      setPublishing(false)
    }
  }

  return (
    <DashboardLayout
      navItems={adminNavItems}
      title="Election Monitor & Results"
      subtitle="Live participation metrics, published tallies, and official PDF reports"
      roleBadge="Administrator"
    >
      {loading ? (
        <LoadingState message="Loading elections..." />
      ) : error && elections.length === 0 ? (
        <ErrorAlert message={error} onRetry={loadElections} />
      ) : elections.length === 0 ? (
        <EmptyState
          title="No elections available"
          description="Create an election first to monitor participation and generate reports."
          icon={<BarChart3 className="h-6 w-6" />}
        />
      ) : (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-[#E6ECF5] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <label
                htmlFor="admin-monitor-select"
                className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]"
              >
                Select Election
              </label>
              <select
                id="admin-monitor-select"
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
              <div className="flex flex-wrap items-center gap-2.5">
                <StatusBadge variant={selectedElection.status} />
                <StatusBadge
                  variant={selectedElection.results_published ? 'published' : 'unpublished'}
                  label={selectedElection.results_published ? 'Published' : 'Unpublished'}
                />
                {selectedElection.status === 'completed' && !selectedElection.results_published ? (
                  <button
                    type="button"
                    onClick={() => setConfirmPublish(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E6F0FF] text-[#2563EB] hover:bg-[#DCE9FF] text-xs font-semibold cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Publish Results
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={downloadingPdf}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  <FileText className="h-4 w-4" />
                  {downloadingPdf ? 'Generating PDF...' : 'Download PDF Report'}
                </button>
              </div>
            ) : null}
          </div>

          {feedback ? (
            feedback.type === 'success' ? (
              <SuccessAlert message={feedback.text} />
            ) : (
              <ErrorAlert message={feedback.text} />
            )
          ) : null}
          {error ? <ErrorAlert message={error} onRetry={loadSelectedDetails} /> : null}

          {detailLoading ? (
            <LoadingState message="Loading participation statistics..." />
          ) : participation ? (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-[#EAF2FF] rounded-2xl p-5 border border-[#DCE9FF]">
                  <div className="text-2xl font-bold text-[#1B2559]">
                    {participation.eligible_voters}
                  </div>
                  <div className="text-sm text-[#475569]">Eligible Voters</div>
                </div>
                <div className="bg-[#EFEAFF] rounded-2xl p-5 border border-[#E4DCFF]">
                  <div className="text-2xl font-bold text-[#1B2559]">
                    {participation.votes_cast}
                  </div>
                  <div className="text-sm text-[#475569]">Votes Cast</div>
                </div>
                <div className="bg-[#EAF2FF] rounded-2xl p-5 border border-[#DCE9FF]">
                  <div className="text-2xl font-bold text-[#1B2559]">
                    {participation.remaining}
                  </div>
                  <div className="text-sm text-[#475569]">Remaining</div>
                </div>
                <div className="bg-[#EFEAFF] rounded-2xl p-5 border border-[#E4DCFF]">
                  <div className="text-2xl font-bold text-[#1B2559]">
                    {participation.participation_percent}%
                  </div>
                  <div className="text-sm text-[#475569]">Turnout</div>
                </div>
              </div>

              {results ? (
                <div className="bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-bold text-[#1B2559]">
                      Published Candidate Tally
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          `election-${results.election_id}-results.csv`,
                          ['Candidate ID', 'Candidate Name', 'Votes', 'Percentage'],
                          results.candidates.map((c) => [
                            c.candidate_id,
                            c.candidate_name,
                            c.votes,
                            `${c.percentage}%`,
                          ]),
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] text-xs font-semibold text-[#1B2559] hover:bg-[#F8FAFC] cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Export CSV
                    </button>
                  </div>

                  {results.winner || results.is_tie ? (
                    <div className="rounded-xl bg-[#EBF2FF] border border-[#BFDBFE] p-4 flex items-center gap-3">
                      <Award className="h-5 w-5 text-[#2563EB] shrink-0" />
                      <div className="text-sm font-semibold text-[#1B2559]">
                        {results.is_tie
                          ? 'Election ended in a tie.'
                          : `Declared Winner: ${results.winner}`}
                      </div>
                    </div>
                  ) : null}

                  <div className="space-y-3.5">
                    {results.candidates.map((c) => (
                      <div key={c.candidate_id} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-semibold text-[#1B2559]">{c.candidate_name}</span>
                          <span className="text-[#475569]">
                            {c.votes} votes ({c.percentage}%)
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
                </div>
              ) : (
                <BackendNoteBanner
                  title="Unpublished Candidate Tally Restricted"
                  message="Results for this election are not published yet, so GET /api/results/<id> returns 404. Live participation metrics above are loaded from GET /api/admin/elections/<id>/participation, and you can download the official PDF report via GET /api/admin/reports/<id>.pdf."
                />
              )}
            </>
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={confirmPublish}
        title="Publish Official Results"
        description={`Publish results for "${selectedElection?.title}"? Once published, results are visible through /api/results/${selectedElection?.id}.`}
        confirmLabel="Publish Results"
        loading={publishing}
        onConfirm={handlePublish}
        onCancel={() => setConfirmPublish(false)}
      />
    </DashboardLayout>
  )
}
