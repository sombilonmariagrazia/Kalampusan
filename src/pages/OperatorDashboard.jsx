import { useEffect, useState } from 'react'
import OperationsWorkspace from './OperationsWorkspace'
import { apiRequest } from '../services/authApi'
import '../styles/OperatorDashboard.css'
import '../styles/DashboardTypography.css'
import '../styles/OperationsPolish.css'

const operatorSections = [
  { id: 'overview', label: 'Overview', icon: 'fa-chart-pie' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'bookings', label: 'Bookings', icon: 'fa-calendar-check' },
  { id: 'equipment', label: 'Equipment', icon: 'fa-volleyball' },
  { id: 'maintenance', label: 'Maintenance', icon: 'fa-screwdriver-wrench' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'reports', label: 'Reports', icon: 'fa-chart-column' },
  { id: 'profile', label: 'Profile', icon: 'fa-user' },
]

export default function OperatorDashboard({ user, onLogout, preview = false }) {
  const [activeUsers, setActiveUsers] = useState(() => preview ? 12 : null)

  useEffect(() => {
    let cancelled = false
    if (preview) return undefined
    apiRequest('/operator/active-user-count')
      .then(data => { if (!cancelled) setActiveUsers(data?.activeUsers ?? 0) })
      .catch(() => { if (!cancelled) setActiveUsers(null) })
    return () => { cancelled = true }
  }, [preview])

  return <OperationsWorkspace
    role="Operator"
    user={user}
    onLogout={onLogout}
    preview={preview}
    sectionsOverride={operatorSections}
    activeUsers={activeUsers}
  />
}
