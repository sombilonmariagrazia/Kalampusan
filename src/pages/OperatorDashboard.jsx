import { useEffect, useState } from 'react'
import OperationsWorkspace from './OperationsWorkspace'
import { apiRequest } from '../services/authApi'
import '../styles/OperatorDashboard.css'
import '../styles/DashboardTypography.css'

const operatorSections = [
  { id: 'overview', label: 'Overview', icon: 'fa-chart-pie' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'bookings', label: 'Bookings', icon: 'fa-calendar-check', badge: '3' },
  { id: 'facilities', label: 'Facilities & slots', icon: 'fa-building' },
  { id: 'equipment', label: 'Equipment', icon: 'fa-volleyball' },
  { id: 'maintenance', label: 'Maintenance', icon: 'fa-screwdriver-wrench' },
  { id: 'payments', label: 'Payment review', icon: 'fa-money-check-dollar' },
  { id: 'announcements', label: 'Announcements', icon: 'fa-bullhorn' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'reports', label: 'Reports', icon: 'fa-chart-column' },
  { id: 'profile', label: 'Profile', icon: 'fa-user' },
]

export default function OperatorDashboard({ user, onLogout, preview = false }) {
  const [activeMembers, setActiveMembers] = useState(() => preview ? 36 : null)

  useEffect(() => {
    let cancelled = false
    if (preview) return undefined
    apiRequest('/operator/active-member-count')
      .then(data => { if (!cancelled) setActiveMembers(data?.activeMembers ?? 0) })
      .catch(() => { if (!cancelled) setActiveMembers(null) })
    return () => { cancelled = true }
  }, [preview])

  return <OperationsWorkspace
    role="Operator"
    user={user}
    onLogout={onLogout}
    preview={preview}
    sectionsOverride={operatorSections}
    activeMembers={activeMembers}
  />
}
