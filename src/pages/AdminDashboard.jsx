import { useCallback, useEffect, useState } from 'react'
import { apiRequest, fetchApiAsset } from '../services/authApi'
import DashboardSidebar from '../components/DashboardSidebar'
import ProfilePhotoViewer from '../components/ProfilePhotoViewer'
import FacilityCalendar from '../components/FacilityCalendar'
import Profile from '../components/Profile'
import WorkspaceSearch from '../components/WorkspaceSearch'
import AdminSectionNav from '../components/AdminSectionNav'
import RefreshIconButton from '../components/RefreshIconButton'
import OrganizationsPage from './admin/OrganizationsPage'
import FacilitySchedulingPage from './admin/FacilitySchedulingPage'
import LiveBookingRequestsPage from './admin/LiveBookingRequestsPage'
import AdminMaintenancePage from './admin/AdminMaintenancePage'
import AdminFeedbackPage from './admin/AdminFeedbackPage'
import AdminAnalyticsPage from './admin/AdminAnalyticsPage'
import AdminCommunicationsPage from './admin/AdminCommunicationsPage'
import AdminDashboardContentPage from './admin/AdminDashboardContentPage'
import ModelsPage from './admin/ModelsPage'
import { formatTime12Hour } from '../utils/timeFormat'
import '../styles/Dashboard.css'
import '../styles/AdminDashboard.css'
import '../styles/DashboardTypography.css'
import '../styles/AdminOrganizations.css'
import '../styles/AdminFacilities.css'
import '../styles/AdminLiveBookings.css'
import '../styles/AdminOperators.css'

const navigation = [
  { id: 'overview', label: 'Overview', icon: 'fa-house' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'bookings', label: 'Booking Requests', icon: 'fa-clipboard-list' },
  { id: 'users', label: 'Users', icon: 'fa-users' },
  { id: 'organizations', label: 'Organizations', icon: 'fa-people-group' },
  { id: 'maintenance', label: 'Maintenance Reports', icon: 'fa-screwdriver-wrench' },
  { id: 'feedback', label: 'Feedback Reports', icon: 'fa-comment-dots' },
  { id: 'dashboard-content', label: 'Dashboard Content', icon: 'fa-images' },
  { id: 'analytics', label: 'Analytics', icon: 'fa-chart-column' },
  { id: 'models', label: 'Models', icon: 'fa-diagram-project' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'profile', label: 'Profile', icon: 'fa-user' },
]

const previewUsers = [
  { userId: 'preview-1', fullName: 'Alex Student', email: 'alex.student@example.invalid', accountType: 'Student', programDepartment: 'BSIT', role: 'Member', accountStatus: 'Active' },
  { userId: 'preview-2', fullName: 'Jamie Leader', email: 'jamie.leader@example.invalid', accountType: 'Student', programDepartment: 'BSIT', role: 'Member', accountStatus: 'Active' },
  { userId: 'preview-3', fullName: 'Taylor Operator', email: 'taylor.operator@example.invalid', accountType: 'Operator', programDepartment: 'Gym Operations', role: 'Operator', accountStatus: 'Active' },
  { userId: 'preview-4', fullName: 'Morgan Outsider', email: 'morgan.outsider@example.invalid', accountType: 'Outsider', programDepartment: '', role: 'Member', accountStatus: 'PendingVerification' },
]

const sampleRequests = [
  { id: 'request-1', code: 'RQ-2052', title: 'General Recreation Tryouts', organization: 'Campus Recreation', detail: 'Schedule pending confirmation' },
  { id: 'request-2', code: 'RQ-2051', title: 'Mental Health Month Culminating', organization: 'SASO', detail: 'Oct 29, 2026 · 8:00 AM - 5:00 PM' },
  { id: 'request-3', code: 'RQ-2050', title: 'Cyber Days 2026', organization: 'BSIT Department', detail: 'Nov 15-17, 2026 · 8:00 AM - 6:00 PM' },
]

const confirmedEvents = [
  { time: '1 PM', title: 'P.E. Class Arnis Practice', detail: 'Instructed by Prof. A. Gadayan' },
]

const archiveTabs = ['Pending Requests', 'Approved Slots (42)', 'Rejected Log', 'Cancelled', 'Completed']

const archiveRows = [
  { code: 'RQ-2049', event: 'LHO Badminton Cup Finals', requester: 'Maria Santos', facility: 'Kalampusan Gym', schedule: 'Nov 7, 2026\n2:00 PM-6:00 PM', booking: 'Approved', payment: 'Unpaid\n₱15,000 due' },
  { code: 'RQ-2041', event: 'Org General Assembly', requester: 'John Christian', facility: 'Kalampusan Gym', schedule: 'Nov 19, 2026\n1:00 PM-5:00 PM', booking: 'Approved', payment: 'Not Applicable' },
  { code: 'RQ-1982', event: 'PE Varsity Practice Lineup', requester: 'Prof. J. Tecson', facility: 'Kalampusan Gym', schedule: 'Nov 22, 2026\n8:00 AM-12:00 PM', booking: 'Approved', payment: 'Not Applicable' },
]

const maintenanceReports = [
  { id: 'MR-2026-118', title: 'Broken Basketball Hoop - Court B', reporter: 'Maria Santos', dateSubmitted: 'Nov 22, 2026', category: 'Equipment Damage', location: 'Kalampusan Gymnasium', description: 'The basketball hoop on Court B is damaged and cannot be used for classes or practice. The rim is bent downward, the net is torn, and the backboard shows visible impact marks. This issue was first noticed during morning P.E. and has been flagged for immediate repair to prevent further damage and safety risks.', priority: 'High', status: 'Under Review', report: 'Basketball hoop damaged on Court B', timeline: [{ label: 'Submitted', detail: 'Nov 22, 2026 · 08:42 AM · Maria Santos' }, { label: 'Under Review', detail: 'Nov 22, 2026 · 09:10 AM · Supervisor Admin' }] },
  { id: 'MR-2026-117', title: 'Suggestion: More water dispensers', reporter: 'Mika Santos', dateSubmitted: 'Nov 21, 2026', category: 'Suggestion', location: 'Main Gymnasium', description: 'Please consider adding a water dispenser near the gym entrance for students and staff.', priority: '—', status: 'Reviewed', report: 'Suggestion: More water dispensers', timeline: [{ label: 'Submitted', detail: 'Nov 21, 2026 · 10:15 AM · Mika Santos' }, { label: 'Reviewed', detail: 'Nov 21, 2026 · 11:30 AM · Supervisor Admin' }] },
  { id: 'MR-2026-116', title: 'Scoreboard cable repair', reporter: 'Sam Rivera', dateSubmitted: 'Nov 20, 2026', category: 'Equipment', location: 'Court A', description: 'The scoreboard cable disconnects during use and needs inspection.', priority: 'High', status: 'In Progress', report: 'Scoreboard cable repair needed', timeline: [{ label: 'Submitted', detail: 'Nov 20, 2026 · 01:20 PM · Sam Rivera' }] },
  { id: 'MR-2026-115', title: 'Court lighting inspection', reporter: 'Casey Dela Cruz', dateSubmitted: 'Nov 19, 2026', category: 'Electrical', location: 'Kalampusan Gymnasium', description: 'Several lights above Court B flicker intermittently during evening activities.', priority: 'High', status: 'Pending', report: 'Court lighting inspection requested', timeline: [{ label: 'Submitted', detail: 'Nov 19, 2026 · 04:45 PM · Casey Dela Cruz' }] },
  { id: 'MR-2026-114', title: 'Leaking sink in changing room', reporter: 'Alex Morgan', dateSubmitted: 'Nov 18, 2026', category: 'Plumbing', location: 'West changing room', description: 'The sink faucet continues to leak after being turned off.', priority: 'Medium', status: 'Pending', report: 'Changing room sink is leaking', timeline: [{ label: 'Submitted', detail: 'Nov 18, 2026 · 09:05 AM · Alex Morgan' }] },
]

const scheduledTasks = [
  { label: 'Upcoming', date: 'Nov 5 - Nov 6, 2026', title: 'Gym Floor Waxing Maintenance', assigned: 'Facilities Crew Alpha' },
  { label: 'Upcoming', date: 'Nov 12, 2026', title: 'Aircon general cleaning', assigned: 'In-house electrician' },
  { label: 'Upcoming', date: 'Nov 25, 2026', title: 'Fire safety inspection check', assigned: 'Safety Officer B.' },
  { label: 'Upcoming', date: 'Nov 25, 2026', title: 'Fire safety inspection check', assigned: 'Safety Officer A.' },
]

