type BadgeVariant =
  | 'active'
  | 'upcoming'
  | 'completed'
  | 'approved'
  | 'pending'
  | 'rejected'
  | 'published'
  | 'unpublished'
  | 'eligible'
  | 'voted'
  | 'neutral'

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  active: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  approved: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
  voted: 'bg-[#E6F0FF] text-[#1D4ED8] border-[#BFDBFE]',
  published: 'bg-[#E6F0FF] text-[#1D4ED8] border-[#BFDBFE]',
  eligible: 'bg-[#EFEAFF] text-[#5B5CE6] border-[#DDD6FE]',
  upcoming: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  pending: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
  completed: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
  unpublished: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
  neutral: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]',
  rejected: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
}

interface StatusBadgeProps {
  variant: BadgeVariant
  label?: string
}

export function StatusBadge({ variant, label }: StatusBadgeProps) {
  const text = label ?? variant.charAt(0).toUpperCase() + variant.slice(1)
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${BADGE_CLASSES[variant]}`}
    >
      {text}
    </span>
  )
}
