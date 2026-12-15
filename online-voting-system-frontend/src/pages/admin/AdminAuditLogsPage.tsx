import { useCallback, useEffect, useState } from 'react'
import { ClipboardList, Download, Search } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { EmptyState, ErrorAlert, LoadingState } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { AuditLogEntry } from '../../types/api'
import { downloadCsv, formatDateTime } from '../../utils/format'
import { adminNavItems } from './adminNav'

export function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([])
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.admin.getAuditLogs()
      setLogs(res.audit_logs)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load audit logs.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = logs.filter((log) => {
    const matchesRole = roleFilter === 'all' || log.actor_role === roleFilter
    const q = search.trim().toLowerCase()
    const matchesQuery =
      !q ||
      log.action.toLowerCase().includes(q) ||
      log.description.toLowerCase().includes(q) ||
      (log.reference_id ?? '').toLowerCase().includes(q)
    return matchesRole && matchesQuery
  })

  return (
    <DashboardLayout
      navItems={adminNavItems}
      title="Audit Logs"
      subtitle="Immutable trail of administrative and authentication events"
      roleBadge="Administrator"
    >
      <div className="space-y-5">
        <div className="bg-white rounded-2xl border border-[#E6ECF5] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="h-4 w-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search action, description, reference..."
                className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559]"
              />
            </div>

            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] bg-white"
            >
              <option value="all">All Roles</option>
              <option value="admin">Admin</option>
              <option value="voter">Voter</option>
              <option value="auditor">Auditor</option>
              <option value="system">System</option>
            </select>
          </div>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() =>
              downloadCsv(
                'admin-audit-logs.csv',
                ['ID', 'Timestamp', 'Actor ID', 'Actor Role', 'Action', 'Description', 'Reference'],
                filtered.map((l) => [
                  l.id,
                  l.timestamp,
                  l.actor_id ?? '',
                  l.actor_role ?? '',
                  l.action,
                  l.description,
                  l.reference_id ?? '',
                ]),
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm font-semibold text-[#1B2559] hover:bg-[#F8FAFC] disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>

        {loading ? (
          <LoadingState message="Loading audit logs..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No audit log entries"
            description="No entries match your search criteria."
            icon={<ClipboardList className="h-6 w-6" />}
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6ECF5] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E6ECF5] text-xs font-semibold text-[#64748B] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Timestamp</th>
                    <th className="py-3.5 px-5">Actor</th>
                    <th className="py-3.5 px-5">Action</th>
                    <th className="py-3.5 px-5">Description</th>
                    <th className="py-3.5 px-5">Ref ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7] text-sm">
                  {filtered.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FAFBFD]">
                      <td className="py-3.5 px-5 text-xs text-[#475569] whitespace-nowrap">
                        {formatDateTime(log.timestamp)}
                      </td>
                      <td className="py-3.5 px-5">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-[#F1F5F9] text-[#334155] capitalize">
                          {log.actor_role ?? 'system'}
                          {log.actor_id ? ` #${log.actor_id}` : ''}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 font-semibold text-[#1B2559]">{log.action}</td>
                      <td className="py-3.5 px-5 text-[#475569]">{log.description || '—'}</td>
                      <td className="py-3.5 px-5 font-mono text-xs text-[#64748B]">
                        {log.reference_id ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  )
}