const initialNotifications = [
  { id: 'notice-1', icon: 'fa-circle-check', tone: 'success', title: 'Booking Approved: College of Technology Assembly Prep', detail: 'The reservation for November 16, 10:00 AM-12:00 PM was successfully verified against schedule limits.', time: '3m ago', unread: true },
  { id: 'notice-2', icon: 'fa-triangle-exclamation', tone: 'warning', title: 'Critical Maintenance Alert: Gym Court B Safety Issue', detail: 'A safety-related Court B report is open. Bookings have been temporarily restricted.', time: '25m ago', unread: true },
  { id: 'notice-3', icon: 'fa-bullhorn', tone: 'info', title: 'General Gymnasium Memoranda Code Updated', detail: 'All student organizations must clean up equipment and report defects before reservation ends.', time: '1d ago', unread: true },
  { id: 'notice-4', icon: 'fa-circle-xmark', tone: 'danger', title: 'Equipment Request Rejected: Table Tennis Equipment', detail: 'Reservation for 6 rackets and 3 balls was declined due to insufficient inventory.', time: '2d ago', unread: false },
  { id: 'notice-5', icon: 'fa-circle-check', tone: 'success', title: 'Scheduled Inspection: Multipurpose Hall Lighting', detail: 'Electrical maintenance team will inspect overhead fixtures on November 22, 1:00 PM-3:00 PM.', time: '3d ago', unread: false },
  { id: 'notice-6', icon: 'fa-circle-exclamation', tone: 'warning', title: 'Schedule Conflict: Basketball Team Practice & IT Department', detail: 'Overlapping requests for Court A between 3:00 PM-5:00 PM require review.', time: '3d ago', unread: false },
]

const pageTitles = {
  calendar: 'Gymnasium Calendar & Slot Blocking',
  bookings: 'Booking Requests & Archives',
  users: 'User Account Management',
  organizations: 'Organizations & Advisers',
  maintenance: 'Maintenance & Facility Issues',
  feedback: 'Feedback Reports',
  'dashboard-content': 'Dashboard Content',
  analytics: 'Reports & Analytics',
  models: 'Database Models',
  notifications: 'Administrative Notifications',
  profile: 'Admin Profile',
}

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U'
}

function formatCount(count) {
  return count >= 1000 ? `${(count / 1000).toFixed(1)}K` : count.toLocaleString()
}

function statusClass(status = '') {
  const value = status.toLowerCase()
  if (value === 'active' || value === 'approved') return 'is-success'
  if (value === 'pending' || value === 'under review' || value === 'pendingverification') return 'is-warning'
  return 'is-neutral'
}

function accountStatusLabel(status = '') {
  return status === 'PendingVerification' ? 'Email verification pending' : status || 'Unknown'
}

function priorityClass(priority = '') {
  return priority === '—' ? 'priority-na' : `priority-${priority.toLowerCase().replace(/\s/g, '-')}`
}

function MetricCard({ label, value, note, tone }) {
  return <article className={`admin-metric-card metric-${tone}`}>
    <span>{label}</span>
    <strong>{value}</strong>
    <small>{note}</small>
  </article>
}

function BookingRequests({ requests, loading = false, error = '', onOpenBookingRequests, onViewRequest, compact = false, preview, query }) {
  const shownRequests = preview ? requests : [...requests]
    .sort((first, second) => new Date(second.dateSubmitted || second.schedule?.scheduleDate || 0) - new Date(first.dateSubmitted || first.schedule?.scheduleDate || 0))
    .filter(request => `${request.bookingTitle} ${request.requester} ${request.organizationDepartment || ''} ${request.bookingFor || ''} ${request.schedule?.facilityName || ''} ${request.bookingStatus}`.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 4)
  return <section className={`admin-card admin-bookings-card ${compact ? 'is-compact' : ''}`}>
    <header className="admin-card-heading">
      <div>
        <h2>Recent Booking Requests</h2>
        <p>{preview ? 'Example requests · preview only' : 'Live requests · organization and department requests first'}</p>
      </div>
      <button className="admin-link-button" onClick={onOpenBookingRequests}>View All</button>
    </header>
    <div className="admin-request-list">
      {error ? <p className="admin-empty-message" role="alert">{error}</p> : loading ? <p className="admin-empty-message">Loading requests…</p> : shownRequests.length ? shownRequests.map(request => (
        <article className="admin-request-row" key={request.id ?? request.bookingId ?? `${request.bookingTitle}-${request.schedule?.scheduleDate}`}>
          <div className="admin-request-details">
            <div className="admin-request-title"><strong>{preview ? request.title : request.bookingTitle}</strong></div>
            {preview ? <span>{request.organization} <i /> {request.detail}</span> : <>
              <span className="admin-request-meta">{request.requester} · {request.organizationDepartment || request.bookingFor} · {request.schedule?.facilityName} ·</span>
              <div className="admin-request-date-row">
                <time dateTime={request.schedule?.scheduleDate}>{request.schedule?.scheduleDate}</time>
                {['Confirmed', 'Cancelled'].includes(request.bookingStatus)
                  ? <span className={`admin-status ${request.bookingStatus === 'Confirmed' ? 'is-success' : 'is-danger'}`}>{request.bookingStatus}</span>
                  : <span className="admin-request-status">{request.bookingStatus}</span>}
              </div>
            </>}
          </div>
          <button type="button" className="admin-review-button" onClick={() => onViewRequest(request)}>View</button>
        </article>
      )) : <p className="admin-empty-message is-empty-state">{query ? 'No requests match your search.' : 'No booking requests yet.'}</p>}
    </div>
  </section>
}

