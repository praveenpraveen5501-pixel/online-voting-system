import { BarChart3, Calendar, ClipboardList, Home } from 'lucide-react'
import type { NavItem } from '../../components/DashboardLayout'

export const auditorNavItems: NavItem[] = [
  { to: '/auditor', label: 'Dashboard', icon: <Home className="h-[18px] w-[18px]" />, end: true },
  {
    to: '/auditor/elections',
    label: 'Verification & Stats',
    icon: <Calendar className="h-[18px] w-[18px]" />,
  },
  {
    to: '/auditor/audit-logs',
    label: 'Audit Logs',
    icon: <ClipboardList className="h-[18px] w-[18px]" />,
  },
  {
    to: '/auditor/reports',
    label: 'Election Reports',
    icon: <BarChart3 className="h-[18px] w-[18px]" />,
  },
]
