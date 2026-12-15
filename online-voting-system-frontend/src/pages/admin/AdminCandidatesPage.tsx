import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Edit3, Plus, Trash2, UserCheck, X } from 'lucide-react'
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
import type { Election } from '../../types/api'
import { adminNavItems } from './adminNav'

interface ManagedCandidate {
  id: number
  electionId: number
  name: string
  description: string
  manifesto: string
  source: 'created' | 'published_results'
}

export function AdminCandidatesPage() {
  const [elections, setElections] = useState<Election[]>([])
  const [selectedElectionId, setSelectedElectionId] = useState<number | null>(null)
  const [candidates, setCandidates] = useState<ManagedCandidate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Add candidate form
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [manifesto, setManifesto] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Edit modal (also supports entering an ID manually)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editCandidateId, setEditCandidateId] = useState('')
  const [editName, setEditName] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editManifesto, setEditManifesto] = useState('')
  const [savingEdit, setSavingEdit] = useState(false)

  const [deleteCandidateId, setDeleteCandidateId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadElections = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.admin.getElections()
      setElections(res.elections)
      if (res.elections.length > 0 && selectedElectionId === null) {
        const upcoming = res.elections.find((e) => e.status === 'upcoming')
        setSelectedElectionId((upcoming ?? res.elections[0]).id)
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load elections.')
    } finally {
      setLoading(false)
    }
  }, [selectedElectionId])

  useEffect(() => {
    loadElections()
  }, [loadElections])

  const selectedElection = elections.find((e) => e.id === selectedElectionId) ?? null

  // If the selected election has published results, we can show real candidate names from /api/results/:id
  useEffect(() => {
    if (!selectedElection || !selectedElection.results_published) return
    let active = true
    api.results
      .getPublished(selectedElection.id)
      .then((res) => {
        if (!active) return
        setCandidates((prev) => {
          const existingIds = new Set(prev.map((c) => c.id))
          const additions: ManagedCandidate[] = res.candidates
            .filter((c) => !existingIds.has(c.candidate_id))
            .map((c) => ({
              id: c.candidate_id,
              electionId: selectedElection.id,
              name: c.candidate_name,
              description: '',
              manifesto: '',
              source: 'published_results',
            }))
          return [...prev, ...additions]
        })
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [selectedElection])

  const handleAddCandidate = async (e: FormEvent) => {
    e.preventDefault()
    if (!selectedElection) return
    setFeedback(null)

    if (!name.trim()) {
      setFeedback({ type: 'error', text: 'Candidate name is required.' })
      return
    }

    setSubmitting(true)
    try {
      const created = await api.admin.addCandidate(selectedElection.id, {
        name: name.trim(),
        description: description.trim(),
        manifesto: manifesto.trim(),
      })
      setCandidates((prev) => [
        {
          id: created.id,
          electionId: created.election_id,
          name: created.name,
          description: description.trim(),
          manifesto: manifesto.trim(),
          source: 'created',
        },
        ...prev,
      ])
      setName('')
      setDescription('')
      setManifesto('')
      setFeedback({
        type: 'success',
        text: `Added candidate "${created.name}" (ID #${created.id}).`,
      })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to add candidate.',
      })
    } finally {
      setSubmitting(false)
    }
  }

  const openEditModal = (candidate?: ManagedCandidate) => {
    setEditCandidateId(candidate ? String(candidate.id) : '')
    setEditName(candidate?.name ?? '')
    setEditDescription(candidate?.description ?? '')
    setEditManifesto(candidate?.manifesto ?? '')
    setEditModalOpen(true)
  }

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault()
    const cid = Number(editCandidateId)
    if (!Number.isFinite(cid) || cid <= 0) {
      setFeedback({ type: 'error', text: 'Enter a valid numeric candidate ID.' })
      return
    }

    setSavingEdit(true)
    setFeedback(null)
    try {
      const payload: { name?: string; description?: string; manifesto?: string } = {}
      if (editName.trim()) payload.name = editName.trim()
      if (editDescription.trim()) payload.description = editDescription.trim()
      if (editManifesto.trim()) payload.manifesto = editManifesto.trim()

      const res = await api.admin.updateCandidate(cid, payload)
      setCandidates((prev) =>
        prev.map((c) =>
          c.id === cid
            ? {
                ...c,
                name: payload.name ?? c.name,
                description: payload.description ?? c.description,
                manifesto: payload.manifesto ?? c.manifesto,
              }
            : c,
        ),
      )
      setEditModalOpen(false)
      setFeedback({ type: 'success', text: `${res.message} (Candidate #${cid}).` })
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update candidate.',
      })
      setEditModalOpen(false)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleDeleteCandidate = async () => {
    if (!deleteCandidateId) return
    setDeleting(true)
    setFeedback(null)
    try {
      const res = await api.admin.deleteCandidate(deleteCandidateId)
      setCandidates((prev) => prev.filter((c) => c.id !== deleteCandidateId))
      setFeedback({ type: 'success', text: `${res.message} (Candidate #${deleteCandidateId}).` })
      setDeleteCandidateId(null)
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to delete candidate.',
      })
      setDeleteCandidateId(null)
    } finally {
      setDeleting(false)
    }
  }

  const visibleCandidates = candidates.filter((c) => c.electionId === selectedElectionId)
  const isUpcoming = selectedElection?.status === 'upcoming'

  return (
    <DashboardLayout
      navItems={adminNavItems}
      title="Manage Candidates"
      subtitle="Add, edit, or delete candidates for upcoming elections"
      roleBadge="Administrator"
    >
      {loading ? (
        <LoadingState message="Loading elections..." />
      ) : error ? (
        <ErrorAlert message={error} onRetry={loadElections} />
      ) : (
        <div className="space-y-5">
          <BackendNoteBanner
            title="Missing Backend Endpoint: Admin Candidate Listing"
            message="The backend provides POST /api/admin/elections/<id>/candidates, PUT /api/admin/candidates/<id>, and DELETE /api/admin/candidates/<id>, but does not expose a GET /api/admin/elections/<id>/candidates endpoint. Candidates added in this session appear below, and you can also update any existing candidate by ID."
          />

          {feedback ? (
            feedback.type === 'success' ? (
              <SuccessAlert message={feedback.text} />
            ) : (
              <ErrorAlert message={feedback.text} />
            )
          ) : null}

          {/* Election selector */}
          <div className="bg-white rounded-2xl border border-[#E6ECF5] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex-1">
              <label
                htmlFor="admin-cand-election"
                className="block text-xs font-semibold uppercase tracking-wider text-[#64748B]"
              >
                Select Election
              </label>
              <select
                id="admin-cand-election"
                value={selectedElectionId ?? ''}
                onChange={(e) => setSelectedElectionId(Number(e.target.value))}
                className="mt-1.5 w-full sm:w-96 px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm font-medium text-[#1B2559] bg-white"
              >
                {elections.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title} ({e.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-3">
              {selectedElection ? <StatusBadge variant={selectedElection.status} /> : null}
              <button
                type="button"
                onClick={() => openEditModal()}
                className="px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-xs font-semibold text-[#1B2559] hover:bg-[#F8FAFC] cursor-pointer"
              >
                Edit by Candidate ID
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Add Candidate form */}
            <section className="lg:col-span-5 bg-white rounded-2xl border border-[#E6ECF5] p-6 h-fit">
              <h3 className="text-base font-bold text-[#1B2559] mb-1">Add Candidate</h3>
              <p className="text-xs text-[#64748B] mb-4">
                {isUpcoming
                  ? 'Add a candidate to this upcoming election.'
                  : 'Candidates can only be added before an election starts.'}
              </p>

              <form onSubmit={handleAddCandidate} className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                    Candidate Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!isUpcoming}
                    placeholder="e.g. Jordan Lee"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] disabled:bg-[#F8FAFC]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    disabled={!isUpcoming}
                    placeholder="Department / Role / Tagline"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] disabled:bg-[#F8FAFC]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                    Manifesto
                  </label>
                  <textarea
                    rows={3}
                    value={manifesto}
                    onChange={(e) => setManifesto(e.target.value)}
                    disabled={!isUpcoming}
                    placeholder="Candidate goals and commitments..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] disabled:bg-[#F8FAFC]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={!isUpcoming || submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-50 cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  {submitting ? 'Adding...' : 'Add Candidate'}
                </button>
              </form>
            </section>

            {/* Managed list */}
            <section className="lg:col-span-7 space-y-4">
              {visibleCandidates.length === 0 ? (
                <EmptyState
                  title="No candidates loaded for this election"
                  description="Add a new candidate on the left, or use 'Edit by Candidate ID' if you know a candidate's ID."
                  icon={<UserCheck className="h-6 w-6" />}
                />
              ) : (
                <div className="bg-white rounded-2xl border border-[#E6ECF5] divide-y divide-[#EEF2F7]">
                  {visibleCandidates.map((c) => (
                    <div key={c.id} className="p-5 flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-[#1B2559]">{c.name}</span>
                          <span className="text-xs font-mono text-[#64748B] bg-[#F1F5F9] px-2 py-0.5 rounded-md">
                            ID #{c.id}
                          </span>
                        </div>
                        {c.description ? (
                          <p className="text-xs text-[#64748B] mt-1">{c.description}</p>
                        ) : null}
                        {c.manifesto ? (
                          <p className="text-sm text-[#475569] mt-2">{c.manifesto}</p>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(c)}
                          disabled={!isUpcoming}
                          className="p-2 rounded-lg border border-[#E2E8F0] text-[#334155] hover:bg-[#F1F5FB] disabled:opacity-40 cursor-pointer"
                          aria-label={`Edit ${c.name}`}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteCandidateId(c.id)}
                          disabled={!isUpcoming}
                          className="p-2 rounded-lg border border-[#FECACA] text-[#DC2626] hover:bg-[#FEF2F2] disabled:opacity-40 cursor-pointer"
                          aria-label={`Delete ${c.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* Edit candidate modal */}
      {editModalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-[#E6ECF5] shadow-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-[#1B2559]">Update Candidate</h3>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="p-1 text-[#64748B] hover:text-[#1B2559] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                  Candidate ID
                </label>
                <input
                  type="number"
                  value={editCandidateId}
                  onChange={(e) => setEditCandidateId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                  New Name
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  placeholder="Leave blank to keep existing"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                  New Description
                </label>
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Leave blank to keep existing"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1">
                  New Manifesto
                </label>
                <textarea
                  rows={3}
                  value={editManifesto}
                  onChange={(e) => setEditManifesto(e.target.value)}
                  placeholder="Leave blank to keep existing"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#CBD5E1] text-sm font-semibold text-[#334155] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl bg-[#2563EB] text-white text-sm font-semibold cursor-pointer"
                >
                  {savingEdit ? 'Updating...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(deleteCandidateId)}
        title="Delete Candidate"
        description={`Are you sure you want to delete Candidate #${deleteCandidateId}? Only candidates in upcoming elections can be removed.`}
        confirmLabel="Delete Candidate"
        tone="danger"
        loading={deleting}
        onConfirm={handleDeleteCandidate}
        onCancel={() => setDeleteCandidateId(null)}
      />
    </DashboardLayout>
  )
}
