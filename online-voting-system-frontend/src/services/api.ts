import type {
  AdminDashboardStats,
  AdminVoter,
  AuditLogEntry,
  AuditorDashboardStats,
  Candidate,
  CastVoteResponse,
  Election,
  ElectionCategory,
  ElectionParticipation,
  ElectionResults,
  HealthResponse,
  UserPublic,
  VerificationStatus,
  VoterNotification,
  VoterProfileResponse,
  VotingStatus,
} from '../types/api'

const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? '').trim().replace(/\/$/, '')
export const API_BASE_URL = rawBaseUrl

export class ApiError extends Error {
  status: number
  data?: unknown

  constructor(message: string, status: number, data?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.data = data
  }
}

type UnauthorizedListener = () => void
let onUnauthorized: UnauthorizedListener | null = null

export function setUnauthorizedHandler(handler: UnauthorizedListener | null) {
  onUnauthorized = handler
}

export function buildApiUrl(path: string): string {
  return `${API_BASE_URL}${path}`
}

async function request<T>(
  path: string,
  options: RequestInit & { skipUnauthorizedEvent?: boolean } = {},
): Promise<T> {
  const { skipUnauthorizedEvent, headers, ...fetchOptions } = options
  const method = (fetchOptions.method ?? (fetchOptions.body ? 'POST' : 'GET')).toUpperCase()
  let csrfToken: string | null = null

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfResponse = await request<{ csrf_token: string }>('/api/auth/csrf', {
      skipUnauthorizedEvent: true,
    })
    csrfToken = csrfResponse.csrf_token
  }

  const requestHeaders = new Headers(headers)
  if (fetchOptions.body) requestHeaders.set('Content-Type', 'application/json')
  if (csrfToken) requestHeaders.set('X-CSRF-Token', csrfToken)

  let response: Response
  try {
    response = await fetch(buildApiUrl(path), {
      credentials: 'include',
      ...fetchOptions,
      method,
      headers: requestHeaders,
    })
  } catch {
    throw new ApiError(
      'Unable to reach the voting server. Please verify the backend is running.',
      0,
    )
  }

  const contentType = response.headers.get('content-type') || ''
  let payload: unknown = null
  if (contentType.includes('application/json')) {
    payload = await response.json().catch(() => null)
  } else {
    const text = await response.text().catch(() => '')
    payload = text || null
  }

  if (!response.ok) {
    const errorMessage =
      typeof payload === 'object' &&
      payload !== null &&
      'error' in payload &&
      typeof (payload as { error: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : typeof payload === 'object' &&
            payload !== null &&
            'message' in payload &&
            typeof (payload as { message: unknown }).message === 'string'
          ? (payload as { message: string }).message
          : `Request failed with status ${response.status}`

    if (response.status === 401 && !skipUnauthorizedEvent) {
      onUnauthorized?.()
    }

    throw new ApiError(errorMessage, response.status, payload)
  }

  return payload as T
}

export const api = {
  health: {
    check: () => request<HealthResponse>('/api/health', { skipUnauthorizedEvent: true }),
  },

  auth: {
    register: (data: {
      full_name: string
      email: string
      password: string
      phone?: string
      verification_details?: string
    }) =>
      request<{ message: string; user: UserPublic }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
        skipUnauthorizedEvent: true,
      }),

    login: (data: { email: string; password: string }) =>
      request<{ message: string; user: UserPublic }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
        skipUnauthorizedEvent: true,
      }),

    logout: () =>
      request<{ message: string }>('/api/auth/logout', {
        method: 'POST',
        skipUnauthorizedEvent: true,
      }),

    me: () =>
      request<{ user: UserPublic }>('/api/auth/me', {
        skipUnauthorizedEvent: true,
      }),

    getAdminSetupStatus: () =>
      request<{
        admin_exists: boolean
        setup_allowed: boolean
        setup_key_configured: boolean
        registration_allowed: boolean
      }>('/api/auth/admin-setup-status', {
        skipUnauthorizedEvent: true,
      }),

    setupInitialAdmin: (data: {
      setup_key: string
      full_name: string
      email: string
      password: string
      confirm_password: string
    }) =>
      request<{ message: string; user: UserPublic }>('/api/auth/admin-setup', {
        method: 'POST',
        body: JSON.stringify(data),
        skipUnauthorizedEvent: true,
      }),

    registerAdmin: (data: {
      full_name: string
      email: string
      password: string
      confirm_password: string
    }) =>
      request<{ message: string; user: UserPublic }>('/api/auth/admin-register', {
        method: 'POST',
        body: JSON.stringify(data),
        skipUnauthorizedEvent: true,
      }),

    requestAdminPasswordReset: (data: { email: string }) =>
      request<{ message: string; reset_token?: string; expires_at?: string }>(
        '/api/auth/admin/request-password-reset',
        {
          method: 'POST',
          body: JSON.stringify(data),
          skipUnauthorizedEvent: true,
        },
      ),

    resetAdminPassword: (data: {
      token: string
      password: string
      confirm_password: string
    }) =>
      request<{ message: string }>('/api/auth/admin/reset-password', {
        method: 'POST',
        body: JSON.stringify(data),
        skipUnauthorizedEvent: true,
      }),
  },

  voter: {
    getProfile: () => request<VoterProfileResponse>('/api/voter/profile'),

    updateProfile: (data: { full_name?: string; phone?: string }) =>
      request<{ message: string; user: UserPublic }>('/api/voter/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    getElections: () => request<{ elections: Election[] }>('/api/voter/elections'),

    getElection: (electionId: number) =>
      request<Election>(`/api/voter/elections/${electionId}`),

    getCandidates: (electionId: number) =>
      request<{ candidates: Candidate[] }>(`/api/voter/elections/${electionId}/candidates`),

    getVotingStatus: (electionId: number) =>
      request<VotingStatus>(`/api/voter/elections/${electionId}/voting-status`),

    castVote: (electionId: number, candidateId: number) =>
      request<CastVoteResponse>(`/api/voter/elections/${electionId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ candidate_id: candidateId }),
      }),

    getNotifications: () =>
      request<{ notifications: VoterNotification[] }>('/api/voter/notifications'),
  },

  results: {
    getPublished: (electionId: number) =>
      request<ElectionResults>(`/api/results/${electionId}`),
  },

  admin: {
    getDashboard: () => request<AdminDashboardStats>('/api/admin/dashboard'),

    changePassword: (data: {
      current_password: string
      new_password: string
      confirm_password: string
    }) =>
      request<{ message: string }>('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    createAdministrator: (data: {
      full_name: string
      email: string
      password: string
      confirm_password: string
    }) =>
      request<{ message: string; user: UserPublic }>('/api/admin/administrators', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    getVoters: () => request<{ voters: AdminVoter[] }>('/api/admin/voters'),

    verifyVoter: (userId: number, status: VerificationStatus) =>
      request<{ message: string; status: VerificationStatus }>(
        `/api/admin/voters/${userId}/verify`,
        {
          method: 'PUT',
          body: JSON.stringify({ status }),
        },
      ),

    getElections: () => request<{ elections: Election[] }>('/api/admin/elections'),

    createElection: (data: {
      title: string
      description: string
      category: ElectionCategory
      start_time: string
      end_time: string
    }) =>
      request<Election>('/api/admin/elections', {
        method: 'POST',
        body: JSON.stringify(data),
      }),

    updateElection: (
      electionId: number,
      data: {
        title?: string
        description?: string
        start_time?: string
        end_time?: string
      },
    ) =>
      request<Election>(`/api/admin/elections/${electionId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    deleteElection: (electionId: number) =>
      request<{ message: string }>(`/api/admin/elections/${electionId}`, {
        method: 'DELETE',
      }),

    addCandidate: (
      electionId: number,
      data: { name: string; description?: string; manifesto?: string },
    ) =>
      request<{ id: number; name: string; election_id: number }>(
        `/api/admin/elections/${electionId}/candidates`,
        {
          method: 'POST',
          body: JSON.stringify(data),
        },
      ),

    updateCandidate: (
      candidateId: number,
      data: { name?: string; description?: string; manifesto?: string },
    ) =>
      request<{ message: string }>(`/api/admin/candidates/${candidateId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),

    deleteCandidate: (candidateId: number) =>
      request<{ message: string }>(`/api/admin/candidates/${candidateId}`, {
        method: 'DELETE',
      }),

    assignEligibility: (electionId: number, voterId: number) =>
      request<{ message: string }>(`/api/admin/elections/${electionId}/eligibility`, {
        method: 'POST',
        body: JSON.stringify({ voter_id: voterId }),
      }),

    getParticipation: (electionId: number) =>
      request<ElectionParticipation>(`/api/admin/elections/${electionId}/participation`),

    publishResults: (electionId: number) =>
      request<{ message: string }>(`/api/admin/elections/${electionId}/publish-results`, {
        method: 'POST',
      }),

    getAuditLogs: () => request<{ audit_logs: AuditLogEntry[] }>('/api/admin/audit-logs'),

    getReportInfo: () => request<{ message: string }>('/api/admin/reports'),

    getReportPdfUrl: (electionId: number) =>
      buildApiUrl(`/api/admin/reports/${electionId}.pdf`),
  },

  auditor: {
    getDashboard: () => request<AuditorDashboardStats>('/api/auditor/dashboard'),

    getElections: () => request<{ elections: Election[] }>('/api/auditor/elections'),

    getElectionResults: (electionId: number) =>
      request<ElectionResults>(`/api/auditor/elections/${electionId}/results`),

    getAuditLogs: () => request<{ audit_logs: AuditLogEntry[] }>('/api/auditor/audit-logs'),
  },
}
