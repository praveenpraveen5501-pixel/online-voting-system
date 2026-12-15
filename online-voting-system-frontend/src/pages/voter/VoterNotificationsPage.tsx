import { useCallback, useEffect, useState } from 'react'
import { Bell } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import {
  BackendNoteBanner,
  EmptyState,
  ErrorAlert,
  LoadingState,
} from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { VoterNotification } from '../../types/api'
import { formatDateTime } from '../../utils/format'
import { voterNavItems } from './voterNav'

export function VoterNotificationsPage() {
  const [notifications, setNotifications] = useState<VoterNotification[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.voter.getNotifications()
      setNotifications(res.notifications)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load notifications.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  return (
    <DashboardLayout
      navItems={voterNavItems}
      title="Notifications"
      subtitle="Updates about your elections and account"
      unreadCount={notifications.filter((n) => !n.is_read).length}
      notificationPath="/voter/notifications"
      profilePath="/voter/profile"
    >
      {loading ? (
        <LoadingState message="Loading notifications..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={load} />
      ) : (
        <div className="space-y-4">
          <BackendNoteBanner
            title="Notification Delivery Note"
            message="Notifications are fetched live from GET /api/voter/notifications. Mark-as-read and automated notification creation endpoints are not implemented in the backend yet."
          />

          {notifications.length === 0 ? (
            <EmptyState
              title="No notifications yet"
              description="When the system sends election reminders or verification notices, they will appear here."
              icon={<Bell className="h-6 w-6" />}
            />
          ) : (
            <div className="bg-white rounded-2xl border border-[#E6ECF5] divide-y divide-[#EEF2F7]">
              {notifications.map((n) => (
                <div key={n.id} className="p-5 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <span
                      className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${
                        n.is_read ? 'bg-[#CBD5E1]' : 'bg-[#2563EB]'
                      }`}
                    />
                    <div>
                      <h3 className="text-sm font-bold text-[#1B2559]">{n.title}</h3>
                      <p className="text-sm text-[#475569] mt-1">{n.message}</p>
                    </div>
                  </div>
                  <span className="text-xs text-[#64748B] shrink-0">
                    {formatDateTime(n.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  )
}
