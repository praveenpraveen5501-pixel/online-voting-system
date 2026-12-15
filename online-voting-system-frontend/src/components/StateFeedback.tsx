import { AlertCircle, CheckCircle2, Inbox, Info, RefreshCw } from 'lucide-react'
import type { ReactNode } from 'react'

export function LoadingState({ message = 'Loading...' }: { message?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6ECF5] p-10 flex flex-col items-center justify-center gap-3 shadow-[0_2px_10px_rgba(27,37,89,0.03)]">
      <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#2563EB] border-t-transparent" />
      <p className="text-sm font-medium text-[#64748B]">{message}</p>
    </div>
  )
}

export function ErrorAlert({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3.5 text-sm text-[#991B1B] flex items-start justify-between gap-3"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="h-5 w-5 shrink-0 text-[#DC2626] mt-0.5" />
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white border border-[#FECACA] text-xs font-semibold text-[#991B1B] hover:bg-[#FEE2E2] shrink-0 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      ) : null}
    </div>
  )
}

export function SuccessAlert({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3.5 text-sm text-[#166534] flex items-start gap-2.5"
    >
      <CheckCircle2 className="h-5 w-5 shrink-0 text-[#16A34A] mt-0.5" />
      <span>{message}</span>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string
  description: string
  icon?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E6ECF5] p-10 text-center flex flex-col items-center justify-center shadow-[0_2px_10px_rgba(27,37,89,0.03)]">
      <div className="h-12 w-12 rounded-full bg-[#EAF2FF] text-[#2563EB] flex items-center justify-center mb-3">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <h3 className="text-base font-semibold text-[#1B2559]">{title}</h3>
      <p className="text-sm text-[#64748B] max-w-md mt-1">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function BackendNoteBanner({
  title,
  message,
}: {
  title: string
  message: string
}) {
  return (
    <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3.5 text-sm text-[#1E3A8A] flex items-start gap-2.5">
      <Info className="h-5 w-5 shrink-0 text-[#2563EB] mt-0.5" />
      <div>
        <div className="font-semibold">{title}</div>
        <p className="text-xs sm:text-sm text-[#1E40AF] mt-0.5">{message}</p>
      </div>
    </div>
  )
}
