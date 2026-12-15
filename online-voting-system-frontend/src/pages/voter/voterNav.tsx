import { BarChart3, Bell, Calendar, CheckSquare, Home, User } from 'lucide-react'
import type { NavItem } from '../../components/DashboardLayout'

export const voterNavItems: NavItem[] = [
  { to: '/voter', label: 'Dashboard', icon: <Home className="h-[18px] w-[18px]" />, end: true },
  { to: '/voter/elections', label: 'Elections', icon: <Calendar className="h-[18px] w-[18px]" /> },
  { to: '/voter/history', label: 'Voting History', icon: <CheckSquare className="h-[18px] w-[18px]" /> },
  { to: '/voter/profile', label: 'My Profile', icon: <User className="h-[18px] w-[18px]" /> },
  { to: '/voter/notifications', label: 'Notifications', icon: <Bell className="h-[18px] w-[18px]" /> },
  { to: '/voter/results', label: 'Results', icon: <BarChart3 className="h-[18px] w-[18px]" /> },
]

export interface StoredVoteReceipt {
  electionId: number
  electionTitle: string
  receiptId: string
  submittedAt: string
}

export function getReceiptStorageKey(userId: number) {
  return `ovs_receipts_user_${userId}`
}

export function readStoredReceipts(userId: number): StoredVoteReceipt[] {
  try {
    const raw = sessionStorage.getItem(getReceiptStorageKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export function saveStoredReceipt(userId: number, entry: StoredVoteReceipt) {
  const existing = readStoredReceipts(userId).filter((r) => r.electionId !== entry.electionId)
  sessionStorage.setItem(getReceiptStorageKey(userId), JSON.stringify([entry, ...existing]))
}
