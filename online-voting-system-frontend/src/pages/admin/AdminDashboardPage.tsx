import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  ShieldCheck,
  Users,
  Vote,
} from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatCard } from '../../components/StatCard'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { AdminDashboardStats, AdminVoter, AuditLogEntry, Election } from '../../types/api'
import { formatDateRange, formatRelativeTime } from '../../utils/format'
import { adminNavItems } from './adminNav'

export function AdminDashboardPage() {
  const [stats, setStats] = useState<AdminDashboardStats | null>(null)
  const [elections, setElections] = useState<Election[]>([])
  const [voters, setVoters] = useState<AdminVoter[]>([])
  const [logs, setLogs] = useState<AuditLogEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [dashRes, electionsRes, votersRes, logsRes] = await Promise.all([
        api.admin.getDashboard(),
        api.admin.getElections(),
        api.admin.getVoters(),
        api.admin.getAuditLogs(),
      ])
      setStats(dashRes)
      setElections(electionsRes.elections)
      setVoters(votersRes.voters)
      setLogs(logsRes.audit_logs)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load admin dashboard.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const pendingVoters = voters.filter((v) => v.verification_status === 'pending').length

  return (
    <DashboardLayout navItems={adminNavItems} roleBadge="Administrator">
      {loading ? (
        <LoadingState message="Loading admin overview..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
            <StatCard
              tone="blue"
              icon={<Users className="h-6 w-6" />}
              value={stats?.voters ?? 0}
              label="Registered Voters"
              subtext={
                pendingVoters > 0
                  ? `${pendingVoters} pending verification`
                  : 'All voters reviewed'
              }
            />
            <StatCard
              tone="lavender"
              icon={<Calendar className="h-6 w-6" />}
              value={stats?.elections ?? 0}
              label="Total Elections"
              subtext={`${stats?.active_elections ?? 0} currently active`}
            />
            <StatCard
              tone="blue"
              icon={<Vote className="h-6 w-6" />}
              value={stats?.ballots_cast ?? 0}
              label="Ballots Cast"
              subtext={`${stats?.candidates ?? 0} total candidates`}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Elections overview */}
            <section className="lg:col-span-7 bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <Calendar className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-[#1B2559]">Elections Overview</h3>
                </div>
                <Link
                  to="/admin/elections"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:underline"
                >
                  Manage All <ArrowRight className="h-4 w-4" />
                </Link>
              </div>

              {elections.length === 0 ? (
                <EmptyState
                  title="No elections created"
                  description="Create your first election to add candidates and assign voter eligibility."
                />
              ) : (
                <div className="divide-y divide-[#EEF2F7]">
                  {elections.slice(0, 4).map((e) => (
                    <div
                      key={e.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-[#1B2559] truncate">
                            {e.title}
                          </span>
                          <StatusBadge variant={e.status} />
                        </div>
                        <div className="text-xs text-[#64748B] mt-1">
                          {e.category} · {formatDateRange(e.start_time, e.end_time)}
                        </div>
                      </div>
                      <Link
                        to={`/admin/results?election=${e.id}`}
                        className="text-xs font-semibold text-[#2563EB] hover:underline shrink-0"
                      >
                        Monitor & Reports
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Audit Logs */}
            <section className="lg:col-span-5 bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-[#2563EB]" />
                  <h3 className="text-base font-bold text-[#1B2559]">Recent Activity</h3>
                </div>
                <Link
                  to="/admin/audit-logs"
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
                    <li key={log.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-1.5 h-2 w-2 rounded-full bg-[#2563EB] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#1B2559] truncate">
                            {log.action.replaceAll('_', ' ')}
                          </div>
                          <p className="text-xs text-[#64748B] truncate">
                            {log.description || `Actor role: ${log.actor_role ?? 'system'}`}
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

          <div className="rounded-2xl bg-[#EBF2FF] border border-[#DBEAFE] px-5 py-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="h-11 w-11 rounded-full bg-[#D7E6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <h4 className="text-sm sm:text-base font-bold text-[#1B2559]">
                  Election integrity controls active
                </h4>
                <p className="text-xs sm:text-sm text-[#475569]">
                  Active and completed elections are locked against edits and deletions by the
                  backend.
                </p>
              </div>
            </div>
            {pendingVoters > 0 ? (
              <Link
                to="/admin/voters"
                className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold shrink-0"
              >
                Review {pendingVoters} Pending Voter{pendingVoters === 1 ? '' : 's'}
              </Link>
            ) : null}
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
