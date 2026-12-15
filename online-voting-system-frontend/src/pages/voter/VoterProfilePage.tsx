import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ShieldCheck, User } from 'lucide-react'
import { DashboardLayout } from '../../components/DashboardLayout'
import { StatusBadge } from '../../components/StatusBadge'
import { ErrorAlert, LoadingState, SuccessAlert } from '../../components/StateFeedback'
import { useAuth } from '../../context/AuthContext'
import { ApiError, api } from '../../services/api'
import type { VoterProfileResponse } from '../../types/api'
import { voterNavItems } from './voterNav'

export function VoterProfilePage() {
  const { setUser } = useAuth()
  const [profile, setProfile] = useState<VoterProfileResponse | null>(null)
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api.voter.getProfile()
      setProfile(res)
      setFullName(res.user.full_name)
      setPhone(res.user.phone ?? '')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load profile.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSuccess(null)
    if (!fullName.trim()) {
      setError('Full name cannot be empty.')
      return
    }
    setSaving(true)
    try {
      const res = await api.voter.updateProfile({
        full_name: fullName.trim(),
        phone: phone.trim() || undefined,
      })
      setUser(res.user)
      setProfile((prev) => (prev ? { ...prev, user: res.user } : prev))
      setSuccess(res.message)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update profile.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DashboardLayout
      navItems={voterNavItems}
      title="My Profile & Account"
      subtitle="Manage your personal information and check voter verification"
      notificationPath="/voter/notifications"
      profilePath="/voter/profile"
    >
      {loading ? (
        <LoadingState message="Loading your profile..." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E6ECF5] p-6 space-y-5 h-fit">
            <div className="flex items-center gap-3.5">
              <div className="h-14 w-14 rounded-full bg-[#EAF2FF] text-[#2563EB] flex items-center justify-center">
                <User className="h-7 w-7" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-[#1B2559]">{profile?.user.full_name}</h3>
                <p className="text-sm text-[#64748B]">{profile?.user.email}</p>
              </div>
            </div>

            <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE9FF] p-4 space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Verification Status</span>
                <StatusBadge variant={profile?.verification_status ?? 'pending'} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Voter Reference</span>
                <span className="font-mono font-semibold text-[#1B2559]">
                  {profile?.voter_reference ?? 'N/A'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#64748B]">Account Status</span>
                <StatusBadge variant="approved" label={profile?.user.account_status ?? 'active'} />
              </div>
            </div>

            <div className="flex items-start gap-2 text-xs text-[#64748B]">
              <ShieldCheck className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />
              <span>
                Email address, verification status, and password changes are controlled by the
                administrator / authentication backend.
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white rounded-2xl border border-[#E6ECF5] p-6">
            <h3 className="text-base font-bold text-[#1B2559] mb-4">Account Settings</h3>

            <div className="space-y-3 mb-4">
              {error ? <ErrorAlert message={error} /> : null}
              {success ? <SuccessAlert message={success} /> : null}
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label htmlFor="profile-name" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
                  Full Name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                  required
                />
              </div>

              <div>
                <label htmlFor="profile-phone" className="block text-sm font-semibold text-[#1B2559] mb-1.5">
                  Phone Number
                </label>
                <input
                  id="profile-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Enter phone number"
                  className="w-full px-4 py-2.5 rounded-xl border border-[#CBD5E1] text-sm text-[#1B2559] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#1B2559] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  value={profile?.user.email ?? ''}
                  disabled
                  className="w-full px-4 py-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] text-sm text-[#64748B]"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  )
}
