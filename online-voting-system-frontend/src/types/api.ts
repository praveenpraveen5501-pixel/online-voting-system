export type UserRole = 'voter' | 'admin' | 'auditor'
export type VerificationStatus = 'pending' | 'approved' | 'rejected'
export type ElectionStatus = 'upcoming' | 'active' | 'completed'
export type ElectionCategory = 'College' | 'Department' | 'Community' | 'Club'

export interface UserPublic {
  id: number
  full_name: string
  email: string
  phone: string | null
  role: UserRole
  account_status: string
}

export interface VoterProfileResponse {
  user: UserPublic
  verification_status: VerificationStatus | null
  voter_reference: string | null
}

export interface Election {
  id: number
  title: string
  description: string
  category: string
  start_time: string
  end_time: string
  status: ElectionStatus
  results_published: boolean
}

export interface Candidate {
  id: number
  name: string
  photo?: string | null
  description: string
  manifesto: string
  election_id?: number
}

export interface VotingStatus {
  eligible: boolean
  has_voted: boolean
}

export interface CastVoteResponse {
  message: string
  receipt_id: string
}

export interface VoterNotification {
  id: number
  title: string
  message: string
  is_read: boolean
  created_at: string
}

export interface ResultCandidateRow {
  candidate_id: number
  candidate_name: string
  votes: number
  percentage: number
}

export interface ElectionResults {
  election_id: number
  title: string
  eligible_voters: number
  votes_cast: number
  remaining: number
  participation_percent: number
  candidates: ResultCandidateRow[]
  winner: string | null
  is_tie: boolean
}

export interface AdminDashboardStats {
  voters: number
  elections: number
  candidates: number
  ballots_cast: number
  active_elections: number
}

export interface AdminVoter extends UserPublic {
  verification_status: VerificationStatus | null
}

export interface ElectionParticipation {
  eligible_voters: number
  votes_cast: number
  remaining: number
  participation_percent: number
}

export interface AuditLogEntry {
  id: number
  actor_id?: number | null
  actor_role: string | null
  action: string
  description: string
  reference_id: string | null
  timestamp: string
}

export interface AuditorDashboardStats {
  elections: number
  ballots_recorded: number
}

export interface HealthResponse {
  status: string
  service: string
}