function RecentAuditActivity({ preview, onViewAll }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(!preview)

  useEffect(() => {
    if (preview) {
      setItems([])
      setLoading(false)
      return undefined
    }
    let active = true
    setLoading(true)
    apiRequest('/admin/audit-logs')
      .then(rows => { if (active) setItems(Array.isArray(rows) ? rows.slice(0, 2) : []) })
      .catch(() => { if (active) setItems([]) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [preview])

  return <section className="admin-card admin-audit-preview-card">
    <header className="admin-card-heading">
      <div><h2>Recent audit activity</h2><p>Latest actions recorded in the audit log</p></div>
      <button type="button" className="admin-link-button" onClick={onViewAll}>View all</button>
    </header>
    <div className="admin-audit-preview-list">
      {loading ? <p className="admin-empty-message">Loading recent activity…</p> : items.length ? items.map(item => <article key={item.logId}>
        <div><strong>{item.actionType || 'Activity recorded'}</strong><small>{item.userName || 'System'}{item.entityName ? ` · ${item.entityName}${item.recordId ? ` #${item.recordId}` : ''}` : ''}</small><p>{item.actionDescription || 'An administrative action was recorded.'}</p></div>
        <time dateTime={item.actionDate}>{new Date(item.actionDate).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</time>
      </article>) : <p className="admin-empty-message is-empty-state">No recent audit activity is available.</p>}
    </div>
  </section>
}

function UsersSection({ users, loading, error, query, onNotice, onRefresh, onToggleAccountStatus, preview }) {
  const [photoUrls, setPhotoUrls] = useState({})
  const [filter, setFilter] = useState('All Accounts')
  const [showOperatorForm, setShowOperatorForm] = useState(false)
  const [accountToConfirm, setAccountToConfirm] = useState(null)
  const [updatingAccount, setUpdatingAccount] = useState(false)
  const [operatorForm, setOperatorForm] = useState({ fullName: '', email: '', programDepartment: '' })
  const [operatorFormError, setOperatorFormError] = useState('')
  const [operatorFormNotice, setOperatorFormNotice] = useState('')
  const [creatingOperator, setCreatingOperator] = useState(false)
  const filters = ['All Accounts', 'Students', 'Faculty', 'Admin', 'Operators', 'Outsider']
  const students = users.filter(account => account.accountType?.toLowerCase() === 'student').length
  const faculty = users.filter(account => ['facultystaff', 'faculty / staff', 'faculty'].includes(account.accountType?.toLowerCase())).length
  const otherAccounts = Math.max(0, users.length - students - faculty)
  const filteredUsers = users.filter(account => {
    const matchesQuery = `${account.fullName} ${account.email} ${account.accountType} ${account.role} ${account.programDepartment}`.toLowerCase().includes(query.toLowerCase())
    const type = account.accountType?.toLowerCase()
    const role = account.role?.toLowerCase()
    const matchesFilter = filter === 'All Accounts'
      || (filter === 'Students' && type === 'student')
      || (filter === 'Faculty' && ['facultystaff', 'faculty / staff', 'faculty'].includes(type))
      || (filter === 'Admin' && role === 'admin')
      || (filter === 'Operators' && role === 'operator')
      || (filter === 'Outsider' && type === 'outsider')
    return matchesQuery && matchesFilter
  })

  useEffect(() => {
    if (preview) return undefined
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') onRefresh()
    }
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    window.addEventListener('kalampusan:profile-photo', refreshWhenVisible)
    return () => {
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      window.removeEventListener('kalampusan:profile-photo', refreshWhenVisible)
    }
  }, [preview, onRefresh])

  useEffect(() => {
    if (preview) return undefined
    let active = true
    const loaded = []
    Promise.all(users.filter(account => account.hasProfilePhoto).map(async account => {
      try {
        const url = await fetchApiAsset(`/admin/users/${account.userId}/profile-photo`)
        loaded.push(url)
        return [account.userId, url]
      } catch { return [account.userId, ''] }
    })).then(entries => {
      if (active) setPhotoUrls(Object.fromEntries(entries.filter(([, url]) => url)))
      else loaded.forEach(url => URL.revokeObjectURL(url))
    })
    return () => { active = false; loaded.forEach(url => URL.revokeObjectURL(url)) }
  }, [users, preview])

  const createOperator = async event => {
    event.preventDefault()
    setOperatorFormError('')
    setOperatorFormNotice('')
    setCreatingOperator(true)
    try {
      const result = await apiRequest('/admin/operators', { method: 'POST', body: operatorForm })
      setOperatorFormNotice(result.message || 'Operator account created.')
      setOperatorForm({ fullName: '', email: '', programDepartment: '' })
      await onRefresh()
      onNotice('Operator created. Ask them to use Forgot Password on the shared login page with their email to set a private password.')
    } catch (problem) {
      setOperatorFormError(problem.message || 'Could not create the Operator account.')
    } finally {
      setCreatingOperator(false)
    }
  }

  const confirmAccountStatus = async event => {
    event.preventDefault()
    if (!accountToConfirm || updatingAccount) return
    setUpdatingAccount(true)
    const updated = await onToggleAccountStatus(accountToConfirm)
    setUpdatingAccount(false)
    if (updated) setAccountToConfirm(null)
  }

  return <>
    <AdminSectionNav label="Users page sections" items={[{ id: 'admin-user-summary', label: 'Summary' }, { id: 'admin-user-accounts', label: 'User accounts' }]} />
    <section className="admin-user-metrics" id="admin-user-summary">
      <MetricCard label="Total Accounts" value={loading ? '…' : error ? '—' : `${users.length.toLocaleString()} Accounts`} note="Active and inactive accounts" tone="dark" />
      <MetricCard label="Student Accounts" value={loading ? '…' : error ? '—' : `${students.toLocaleString()} Students`} note="Registered students" tone="green" />
      <MetricCard label="Faculty & Staff" value={loading ? '…' : error ? '—' : `${faculty.toLocaleString()} Staff`} note="Campus faculty and staff" tone="blue" />
      <MetricCard label="Other Account Types" value={loading ? '…' : error ? '—' : `${otherAccounts.toLocaleString()} Other accounts`} note="Admins, operators and outsiders" tone="gold" />
    </section>
    <section className="admin-card admin-table-card admin-users-card" id="admin-user-accounts">
      <div className="admin-user-toolbar">
        <div className="admin-user-filters">{filters.map(item => <button key={item} className={filter === item ? 'is-active' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div>
        <div className="admin-user-toolbar-actions">
          <RefreshIconButton label="Refresh users" disabled={preview || loading} onClick={onRefresh} />
          <button className="admin-primary-button" disabled={preview} onClick={() => { if (preview) return onNotice('Preview only. Operator accounts can be created from the live Admin workspace.'); setShowOperatorForm(true); setOperatorFormError(''); setOperatorFormNotice('') }}>{preview ? 'Preview only' : '＋ Add Operator'}</button>
        </div>
      </div>
      {error ? <p className="admin-empty-message" role="alert">{error}</p> : loading ? <p className="admin-empty-message">Loading users…</p> : filteredUsers.length ? <div className="admin-table-scroll">
        <table className="admin-users-table">
          <thead><tr><th>User Name</th><th>Email Address</th><th>Account Type</th><th>Access Role</th><th>Department / Affiliation</th><th>Status</th><th>Date Joined</th><th>Actions</th></tr></thead>
          <tbody>{filteredUsers.map(account => <tr key={account.userId}>
            <td><span className="admin-user-cell">{photoUrls[account.userId] ? <ProfilePhotoViewer src={photoUrls[account.userId]} alt={`${account.fullName}'s profile photo`} className="admin-user-avatar admin-user-avatar-photo" /> : <span className="admin-user-avatar">{initials(account.fullName)}</span>}<strong>{account.fullName}</strong></span></td>
            <td>{account.email}</td>
            <td><span className={`admin-type-badge type-${account.accountType?.toLowerCase().replace(/[^a-z]+/g, '-')}`}>{account.accountType === 'FacultyStaff' ? 'Faculty / Staff' : account.accountType}</span></td>
            <td><span className="admin-role-badge">{account.role}</span></td>
            <td>{account.programDepartment || '—'}</td>
            <td><span className={`admin-status ${statusClass(account.accountStatus)}`}>{accountStatusLabel(account.accountStatus)}</span></td>
            <td>{account.createdAtUtc?.slice(0, 10) || '—'}</td>
            <td><span className="admin-row-actions">{account.role !== 'Admin' && account.accountStatus !== 'PendingVerification' && <button aria-label={`${account.accountStatus === 'Suspended' ? 'Reactivate' : 'Suspend'} ${account.fullName}`} title={account.accountStatus === 'Suspended' ? 'Reactivate account' : 'Suspend account'} onClick={() => setAccountToConfirm(account)}><Icon name={account.accountStatus === 'Suspended' ? 'fa-user-check' : 'fa-ban'} /></button>}</span></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="admin-empty-message is-empty-state">No users match this filter.</p>}
    </section>
    {accountToConfirm && <div className="admin-operator-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !updatingAccount) setAccountToConfirm(null) }}>
      <section className="admin-operator-modal" role="dialog" aria-modal="true" aria-labelledby="admin-account-status-title">
        <header><div><p>ACCOUNT ACCESS</p><h2 id="admin-account-status-title">{accountToConfirm.accountStatus === 'Suspended' ? 'Reactivate account?' : 'Suspend account?'}</h2><span>{accountToConfirm.fullName} · {accountToConfirm.email}</span></div><button type="button" aria-label="Close" onClick={() => setAccountToConfirm(null)} disabled={updatingAccount}>×</button></header>
        <form onSubmit={confirmAccountStatus}>
          <p className="admin-operator-modal-note">{accountToConfirm.accountStatus === 'Suspended' ? 'This restores the account’s access to the portal.' : 'This prevents the account from signing in. You can reactivate it later.'}</p>
          <footer><button type="button" className="admin-operator-cancel" onClick={() => setAccountToConfirm(null)} disabled={updatingAccount}>Cancel</button><button type="submit" className={accountToConfirm.accountStatus === 'Suspended' ? 'admin-primary-button' : 'admin-primary-button admin-confirm-danger'} disabled={updatingAccount}>{updatingAccount ? 'Updating…' : accountToConfirm.accountStatus === 'Suspended' ? 'Reactivate account' : 'Suspend account'}</button></footer>
        </form>
      </section>
    </div>}
    {showOperatorForm && <div className="admin-operator-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !creatingOperator) setShowOperatorForm(false) }}>
      <section className="admin-operator-modal" role="dialog" aria-modal="true" aria-labelledby="admin-operator-title">
        <header><div><p>ROLE-BASED ACCESS</p><h2 id="admin-operator-title">Create Operator account</h2><span>This account will use the same login page and open the Operator workspace.</span></div><button type="button" aria-label="Close" onClick={() => setShowOperatorForm(false)} disabled={creatingOperator}>×</button></header>
        <form onSubmit={createOperator}>
          <label>Full name<input required maxLength={100} value={operatorForm.fullName} onChange={event => setOperatorForm(current => ({ ...current, fullName: event.target.value }))} placeholder="Operator name" disabled={creatingOperator} /></label>
          <label>Email address<input required type="email" maxLength={254} value={operatorForm.email} onChange={event => setOperatorForm(current => ({ ...current, email: event.target.value }))} placeholder="operator@school.edu" disabled={creatingOperator} /></label>
          <label>Department / Office<input required maxLength={150} value={operatorForm.programDepartment} onChange={event => setOperatorForm(current => ({ ...current, programDepartment: event.target.value }))} placeholder="Gym Operations" disabled={creatingOperator} /></label>
          <p className="admin-operator-modal-note">The account type and access role will both be Operator. For security, no password is shown or shared. The operator sets their own password with <strong>Forgot Password</strong> on the login page.</p>
          {operatorFormNotice && <p className="admin-operator-form-message is-success" role="status">{operatorFormNotice}</p>}
          {operatorFormError && <p className="admin-operator-form-message is-error" role="alert">{operatorFormError}</p>}
          <footer><button type="button" className="admin-operator-cancel" onClick={() => setShowOperatorForm(false)} disabled={creatingOperator}>Cancel</button><button type="submit" className="admin-primary-button" disabled={creatingOperator}>{creatingOperator ? 'Creating…' : 'Create Operator'}</button></footer>
        </form>
      </section>
    </div>}
  </>
}

function CalendarSection({ preview }) {
  const [month, setMonth] = useState(() => {
    const date = new Date()
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })
  const [selectedDate, setSelectedDate] = useState(() => {
    const date = new Date()
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  })
  const [events, setEvents] = useState(() => preview ? [
    { date: '2026-11-02', label: 'Gymnasium Repairs', type: 'blocked' },
    { date: '2026-11-04', label: 'Recreation Cup', type: 'booked' },
    { date: '2026-11-08', label: 'Upper Gym Maintenance', type: 'blocked' },
    { date: '2026-11-16', label: 'PE Varsity Practice', type: 'booked' },
  ] : [])
  const [calendarLoading, setCalendarLoading] = useState(!preview)
  const [calendarError, setCalendarError] = useState('')
  const [calendarRevision, setCalendarRevision] = useState(0)
  const [blockDate, setBlockDate] = useState('')
  const [scheduleSettingsOpen, setScheduleSettingsOpen] = useState(false)
  useEffect(() => {
    if (preview) {
      setCalendarLoading(false)
      return undefined
    }
    let active = true
    const loadCalendar = async () => {
      setCalendarLoading(true)
      setCalendarError('')
      try {
        const [bookings, facilities] = await Promise.all([
          apiRequest('/operator/bookings?includeCompleted=true'),
          apiRequest('/operator/facilities'),
        ])
        const facilityBlocks = await Promise.all((Array.isArray(facilities) ? facilities : []).map(async facility => {
          const rows = await apiRequest(`/operator/facilities/${facility.facilityId}/blocks`)
          return (Array.isArray(rows) ? rows : []).map(block => ({
            date: String(block.scheduledStartAt || '').slice(0, 10),
            label: block.publicReason || 'Blocked time',
            detail: block.publicDescription,
            type: 'blocked',
          }))
        }))
        const bookingEvents = (Array.isArray(bookings) ? bookings : []).flatMap(booking => {
          if (!['Submitted', 'UnderReview', 'NeedsCorrection', 'Approved', 'AwaitingDeposit', 'Confirmed', 'Ready', 'Completed'].includes(booking.bookingStatus)) return []
          return (booking.schedules || []).map(schedule => ({
            date: String(schedule.scheduleDate || '').slice(0, 10),
            label: booking.bookingTitle || 'Gym booking',
            detail: `${schedule.facilityName || 'Gym'} · ${formatTime12Hour(schedule.startTime)}–${formatTime12Hour(schedule.endTime)}`,
            type: booking.bookingStatus === 'Completed' ? 'completed' : ['Submitted', 'UnderReview', 'NeedsCorrection'].includes(booking.bookingStatus) ? 'pending' : 'booked',
            blocksDate: ['Submitted', 'UnderReview', 'NeedsCorrection', 'Approved', 'AwaitingDeposit', 'Confirmed', 'Ready'].includes(booking.bookingStatus),
          }))
        })
        if (active) setEvents([...bookingEvents, ...facilityBlocks.flat()])
      } catch (error) {
        if (active) setCalendarError(error.message || 'Could not load the live calendar.')
      } finally {
        if (active) setCalendarLoading(false)
      }
    }
    loadCalendar()
    return () => { active = false }
  }, [preview, calendarRevision])

  const shiftMonth = amount => {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + amount, 1)
    setMonth(nextMonth)
    setSelectedDate(`${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`)
  }
  const goToToday = () => { const now = new Date(); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSelectedDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`) }

  return <div className="admin-calendar-page">
    <FacilityCalendar month={month} onShiftMonth={shiftMonth} onToday={goToToday} events={events} selectedDate={selectedDate} onSelectDate={setSelectedDate} openOnDateSelect={!preview} onBlockDate={preview ? undefined : date => { setSelectedDate(date); setBlockDate(date) }} label="Administrator gym calendar" legend={<><span><i />Booked</span><span><i className="legend-pending" />Pending</span><span><i className="legend-blocked" />Blocked slot</span></>}>
      <p className="admin-section-note">{calendarLoading ? 'Loading bookings and active blocks…' : calendarError || (preview ? 'Select a date with a booking or block to view its schedule details.' : 'Select any date to view its schedule or block time.')}</p>
    </FacilityCalendar>
    {calendarError && <p className="admin-organization-message is-error" role="alert">{calendarError}</p>}
    <details className="admin-card admin-calendar-setup" open={scheduleSettingsOpen || Boolean(blockDate)} onToggle={event => { if (!blockDate) setScheduleSettingsOpen(event.currentTarget.open) }}>
      <summary><span><strong>KALAMPUSAN Gym hours & schedule blocks</strong><small>Set weekly opening hours or block time for maintenance and events.</small></span><i className="fa-solid fa-chevron-down" aria-hidden="true" /></summary>
      <FacilitySchedulingPage embedded initialBlockDate={blockDate || selectedDate} onScheduleChange={() => setCalendarRevision(value => value + 1)} hideBlockForm={!preview} blockFormOpen={Boolean(blockDate)} onBlockFormClose={() => { setBlockDate(''); setScheduleSettingsOpen(false) }} />
    </details>
  </div>
}

function BookingReviewDetails({ booking, onBack, onDecision }) {
  const isPending = booking.booking === 'Pending'

  return <section className="admin-report-details-page">
    <button className="admin-back-link" onClick={onBack}><Icon name="fa-arrow-left" /> Back to Booking Requests</button>
    <div className="admin-report-title-row">
      <div><h2>{booking.event}</h2><p>Booking request #{booking.code} · {booking.facility}</p></div>
      <span className={`admin-status ${statusClass(booking.booking)}`}>{booking.booking}</span>
    </div>
    <section className="admin-card admin-report-info-card">
      <div className="admin-report-info-heading"><h3>Booking Application Details</h3></div>
      <dl className="admin-report-fields">
        <dt>Request ID</dt><dd>{booking.code}</dd>
        <dt>Applicant / Organization</dt><dd>{booking.requester}</dd>
        <dt>Event / Purpose</dt><dd>{booking.event}</dd>
        <dt>Facility</dt><dd>{booking.facility}</dd>
        <dt>Requested Schedule</dt><dd>{booking.schedule}</dd>
        <dt>Payment</dt><dd>{booking.payment}</dd>
      </dl>
    </section>
    {isPending ? <section className="admin-card admin-booking-review-actions">
      <p>Review the application details and choose whether to approve or reject this request.</p>
      <p className="admin-form-notice">Decisions are kept for this session only; the booking API is not connected.</p>
      <div>
        <button type="button" className="admin-reject-button" onClick={() => onDecision('Rejected')}>Reject Request</button>
        <button type="button" className="admin-approve-button" onClick={() => onDecision('Approved')}>Approve Request</button>
      </div>
    </section> : <p className="admin-section-note">This request has already been {booking.booking.toLowerCase()}.</p>}
  </section>
}

function BookingArchive({ query, onNotice, selectedRequestCode }) {
  const [activeTab, setActiveTab] = useState('Pending Requests')
  const [paymentFilter, setPaymentFilter] = useState('All payment statuses')
  const [requestDecisions, setRequestDecisions] = useState({})
  const [selectedBooking, setSelectedBooking] = useState(() => {
    const request = sampleRequests.find(item => item.code === selectedRequestCode)
    return request ? {
      code: request.code,
      event: request.title,
      requester: request.organization,
      facility: 'Kalampusan Gym',
      schedule: request.detail,
      booking: 'Pending',
      payment: 'Not Applicable',
      requestId: request.id,
    } : null
  })
  const pendingRequests = sampleRequests.map(request => ({
    code: request.code,
    event: request.title,
    requester: request.organization,
    facility: 'Kalampusan Gym',
    schedule: request.detail,
    booking: requestDecisions[request.code] || 'Pending',
    payment: 'Not Applicable',
    requestId: request.id,
  }))
  const records = activeTab === 'Pending Requests'
    ? pendingRequests.filter(row => row.booking === 'Pending')
    : activeTab.startsWith('Approved')
      ? [...archiveRows, ...pendingRequests.filter(row => row.booking === 'Approved')]
      : activeTab.startsWith('Rejected')
        ? [...archiveRows.slice(0, 2).map(row => ({ ...row, booking: 'Rejected' })), ...pendingRequests.filter(row => row.booking === 'Rejected')]
        : archiveRows.slice(0, 2).map(row => ({ ...row, booking: activeTab }))
  const filteredRecords = records.filter(row => {
    const matchesSearch = `${row.code} ${row.event} ${row.requester} ${row.facility} ${row.schedule}`.toLowerCase().includes(query.toLowerCase())
    const payment = row.payment.toLowerCase()
    const matchesPayment = paymentFilter === 'All payment statuses'
      || (paymentFilter === 'Unpaid' && payment.includes('unpaid'))
      || (paymentFilter === 'Paid' && payment.includes('paid') && !payment.includes('unpaid'))
      || (paymentFilter === 'Not Applicable' && payment.includes('not applicable'))
    return matchesSearch && matchesPayment
  })

  const decideBooking = decision => {
    if (!selectedBooking?.requestId) return
    setRequestDecisions(current => ({ ...current, [selectedBooking.code]: decision }))
    setSelectedBooking(null)
    setActiveTab(decision === 'Approved' ? archiveTabs[1] : archiveTabs[2])
    onNotice(`${selectedBooking.code} was ${decision.toLowerCase()} for this session only; it was not saved to the server.`)
  }

  if (selectedBooking) {
    return <BookingReviewDetails
      booking={selectedBooking}
      onBack={() => setSelectedBooking(null)}
      onDecision={decideBooking}
    />
  }

  return <section className="admin-booking-archive">
    <div className="admin-booking-toolbar">
      <div className="admin-booking-tabs">{archiveTabs.map(tab => <button key={tab} className={activeTab === tab ? 'is-active' : ''} onClick={() => setActiveTab(tab)}>{tab}</button>)}</div>
      <label className="admin-payment-filter"><Icon name="fa-filter" /><select value={paymentFilter} onChange={event => setPaymentFilter(event.target.value)}><option>All payment statuses</option><option>Unpaid</option><option>Not Applicable</option><option>Paid</option></select></label>
    </div>
    <div className="admin-card admin-archive-table-card">
      {filteredRecords.length ? <div className="admin-table-scroll">
        <table className="admin-archive-table">
          <thead><tr><th>ID Code</th><th>Event / purpose</th><th>Requester</th><th>Facility</th><th>Schedule</th><th>Booking</th><th>Payment</th><th>Actions</th></tr></thead>
          <tbody>{filteredRecords.map(row => <tr key={row.code}>
            <td>{row.code}</td><td><strong>{row.event}</strong></td><td>{row.requester}</td><td>{row.facility}</td>
            <td className="archive-schedule">{row.schedule}</td><td>{row.booking}</td>
            <td className={row.payment.toLowerCase().includes('unpaid') ? 'payment-unpaid' : ''}>{row.payment}</td>
            <td><button className="admin-review-button" onClick={() => setSelectedBooking(row)}>Review</button></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="admin-empty-message is-empty-state">No booking requests match these filters.</p>}
    </div>
    <div className="admin-table-pagination"><span>{filteredRecords.length ? `Showing 1-${filteredRecords.length}` : 'Showing 0'} of {activeTab.startsWith('Approved') ? '42' : filteredRecords.length} booking requests</span><div><button aria-label="Previous page" disabled>‹</button><button aria-label="Next page" disabled>›</button></div></div>
    <p className="admin-section-note">Example booking records · Booking API not connected. Payment filters: Unpaid · Not Applicable.</p>
  </section>
}

const maintenanceStaff = [
  'Facilities Crew Alpha',
  'Facilities Crew Bravo',
  'Marco Dela Cruz — Maintenance Technician',
  'Ramon Garcia — Equipment Technician',
  'Safety Officer A',
]

function MaintenanceSection({ reports, query, onView, onAssign, onNotice }) {
  const visibleReports = reports.filter(report => `${report.reporter} ${report.report} ${report.title} ${report.category} ${report.priority} ${report.status}`.toLowerCase().includes(query.toLowerCase()))

  return <div className="admin-maintenance-layout">
    <section className="admin-card admin-maintenance-table-card">
      <header className="admin-card-heading"><div><h2>Feedback & Facility Issues</h2><p>Example reports · Maintenance API not connected</p></div></header>
      <div className="admin-table-scroll">
        <table className="admin-maintenance-table">
          <thead><tr><th>Reporter</th><th>Report / Feedback</th><th>Category</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{visibleReports.map(report => <tr key={report.id}>
            <td>{report.reporter}</td><td title={report.title}>{report.title}</td><td>{report.category}</td>
            <td><span className={`priority-badge ${priorityClass(report.priority)}`}>{report.priority}</span></td>
            <td>{report.status}</td><td><div className="admin-maintenance-actions">
              <button className="admin-review-button" onClick={() => onView(report)}>View</button>
              <button className="admin-assign-button" onClick={() => onAssign(report)}>Assign</button>
            </div></td>
          </tr>)}</tbody>
        </table>
        {!visibleReports.length && <p className="admin-empty-message is-empty-state">No reports match your search.</p>}
      </div>
    </section>
    <aside className="admin-scheduled-tasks">
      <h2>Scheduled Tasks</h2>
      {scheduledTasks.map((task, index) => <article className="admin-task-card" key={`${task.title}-${index}`}>
        <span>{task.label}</span><small>{task.date}</small><strong>{task.title}</strong><small>Assigned: {task.assigned}</small>
      </article>)}
      <button className="admin-primary-button" onClick={() => onNotice('Maintenance task creation is not connected yet.')}>Create Maintenance Task</button>
    </aside>
  </div>
}

function MaintenanceReportDetails({ report, assignment, onBack, onAssign }) {
  const timeline = assignment
    ? [...report.timeline, { label: 'Assigned to Tech', detail: `${assignment.assignedAt} · ${assignment.staff}${assignment.note ? ` — ${assignment.note}` : ''}` }]
    : report.timeline

  return <section className="admin-report-details-page">
    <button className="admin-back-link" onClick={onBack}><Icon name="fa-arrow-left" /> Back to Reports</button>
    <div className="admin-report-title-row">
      <div><h2>{report.title}</h2><p>Maintenance report #{report.id} · {report.location} · Argao Campus</p></div>
      <div className="admin-report-badges"><span className={`priority-badge ${priorityClass(report.priority)}`}>{report.priority} Priority</span><span className={`admin-status ${statusClass(report.status)}`}>{report.status}</span></div>
    </div>
    <section className="admin-card admin-report-info-card">
      <div className="admin-report-info-heading"><h3>Report Details</h3><button className="admin-primary-button" onClick={() => onAssign(report)}><Icon name="fa-user-plus" /> Assign Staff</button></div>
      <dl className="admin-report-fields">
        <dt>Reported By</dt><dd>{report.reporter}</dd>
        <dt>Date Submitted</dt><dd>{report.dateSubmitted}</dd>
        <dt>Category</dt><dd>{report.category}</dd>
        <dt>Location</dt><dd>{report.location}</dd>
        <dt>Description</dt><dd>{report.description}</dd>
        {assignment && <><dt>Assigned To</dt><dd>{assignment.staff}</dd></>}
      </dl>
    </section>
    <div className="admin-report-lower-grid">
      <section className="admin-card admin-report-photos-card">
        <h3>Attached Photos</h3>
        <div className="admin-report-photos">
          <div className="admin-report-photo photo-hoop-one"><Icon name="fa-image" /><span>Attachment preview 1</span></div>
          <div className="admin-report-photo photo-hoop-two"><Icon name="fa-image" /><span>Attachment preview 2</span></div>
        </div>
        <p>Photo previews are illustrative until report attachments are connected.</p>
      </section>
      <section className="admin-card admin-report-timeline-card">
        <h3>Activity Timeline</h3>
        <ol className="admin-report-timeline">{timeline.map((item, index) => <li key={`${item.label}-${index}`}><span className={`timeline-marker ${index === 1 ? 'marker-warning' : ''}`} /><div><strong>{item.label}</strong><small>{item.detail}</small></div></li>)}</ol>
      </section>
    </div>
  </section>
}

function AssignmentModal({ report, currentStaff, onClose, onSubmit }) {
  const [staff, setStaff] = useState(currentStaff || '')
  const [note, setNote] = useState('')

  const submit = event => {
    event.preventDefault()
    onSubmit(staff, note)
  }

  return <div className="admin-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <form className="admin-assignment-modal" role="dialog" aria-modal="true" aria-labelledby="admin-assign-title" onSubmit={submit}>
      <button type="button" className="admin-modal-close" aria-label="Close assignment dialog" onClick={onClose}><Icon name="fa-xmark" /></button>
      <span className="admin-modal-icon"><Icon name="fa-user-gear" /></span>
      <h2 id="admin-assign-title">Assign Maintenance Staff</h2>
      <p>Choose a staff member to inspect and maintain the reported issue.</p>
      <div className="admin-assignment-report"><small>REPORT</small><strong>{report.title}</strong><span>{report.id} · {report.location}</span></div>
      <label className="admin-field">Maintenance Staff<select value={staff} onChange={event => setStaff(event.target.value)} required><option value="" disabled>Select staff member</option>{maintenanceStaff.map(member => <option key={member}>{member}</option>)}</select></label>
      <label className="admin-field">Assignment Note <textarea value={note} onChange={event => setNote(event.target.value)} placeholder="Add instructions for the assigned staff member" rows="3" /></label>
      <div className="admin-modal-actions"><button type="button" className="admin-cancel-button" onClick={onClose}>Cancel</button><button type="submit" className="admin-primary-button">Assign Staff</button></div>
      <small className="admin-modal-footnote">Assignment is stored only for this session; the maintenance API is not connected.</small>
    </form>
  </div>
}

function AnalyticsSection({ onNotice }) {
  const [dateRange, setDateRange] = useState('This Month')
  const ranges = ['This Week', 'This Month', 'This Semester', 'Custom Range']
  const months = [['Jun', 30], ['Jul', 42], ['Aug', 20], ['Sep', 54], ['Oct', 66], ['Nov', 82]]
  const topSlots = [
    ['#1', '1:00 PM - 5:00 PM (Saturdays)', '14 Bookings/mo', 'Org Intramurals & Training'],
    ['#2', '8:00 AM - 12:00 PM (Saturdays)', '12 Bookings/mo', 'Student Board & General Assembly'],
    ['#3', '3:00 PM - 6:00 PM (Wednesdays)', '10 Bookings/mo', 'Badminton / Volleyball Practices'],
    ['#4', '1:00 PM - 3:00 PM (Tuesdays)', '8 Bookings/mo', 'Regular P.E. Classes'],
    ['#5', '7:00 AM - 10:00 AM (Fridays)', '6 Bookings/mo', 'Varsity Sports Conditioning'],
  ]

  return <div className="admin-analytics-page">
    <div className="admin-report-toolbar">
      <div className="admin-date-ranges">{ranges.map(range => <button key={range} className={dateRange === range ? 'is-active' : ''} onClick={() => setDateRange(range)}>{range}</button>)}</div>
      <button className="admin-outline-button" onClick={() => onNotice('Report export is not connected yet.') }><Icon name="fa-download" /> Export Report</button>
    </div>
    <section className="admin-analytics-metrics">
      <MetricCard label="Total Bookings" value="156 Slots" note="+14% vs last month" tone="green" />
      <MetricCard label="Approval Rate" value="88.5%" note="9% Rejected / 2.5% Pending" tone="blue" />
      <MetricCard label="Avg. Bookings / Week" value="12.4 Events" note="Saturdays most booked" tone="gold" />
      <MetricCard label="Most Active Organization" value="BSIT Org" note="24 approved matches" tone="dark" />
    </section>
    <div className="admin-analytics-charts">
      <section className="admin-card admin-monthly-chart">
        <header className="admin-card-heading"><div><h2>Bookings per Month (2026)</h2><p>Sample data · {dateRange}</p></div></header>
        <div className="admin-month-bars">{months.map(([label, value]) => <div key={label}><span>{value}</span><i style={{ height: `${value}%` }} /><small>{label}</small></div>)}</div>
      </section>
      <section className="admin-card admin-category-chart">
        <header className="admin-card-heading"><div><h2>Bookings by Category</h2></div></header>
        <div className="admin-category-content"><div className="admin-donut-chart" /><ul><li><i />Intramurals & Orgs&nbsp; 55%</li><li><i />P.E. Classes&nbsp; 30%</li><li><i />Varsity Sports&nbsp; 15%</li></ul></div>
      </section>
    </div>
    <section className="admin-card admin-top-slots-card">
      <header className="admin-card-heading"><div><h2>Top 5 Most-Booked Time Slots</h2></div></header>
      <div className="admin-table-scroll"><table className="admin-top-slots-table"><thead><tr><th>Rank</th><th>Time Slot</th><th>Weekly Frequency</th><th>Typical Activity Type</th></tr></thead><tbody>{topSlots.map(row => <tr key={row[0]}>{row.map((cell, index) => <td key={index}>{cell}</td>)}</tr>)}</tbody></table></div>
    </section>
    <p className="admin-section-note">Illustrative analytics preview. Connect the reporting service for live data.</p>
  </div>
}

function NotificationsSection({ notifications, onClear, onMarkAllRead, onToggleRead, query, preview }) {
  const visibleNotifications = notifications.filter(item => `${item.title} ${item.detail}`.toLowerCase().includes(query.toLowerCase()))
  return <section className="admin-card admin-notifications-card">
    <header className="admin-notifications-heading">
      <div><h2>General Facility Alerts & Audits</h2><p>{preview ? 'System-wide operational notices, schedule compliance logs, and maintenance warnings.' : 'Example notices. Live notifications will appear when the notification API is connected.'}</p></div>
      <div><button onClick={onClear}>Delete All</button><button onClick={onMarkAllRead}>Mark All as Read</button></div>
    </header>
    <div className="admin-notification-list">{visibleNotifications.map(item => <article className={`admin-notification-row ${item.unread ? 'is-unread' : ''}`} key={item.id}>
      <span className={`admin-notification-icon tone-${item.tone}`}><Icon name={item.icon} /></span>
      <button className="admin-notification-copy" onClick={() => onToggleRead(item.id)}><strong>{item.title}</strong><small>{item.detail}</small></button>
      <time>{item.time}</time>
    </article>)}
    {!visibleNotifications.length && <p className="admin-empty-message is-empty-state">No notifications to display.</p>}</div>
  </section>
}

export default function AdminDashboard({ user, onLogout, preview = false }) {
  const [currentYear] = useState(() => new Date().getFullYear())
  const [profileUser, setProfileUser] = useState(user)
  const [profilePhoto, setProfilePhoto] = useState('')
  const [users, setUsers] = useState(() => preview ? previewUsers : [])
  const [usersLoading, setUsersLoading] = useState(() => !preview)
  const [hasLoadedUsers, setHasLoadedUsers] = useState(false)
  const [usersError, setUsersError] = useState('')
  const [overviewBookings, setOverviewBookings] = useState([])
  const [overviewBookingsLoading, setOverviewBookingsLoading] = useState(() => !preview)
  const [overviewBookingsError, setOverviewBookingsError] = useState('')
  const [overviewMaintenanceCount, setOverviewMaintenanceCount] = useState(null)
  const [overviewError, setOverviewError] = useState('')
  const [reports, setReports] = useState(maintenanceReports)
  const [reportAssignments, setReportAssignments] = useState({})
  const [selectedMaintenanceReportId, setSelectedMaintenanceReportId] = useState(null)
  const [assignmentReportId, setAssignmentReportId] = useState(null)
  const [activeSection, setActiveSection] = useState('overview')
  const [profileView, setProfileView] = useState('overview')
  useEffect(() => {
    const updatePhoto = event => setProfilePhoto(event.detail || savedProfilePhoto(user))
    window.addEventListener('kalampusan:profile-photo', updatePhoto)
    return () => window.removeEventListener('kalampusan:profile-photo', updatePhoto)
  }, [user.userId, user.email])
  useEffect(() => {
    if (preview || !user.userId) return undefined
    let active = true
    let objectUrl = ''
    fetchApiAsset(`/admin/users/${user.userId}/profile-photo`).then(url => {
      objectUrl = url
      if (active) setProfilePhoto(url)
      else URL.revokeObjectURL(url)
    }).catch(() => {})
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [preview, user.userId])
  const [searchQuery, setSearchQuery] = useState('')
  const [notifications, setNotifications] = useState(() => preview ? initialNotifications : [])
  const [notificationsInitialTab, setNotificationsInitialTab] = useState('My inbox')
  const [notice, setNotice] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)
  const [bookingReviewCode, setBookingReviewCode] = useState(null)
  const [selectedLiveBookingId, setSelectedLiveBookingId] = useState(null)
  const [maintenanceBookingId, setMaintenanceBookingId] = useState(null)

  useEffect(() => {
    let cancelled = false
    if (preview || (hasLoadedUsers && activeSection !== 'users')) return undefined
    setUsersLoading(true)
    setUsersError('')
    apiRequest('/admin/users')
      .then(data => { if (!cancelled) setUsers(Array.isArray(data) ? data : []) })
      .catch(error => { if (!cancelled) setUsersError(error.message) })
      .finally(() => { if (!cancelled) { setUsersLoading(false); setHasLoadedUsers(true) } })
    return () => { cancelled = true }
  }, [preview, activeSection, hasLoadedUsers])

  useEffect(() => {
    if (preview) return undefined
    let cancelled = false
    const refreshNotifications = async () => {
      try {
        const rows = await apiRequest('/notifications/mine')
        if (!cancelled) setNotifications((Array.isArray(rows) ? rows : []).map(item => ({ id: item.id, unread: !item.isRead })))
      } catch { /* Keep the last known indicator when the API is temporarily unavailable. */ }
    }
    refreshNotifications()
    const timer = window.setInterval(refreshNotifications, 30_000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [preview])

  useEffect(() => {
    if (preview) return undefined
    let cancelled = false
    setOverviewBookingsLoading(true)
    setOverviewBookingsError('')
    Promise.all([apiRequest('/operator/bookings'), apiRequest('/admin/maintenance')])
      .then(([bookingRows, maintenanceRows]) => {
        if (cancelled) return
        setOverviewBookings(Array.isArray(bookingRows) ? bookingRows : [])
        setOverviewMaintenanceCount((Array.isArray(maintenanceRows) ? maintenanceRows : []).filter(item => !['Completed', 'Cancelled'].includes(item.maintenanceStatus)).length)
      })
      .catch(error => {
        if (!cancelled) {
          setOverviewBookingsError(error.message || 'Could not load live booking requests.')
          setOverviewError(error.message || 'Some overview information could not be loaded.')
        }
      })
      .finally(() => { if (!cancelled) setOverviewBookingsLoading(false) })
    return () => { cancelled = true }
  }, [preview])

  useEffect(() => {
    if (preview) return undefined
    let cancelled = false
    const refreshBookings = async () => {
      try {
        const rows = await apiRequest('/operator/bookings')
        if (!cancelled) setOverviewBookings(Array.isArray(rows) ? rows : [])
      } catch { /* Keep the last known pending-booking count during a temporary API outage. */ }
    }
    const timer = window.setInterval(refreshBookings, 30_000)
    return () => { cancelled = true; window.clearInterval(timer) }
  }, [preview])

  const activeUsers = users.filter(account => account.accountStatus?.toLowerCase() === 'active').length
  const visibleRequests = sampleRequests.filter(request => `${request.title} ${request.organization} ${request.detail}`.toLowerCase().includes(searchQuery.toLowerCase()))
  const todayKey = new Date().toLocaleDateString('en-CA')
  const liveToday = overviewBookings.flatMap(booking => (booking.schedules || []).filter(schedule => String(schedule.scheduleDate).slice(0, 10) === todayKey && ['Approved', 'AwaitingDeposit', 'Confirmed', 'Ready'].includes(booking.bookingStatus)).map(schedule => ({ title: booking.bookingTitle, startTime: String(schedule.startTime || ''), time: `${formatTime12Hour(schedule.startTime)}–${formatTime12Hour(schedule.endTime)}`, detail: `${booking.requester || 'Requester'} · ${schedule.facilityName || 'Gym'}` })))
    .sort((first, second) => first.startTime.localeCompare(second.startTime))
    .slice(0, 1)
  const livePending = overviewBookings.filter(booking => ['Submitted', 'UnderReview', 'NeedsCorrection'].includes(booking.bookingStatus)).length
  const pendingRequestCount = preview ? sampleRequests.length : livePending
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0)
  const liveMonthly = overviewBookings.filter(booking => booking.dateSubmitted && new Date(booking.dateSubmitted) >= monthStart).length
  const unreadNotifications = notifications.filter(item => item.unread).length
  const updateAdminUnread = useCallback(count => setNotifications(Array.from({ length: count }, (_, index) => ({ id: `live-unread-${index}`, unread: true }))), [])
  const selectedMaintenanceReport = reports.find(report => report.id === selectedMaintenanceReportId)
  const assignmentReport = reports.find(report => report.id === assignmentReportId)
  const navigate = section => {
    setActiveSection(section)
    setNotificationsInitialTab('My inbox')
    setMenuOpen(false)
    setNotice('')
    setBookingReviewCode(null)
    setSelectedLiveBookingId(null)
    setMaintenanceBookingId(null)
    setSelectedMaintenanceReportId(null)
    setAssignmentReportId(null)
  }
  const openAuditLog = () => {
    navigate('notifications')
    setNotificationsInitialTab('Audit log')
  }
  const viewBookingRequest = request => {
    navigate('bookings')
    setBookingReviewCode(request.code)
  }
  const viewLiveBookingRequest = request => {
    navigate('bookings')
    setSelectedLiveBookingId(request.bookingId)
  }
  const assignOperatorForBooking = bookingId => {
    navigate('maintenance')
    setMaintenanceBookingId(bookingId)
  }
  const handleNotificationRead = id => setNotifications(current => current.map(item => item.id === id ? { ...item, unread: false } : item))
  const refreshUsers = async () => {
    setUsersLoading(true)
    setUsersError('')
    try {
      const data = await apiRequest('/admin/users')
      setUsers(Array.isArray(data) ? data : [])
    } catch (error) {
      setUsersError(error.message || 'Could not load accounts.')
    } finally {
      setUsersLoading(false)
    }
  }
  useEffect(() => {
    if (preview || activeSection !== 'users') return undefined
    refreshUsers()
    const timer = window.setInterval(refreshUsers, 30000)
    return () => window.clearInterval(timer)
  }, [activeSection, preview])
  const toggleAccountStatus = async account => {
    const nextStatus = account.accountStatus === 'Suspended' ? 'Active' : 'Suspended'
    setUsersError('')
    try {
      await apiRequest(`/admin/users/${account.userId}/status`, { method: 'PUT', body: { accountStatus: nextStatus } })
      setNotice(`${account.fullName}'s account is now ${nextStatus.toLowerCase()}.`)
      await refreshUsers()
      return true
    } catch (error) {
      setUsersError(error.message || 'Could not update the account status.')
      return false
    }
  }
  const saveMaintenanceAssignment = (staff, note) => {
    if (!assignmentReport || !staff) return
    const assignedAt = 'Just now'
    setReportAssignments(current => ({ ...current, [assignmentReport.id]: { staff, note, assignedAt } }))
    setReports(current => current.map(report => report.id === assignmentReport.id ? { ...report, status: 'Assigned' } : report))
    setAssignmentReportId(null)
    setNotice(`Assigned ${assignmentReport.title} to ${staff}. This session's assignment isn't saved to the server.`)
  }

  let sectionContent
  if (activeSection === 'overview') sectionContent = <div className="admin-overview-page">
    <section className="admin-welcome-banner">
      <h2>System Overview • CTU Argao Gym Coordinator</h2>
      <p>Manage reservation requests, monitor schedules, catalog equipment returns, and oversee facility maintenance from this main panel.</p>
    </section>
    <section className="admin-metrics" aria-label="System summary">
      <MetricCard label="Total Bookings (Monthly)" value={preview ? '42 Approved' : overviewError ? '—' : `${liveMonthly} Bookings`} note={preview ? '+12% vs Oct' : 'Live submissions this month'} tone="green" />
      <MetricCard label="Pending Requests" value={preview ? '8 Pending' : overviewError ? '—' : `${livePending} Pending`} note={preview ? 'Action Required' : 'Awaiting Admin decision'} tone="gold" />
      <MetricCard label="Active Users" value={usersLoading ? '…' : `${formatCount(activeUsers)} Users`} note={usersError ? 'Account data unavailable' : 'Verified users'} tone="dark" />
      <MetricCard label="Active Maintenance Issues" value={preview ? '3 Open Issues' : overviewMaintenanceCount == null ? '…' : `${overviewMaintenanceCount} Open`} note={overviewError || (preview ? '1 Critical' : 'Open maintenance tasks')} tone={preview || overviewMaintenanceCount ? 'red' : 'green'} />
    </section>
    <div className="admin-overview-grid">
      <BookingRequests requests={preview ? visibleRequests : overviewBookings} loading={!preview && overviewBookingsLoading} error={!preview && overviewBookingsError} onOpenBookingRequests={() => navigate('bookings')} onViewRequest={preview ? viewBookingRequest : viewLiveBookingRequest} preview={preview} query={searchQuery} />
      <div className="admin-overview-aside">
        <section className="admin-card admin-confirmed-card">
          <header className="admin-card-heading"><div><h2>Confirmed Today</h2>{!preview && <p>Live approved schedule · next event</p>}</div><button type="button" className="admin-link-button" onClick={() => navigate('bookings')}>View all</button></header>
          <div className="admin-confirmed-event">{(preview ? confirmedEvents.slice(0, 1) : liveToday).length ? (preview ? confirmedEvents.slice(0, 1) : liveToday).map((event, index) => <article key={`${event.title}-${index}`}>
            <strong>{event.time}</strong><span><b>{event.title}</b><small>{event.detail}</small></span>
          </article>) : <p className="admin-confirmed-empty"><Icon name="fa-calendar-check" /><span><strong>No confirmed bookings today</strong><small>Approved gym schedules for today will appear here.</small></span></p>}</div>
        </section>
        <RecentAuditActivity preview={preview} onViewAll={openAuditLog} />
      </div>
    </div>
  </div>
  else if (activeSection === 'bookings') sectionContent = preview
    ? <BookingArchive key={bookingReviewCode || 'all'} query={searchQuery} onNotice={setNotice} selectedRequestCode={bookingReviewCode} />
    : <LiveBookingRequestsPage query={searchQuery} onBookingsChange={setOverviewBookings} initialBookingId={selectedLiveBookingId} />
  else if (activeSection === 'users') sectionContent = <UsersSection users={users} loading={usersLoading} error={usersError} query={searchQuery} onNotice={setNotice} onRefresh={refreshUsers} onToggleAccountStatus={toggleAccountStatus} preview={preview} />
  else if (activeSection === 'organizations') sectionContent = <OrganizationsPage />
  else if (activeSection === 'calendar') sectionContent = <CalendarSection preview={preview} />
  else if (activeSection === 'maintenance') sectionContent = preview ? <MaintenanceSection reports={reports} query={searchQuery} onView={() => {}} onAssign={() => {}} onNotice={setNotice} /> : <AdminMaintenancePage query={searchQuery} bookingId={maintenanceBookingId} />
  else if (activeSection === 'feedback') sectionContent = <AdminFeedbackPage query={searchQuery} />
  else if (activeSection === 'dashboard-content') sectionContent = <AdminDashboardContentPage preview={preview} />
  else if (activeSection === 'analytics') sectionContent = preview ? <AnalyticsSection onNotice={setNotice} /> : <AdminAnalyticsPage query={searchQuery} />
  else if (activeSection === 'models') sectionContent = <ModelsPage query={searchQuery} />
  else if (activeSection === 'notifications') sectionContent = preview ? <NotificationsSection notifications={notifications} onClear={() => setNotifications([])} onMarkAllRead={() => setNotifications(current => current.map(item => ({ ...item, unread: false })))} onToggleRead={handleNotificationRead} query={searchQuery} preview={preview} /> : <AdminCommunicationsPage query={searchQuery} initialTab={notificationsInitialTab} onUnreadChange={updateAdminUnread} onAssignBooking={assignOperatorForBooking} />
  else sectionContent = <Profile user={profileUser} preview={preview} onUserUpdate={updated => setProfileUser(current => ({ ...current, ...updated }))} view={profileView} setView={setProfileView} role="Admin" />

  return <main className="admin-dashboard workspace-shell workspace-role-admin">
    <DashboardSidebar
      role="Admin"
      sections={navigation.map(item => ({
        ...item,
        ...(item.id === 'bookings' && pendingRequestCount > 0 ? { badge: pendingRequestCount > 99 ? '99+' : pendingRequestCount, badgeLabel: `${pendingRequestCount} pending booking requests` } : {}),
        ...(item.id === 'notifications' && unreadNotifications > 0 ? { badge: unreadNotifications > 99 ? '99+' : unreadNotifications, badgeLabel: `${unreadNotifications} unread notifications` } : {}),
        unread: false,
      }))}
      activeSection={activeSection}
      onNavigate={navigate}
      onLogout={onLogout}
      open={menuOpen}
    />
    <section className="admin-main">
      <header className="admin-topbar">
        <button className="admin-menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}><Icon name="fa-bars" /></button>
        <h1>{activeSection === 'overview' ? 'Administrative Overview' : activeSection === 'maintenance' ? 'Maintenance Reports' : pageTitles[activeSection]}</h1>
        <div className="admin-topbar-actions">
          <WorkspaceSearch role="Admin" sections={navigation} onNavigate={navigate} value={searchQuery} onChange={setSearchQuery} preview={preview} className="admin-search" />
          <button className="admin-notification-button" aria-label="Open notifications" onClick={() => navigate('notifications')}><Icon name="fa-bell" />{unreadNotifications > 0 && <span>{unreadNotifications}</span>}</button>
          <button type="button" className="admin-profile-button" onClick={() => navigate('profile')} aria-label={`Open ${profileUser.fullName}'s profile`}>
            <span className="admin-profile-avatar">{profilePhoto ? <img src={profilePhoto} alt="" /> : initials(profileUser.fullName)}</span>
            <span className="admin-profile-text"><strong>{profileUser.fullName}</strong><small>{profileUser.programDepartment || 'Facilities Dept'}</small></span>
          </button>
        </div>
      </header>
      <div className="admin-content">
        {notice && <p className="admin-notice" role="status">{notice}</p>}
        {sectionContent}
        <footer className="admin-footer">© {currentYear} KALAMPUSAN · Argao Campus</footer>
      </div>
    </section>
    {assignmentReport && <AssignmentModal report={assignmentReport} currentStaff={reportAssignments[assignmentReport.id]?.staff} onClose={() => setAssignmentReportId(null)} onSubmit={saveMaintenanceAssignment} />}
  </main>
}
