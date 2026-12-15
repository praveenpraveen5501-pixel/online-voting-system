import {
  BarChart3,
  Calendar,
  ClipboardList,
  Home,
  Settings,
  UserCheck,
  Users,
} from 'lucide-react'
import type { NavItem } from '../../components/DashboardLayout'

export const adminNavItems: NavItem[] = [
  { to: '/admin', label: 'Dashboard', icon: <Home className="h-[18px] w-[18px]" />, end: true },
  { to: '/admin/elections', label: 'Elections', icon: <Calendar className="h-[18px] w-[18px]" /> },
  { to: '/admin/candidates', label: 'Candidates', icon: <UserCheck className="h-[18px] w-[18px]" /> },
  { to: '/admin/voters', label: 'Voters', icon: <Users className="h-[18px] w-[18px]" /> },
  { to: '/admin/results', label: 'Results & Reports', icon: <BarChart3 className="h-[18px] w-[18px]" /> },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: <ClipboardList className="h-[18px] w-[18px]" /> },
  { to: '/admin/settings', label: 'Settings', icon: <Settings className="h-[18px] w-[18px]" /> },
]
