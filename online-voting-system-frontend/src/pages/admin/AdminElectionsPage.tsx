import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Calendar, CheckCircle2, Edit3, Plus, Trash2, X } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, ErrorAlert, LoadingState, SuccessAlert } from '../../components/StateFeedback'
import { ApiError, api } from '../../services/api'
import type { Election, ElectionCategory } from '../../types/api'
import { formatDateTime, localInputToIso, toLocalDateTimeInput } from '../../utils/format'
import { adminNavItems } from './adminNav'

const CATEGORIES: ElectionCategory[] = ['College', 'Department', 'Community', 'Club']

export function AdminElectionsPage() {
  const [elections, setElections] = useState<Election[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Election | null>(null)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<ElectionCategory>('College')
  const [description, setDescription] = useState('')
  const [startTime, setStartTime] = useState('')
  const [endTime, setEndTime] = useState('')
  const [saving, setSaving] = useState(false)

  const [deleteTarget, setDeleteTarget] = useState<Election | null>(null)
  const [publishTarget, setPublishTarget] = useState<Election | null>(null)
  const [actionLoading, setActionLoading] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.admin.getElections()
      setElections(res.elections)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load elections.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const openCreate = () => {
    setEditing(null)
    setTitle('')
    setCategory('College')
    setDescription('')
    const now = new Date(Date.now() + 60 * 60 * 1000)
    const later = new Date(Date.now() + 48 * 60 * 60 * 1000)
    setStartTime(toLocalDateTimeInput(now.toISOString()))
    setEndTime(toLocalDateTimeInput(later.toISOString()))
    setFormOpen(true)
    setFeedback(null)
  }

  const openEdit = (e: Election) => {
    setEditing(e)
    setTitle(e.title)
    setCategory((CATEGORIES.includes(e.category as ElectionCategory) ? e.category : 'Community') as ElectionCategory)
    setDescription(e.description)
    setStartTime(toLocalDateTimeInput(e.start_time))
    setEndTime(toLocalDateTimeInput(e.end_time))
    setFormOpen(true)
    setFeedback(null)
  }

  const handleSubmit = async (ev: FormEvent) => {
    ev.preventDefault()
    setFeedback(null)
    if (!title.trim() || !startTime || !endTime) {
      setFeedback({ type: 'error', text: 'Title, start time, and end time are required.' })
      return
    }

    let startIso: string
    let endIso: string
    try {
      startIso = localInputToIso(startTime)
      endIso = localInputToIso(endTime)
    } catch {
      setFeedback({ type: 'error', text: 'Please enter valid start and end date/times.' })
      return
    }

    if (new Date(endIso) <= new Date(startIso)) {
      setFeedback({ type: 'error', text: 'End time must be after start time.' })
      return
    }

    setSaving(true)
    try {
      if (editing) {
        await api.admin.updateElection(editing.id, {
          title: title.trim(),
          description: description.trim(),
          start_time: startIso,
          end_time: endIso,
        })
        setFeedback({ type: 'success', text: `Updated "${title.trim()}".` })
      } else {
        await api.admin.createElection({
          title: title.trim(),
          description: description.trim(),
          category,
          start_time: startIso,
          end_time: endIso,
        })
        setFeedback({ type: 'success', text: `Created election "${title.trim()}".` })
      }
      setFormOpen(false)
      await load()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to save election.',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setActionLoading(true)
    setFeedback(null)
    try {
      const res = await api.admin.deleteElection(deleteTarget.id)
      setFeedback({ type: 'success', text: res.message })
      setDeleteTarget(null)
      await load()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to delete election.',
      })
      setDeleteTarget(null)
    } finally {
      setActionLoading(false)
    }
  }

  const handlePublish = async () => {
    if (!publishTarget) return
    setActionLoading(true)
    setFeedback(null)
    try {
      const res = await api.admin.publishResults(publishTarget.id)
      setFeedback({ type: 'success', text: `${res.message} for "${publishTarget.title}".` })
      setPublishTarget(null)
      await load()
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to publish results.',
      })
      setPublishTarget(null)
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <DashboardLayout
      navItems={adminNavItems}
      title="Manage Elections"
      subtitle="Create, update, delete upcoming elections, and publish completed results"
      roleBadge="Administrator"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-[#64748B]">
            Note: Only <strong>upcoming</strong> elections can be edited or deleted. Results can be
            published after an election completes.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Create Election
          </button>
        </div>

        {feedback ? (
          feedback.type === 'success' ? (
            <SuccessAlert message={feedback.text} />
          ) : (
            <ErrorAlert message={feedback.text} />
          )
        ) : null}

        {loading ? (
          <LoadingState message="Loading elections..." />
        ) : error ? (
          <ErrorAlert message={error} onRetry={load} />
        ) : elections.length === 0 ? (
          <EmptyState
            title="No elections found"
            description="Click 'Create Election' to set up your first election."
            icon={<Calendar className="h-6 w-6" />}
          />
        ) : (
          <div className="bg-white rounded-2xl border border-[#E6ECF5] shadow-[0_2px_12px_rgba(27,37,89,0.04)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E6ECF5] text-xs font-semibold text-[#64748B] uppercase tracking-wider">
                    <th className="py-3.5 px-5">Election</th>
                    <th className="py-3.5 px-5">Category</th>
                    <th className="py-3.5 px-5">Window</th>
                    <th className="py-3.5 px-5">Status</th>
                    <th className="py-3.5 px-5">Results</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7] text-sm">
                  {elections.map((e) => {
                    const isUpcoming = e.status === 'upcoming'
                    const canPublish = e.status === 'completed' && !e.results_published
                    return (
                      <tr key={e.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-4 px-5">
                          <div className="font-semibold text-[#1B2559]">{e.title}</div>
                          <div className="text-xs text-[#64748B] line-clamp-1">
                            {e.description || 'No description'}
                          </div>
                        </td>
                        <td className="py-4 px-5 text-[#475569]">{e.category}</td>
                        <td className="py-4 px-5 text-xs text-[#475569]">
                          <div>Start: {formatDateTime(e.start_time)}</div>
                          <div>End: {formatDateTime(e.end_time)}</div>
                        </td>
                        <td className="py-4 px-5">
                          <StatusBadge variant={e.status} />
                        </td>
                        <td className="py-4 px-5">
                          <StatusBadge
                            variant={e.results_published ? 'published' : 'unpublished'}
                            label={e.results_published ? 'Published' : 'Unpublished'}
                          />
                        </td>
                        <td className="py-4 px-5">
                          <div className="flex items-center justify-end gap-2">
                            {canPublish ? (
                              <button
                                type="button"
                                onClick={() => setPublishTarget(e)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E6F0FF] text-[#2563EB] hover:bg-[#DCE9FF] text-xs font-semibold cursor-pointer"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Publish
                              </button>
                            ) : null}

                            <button
                              type="button"
                              onClick={() => openEdit(e)}
                              disabled={!isUpcoming}
                              title={
                                isUpcoming
                                  ? 'Edit upcoming election'
                                  : 'Only upcoming elections can be edited'
                              }
                              className="p-2 rounded-lg border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5FB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              aria-label={`Edit ${e.title}`}
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>

                            <button
                              type="button"
                              onClick={() => setDeleteTarget(e)}
                              disabled={!isUpcoming}
                              title={
                                isUpcoming
                                  ? 'Delete upcoming election'
                                  : 'Only upcoming elections without ballots can be deleted'
                              }
                              className="p-2 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                              aria-label={`Delete ${e.title}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl bg-white border border-[#E6ECF5] shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1B2559]">
                {editing ? 'Edit Upcoming Election' : 'Create New Election'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#1B2559] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. College Student Council Election"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559]"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ElectionCategory)}
                  disabled={Boolean(editing)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] bg-white disabled:bg-[#F8FAFC]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the election purpose..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                    Start Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                    End Date & Time
                  </label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559]"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Update Election' : 'Create Election'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Election"
        description={`Are you sure you want to delete "${deleteTarget?.title}"? This will also remove its candidates and eligibility records.`}
        confirmLabel="Delete Election"
        tone="danger"
        loading={actionLoading}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(publishTarget)}
        title="Publish Official Results"
        description={`Publish results for "${publishTarget?.title}"? Once published, voters and the public results endpoint can view the tally.`}
        confirmLabel="Publish Results"
        loading={actionLoading}
        onConfirm={handlePublish}
        onCancel={() => setPublishTarget(null)}
      />
    </DashboardLayout>
  )
}
