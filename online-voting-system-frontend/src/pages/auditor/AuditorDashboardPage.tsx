import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Calendar, ClipboardList, ShieldCheck, Vote } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { AuditLogEntry, AuditorDashboardStats, Election } from '../../types/api'
import { formatDateRange, formatRelativeTime } from '../../utils/format'
import { auditorNavItems } from './auditorNav'

export function AuditorDashboardPage() {
  const [stats, setStats] = useState<AuditorDashboardStats | null>(null)
  const [elections, setElections] = useState<Election[]>([])
  const [logs, setLogs] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dashRes, electionsRes, logsRes] = await Promise.all([
        api.auditor.getDashboard(),
        api.auditor.getElections(),
        api.auditor.getAuditLogs(),
      ])
      setStats(dashRes)
      setElections(electionsRes.elections)
      setLogs(logsRes.audit_logs)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load auditor dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const activeCount = elections.filter((e) => e.status === 'active').length

  return (
    <DashboardLayout navItems={auditorNavItems} roleBadge="Auditor">
      {loading ? (
        <LoadingState message="Loading auditor overview..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            <StatCard
              tone="blue"
              icon={<Calendar className="h-6 w-6" />}
              value={stats?.elections ?? 0}
              label="Monitored Elections"
              subtext={`${activeCount} currently active`}
            />
            <StatCard
              tone="lavender"
              icon={<Vote className="h-6 w-6" />}
              value={stats?.ballots_recorded ?? 0}
              label="Ballots Recorded"
              subtext="Across all elections"
            />
            <StatCard
              tone="blue"
              icon={<ClipboardList className="h-6 w-6" />}
              value={logs.length}
              label="Audit Events"
              subtext="Latest 500 system logs"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <section className="lg:col-span-7 bg-white rounded-2xl border border-[#E6ECF5] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-[#1B2559]">Election Overview</h3>
                </div>
                <Link
                  to="/auditor/elections"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  Verify Tallies <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {elections.length === 0 ? (
                <EmptyState
                  title="No elections found"
                  description="There are no elections in the system to audit yet."
                />
              ) : (
                <div className="divide-y divide-[#EEF2F7]">
                  {elections.slice(0, 5).map((e) => (
                    <div
                      key={e.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[#1B2559] truncate">
                            {e.title}
                          </span>
                          <StatusBadge variant={e.status} />
                          <StatusBadge
                            variant={e.results_published ? 'published' : 'unpublished'}
                            label={e.results_published ? 'Published' : 'Unpublished'}
                          />
                        </div>
                        <div className="text-xs text-[#64748B] mt-1">
                          {e.category} · {formatDateRange(e.start_time, e.end_time)}
                        </div>
                      </div>

                      <Link
                        to={`/auditor/elections?election=${e.id}`}
                        className="text-xs font-semibold text-[#2563EB] hover:underline shrink-0"
                      >
                        Inspect Stats
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="lg:col-span-5 bg-white rounded-2xl border border-[#E6ECF5] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-[#1B2559]">Recent Audit Logs</h3>
                </div>
                <Link
                  to="/auditor/audit-logs"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  View All <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {logs.length === 0 ? (
                <p className="text-sm text-[#64748B] py-6 text-center">No audit events recorded.</p>
              ) : (
                <ul className="divide-y divide-[#EEF2F7]">
                  {logs.slice(0, 5).map((log) => (
                    <li
                      key={log.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-[#2563EB] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#1B2559] truncate">
                            {log.action.replaceAll('_', ' ')}
                          </div>
                          <p className="text-xs text-[#64748B] truncate">
                            {log.description || `Role: ${log.actor_role ?? 'system'}`}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-[#94A3B8] shrink-0">
                        {formatRelativeTime(log.timestamp)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="rounded-2xl bg-[#EBF2FF] border border-[#DBEAFE] px-5 py-4 flex items-center gap-3.5">
            <div className="h-11 w-11 rounded-full bg-[#D7E6FF] text-[#2563EB] flex items-center justify-center shrink-0">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <h4 className="text-sm sm:text-base font-bold text-[#1B2559]">
                Read-only independent audit view
              </h4>
              <p className="text-xs sm:text-sm text-[#475569]">
                Auditors can inspect live tallies, turnout statistics, and audit logs without
                modifying elections or accessing voter ballot choices.
              </p>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
