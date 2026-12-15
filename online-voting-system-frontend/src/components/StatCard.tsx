import type { ReactNode } from 'react'

interface StatCardProps {
  label: string
  value: string | number
  icon: ReactNode
  tone?: 'blue' | 'lavender'
  subtext?: string
}

export function StatCard({ label, value, icon, tone = 'blue', subtext }: StatCardProps) {
  const styles =
    tone === 'lavender'
      ? {
          card: 'bg-[#EFEAFF] border-[#E4DCFF]',
          iconWrap: 'bg-[#DFD6FE] text-[#635BFF]',
        }
      : {
          card: 'bg-[#EAF2FF] border-[#DCE9FF]',
          iconWrap: 'bg-[#D7E6FF] text-[#2563EB]',
        }

  return (
    <div
      className={`rounded-2xl border px-5 py-4 shadow-[0_2px_10px_rgba(27,37,89,0.04)] flex items-center gap-4 ${styles.card}`}
    >
      <div
        className={`h-12 w-12 shrink-0 rounded-full flex items-center justify-center ${styles.iconWrap}`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-2xl sm:text-[28px] font-bold leading-tight text-[#1B2559] truncate">
          {value}
        </div>
        <div className="text-sm font-medium text-[#475569] truncate">{label}</div>
        {subtext ? (
          <div className="text-xs text-[#64748B] mt-0.5 truncate">{subtext}</div>
        ) : null}
      </div>
    </div>
  )
}
