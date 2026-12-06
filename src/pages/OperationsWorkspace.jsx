import { useEffect, useMemo, useState } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import Profile from '../components/Profile'
import TimeInput12Hour from '../components/TimeInput12Hour'
import FacilityCalendarGrid from '../components/FacilityCalendarGrid'
import OperatorBookingsPage from './operator/OperatorBookingsPage'
import OperatorEquipmentPage from './operator/OperatorEquipmentPage'
import OperatorMaintenancePage from './operator/OperatorMaintenancePage'
import NotificationsPage from './user/NotificationsPage'
import { apiRequest } from '../services/authApi'
import { formatTime12Hour } from '../utils/timeFormat'
import '../styles/Dashboard.css'

function OperatorReportsPage({ preview = false }) {
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    try {
      const [bookings, equipment, maintenance] = await Promise.all([
        apiRequest('/operator/operations/bookings'),
        apiRequest('/operator/operations/equipment'),
        apiRequest('/operator/operations/maintenance'),
      ])
      setReport({ bookings: Array.isArray(bookings) ? bookings : [], inventory: equipment?.inventory || [], equipmentRequests: equipment?.requests || [], maintenance: Array.isArray(maintenance) ? maintenance : [] })
    } catch (problem) {
      setError(problem.message || 'Could not load operations reports.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { if (!preview) load() }, [preview])

  const bookingSchedules = item => item.schedules?.length ? item.schedules : item.schedule ? [item.schedule] : []

  const download = () => {
    if (!report) return
    const rows = [
      ['Report', 'Name', 'Status', 'Date', 'Details'],
      ...report.bookings.flatMap(item => bookingSchedules(item).map(schedule => ['Booking', item.bookingTitle, item.bookingStatus, schedule.scheduleDate || '', `${schedule.facilityName || ''}; ${item.numberOfAttendees} attendees`])),
      ...report.equipmentRequests.map(item => ['Equipment request', item.equipmentName, item.requestStatus, item.date || '', `${item.quantityRequested} requested for ${item.bookingTitle}`]),
      ...report.maintenance.map(item => ['Maintenance', item.maintenanceTitle, item.maintenanceStatus, item.scheduledStartAt || item.dateReported || '', `${item.category || ''}; ${item.facilityName || ''}`]),
    ]
    const csv = rows.map(row => row.map(value => `"${String(value ?? '').replaceAll('"', '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'kalampusan-operations-report.csv'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const bookings = report?.bookings || []
  const equipmentRequests = report?.equipmentRequests || []
  const maintenance = report?.maintenance || []
  const bookingMonths = useMemo(() => {
    const months = []
    const now = new Date()
    for (let offset = 5; offset >= 0; offset--) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1)
      const key = `${date.getFullYear()}-${date.getMonth()}`
      const count = bookings.reduce((total, item) => total + bookingSchedules(item).filter(schedule => {
        const value = schedule.scheduleDate
        if (!value) return false
        const scheduled = new Date(`${String(value).slice(0, 10)}T12:00:00`)
        return scheduled.getFullYear() === date.getFullYear() && scheduled.getMonth() === date.getMonth()
      }).length, 0)
      months.push({ key, label: date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' }), count })
    }
    return months
  }, [bookings])
  const maxBookings = Math.max(1, ...bookingMonths.map(month => month.count))
  const openMaintenance = maintenance.filter(item => !['Completed', 'Cancelled'].includes(item.maintenanceStatus)).length
  const equipmentTotals = Object.values(equipmentRequests.reduce((totals, item) => {
    const name = item.equipmentName || 'Equipment'
    totals[name] ||= { name, quantity: 0, requests: 0 }
    totals[name].quantity += Number(item.quantityRequested) || 0
    totals[name].requests += 1
    return totals
  }, {})).sort((a, b) => b.quantity - a.quantity)

  return <div className="operator-reports">
    <section className="workspace-stats">
      <article className="workspace-stat-card"><span className="workspace-stat-label">Scheduled bookings</span><strong>{loading ? '…' : bookings.length}</strong><small>Confirmed or ready</small></article>
      <article className="workspace-stat-card"><span className="workspace-stat-label">Equipment units requested</span><strong>{loading ? '…' : equipmentRequests.reduce((sum, item) => sum + (Number(item.quantityRequested) || 0), 0)}</strong><small>Across saved equipment requests</small></article>
      <article className="workspace-stat-card"><span className="workspace-stat-label">Inventory items</span><strong>{loading ? '…' : report?.inventory.length || 0}</strong><small>Tracked equipment types</small></article>
      <article className="workspace-stat-card"><span className="workspace-stat-label">Open maintenance tasks</span><strong>{loading ? '…' : openMaintenance}</strong><small>Assigned to your account</small></article>
    </section>
    <section className="workspace-panel report-preview">
      <div className="workspace-panel-heading"><div><h2>Upcoming booking activity</h2><p>Live confirmed and ready bookings grouped by scheduled month.</p></div><div className="operator-report-actions"><button className="workspace-icon-button" type="button" aria-label="Download report" title="Download CSV" onClick={download} disabled={!report || loading}><Icon name="fa-download" /></button><button className="workspace-icon-button" type="button" onClick={load} disabled={loading} aria-label="Refresh reports" title="Refresh"><Icon name="fa-rotate" /></button></div></div>
      {error && <p className="operator-report-error" role="alert">{error}</p>}
      {loading ? <p className="operator-report-empty">Loading live operations data…</p> : <div className="report-bars" role="img" aria-label="Scheduled booking activity by month">{bookingMonths.map(month => <div className={`report-bar-group ${month.count === 0 ? 'is-zero' : ''}`} key={month.key} aria-label={`${month.label}: ${month.count} scheduled booking${month.count === 1 ? '' : 's'}`}><span className="report-bar-value">{month.count}</span><div className="report-bar-track"><i style={{ height: `${month.count ? Math.max(8, month.count / maxBookings * 100) : 0}%` }} /></div><small>{month.label}</small></div>)}</div>}
    </section>
    {!loading && !error && <div className="operator-report-lists">
      <section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Equipment demand</h2><p>Requested quantities attached to bookings.</p></div></div>{equipmentTotals.length ? <div className="workspace-table-scroll operator-report-table-scroll"><table className="workspace-table operator-report-equipment-table"><thead><tr><th>Equipment</th><th>Units requested</th><th>Requests</th></tr></thead><tbody>{equipmentTotals.map(item => <tr key={item.name}><td>{item.name}</td><td>{item.quantity}</td><td>{item.requests}</td></tr>)}</tbody></table></div> : <p className="operator-report-empty">No equipment requests recorded.</p>}</section>
      <section className="workspace-panel"><div className="workspace-panel-heading"><div><h2>Assigned maintenance</h2><p>Tasks currently assigned to your operator account.</p></div></div>{maintenance.length ? <div className="workspace-table-scroll operator-report-table-scroll"><table className="workspace-table operator-report-maintenance-table"><thead><tr><th>Task</th><th>Facility</th><th>Status</th></tr></thead><tbody>{maintenance.map(item => <tr key={item.maintenanceId}><td>{item.maintenanceTitle}</td><td>{item.facilityName || '—'}</td><td>{item.maintenanceStatus}</td></tr>)}</tbody></table></div> : <p className="operator-report-empty">No maintenance tasks assigned.</p>}</section>
    </div>}
  </div>
}

const userSections = [
  { id: 'overview', label: 'Home', icon: 'fa-house' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'book', label: 'Book', icon: 'fa-circle-plus' },
  { id: 'my-bookings', label: 'My Bookings', icon: 'fa-clipboard-list' },
  { id: 'feedback', label: 'Review & Feedback', icon: 'fa-toolbox' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'profile', label: 'Profile', icon: 'fa-user' },
]

const pageDetails = {
  calendar: ['Facility calendar', 'View facility availability and scheduled bookings by date.'],
  book: ['Book a facility', 'Share your event details and request a gymnasium time.'],
  'my-bookings': ['My bookings', 'Track your booking requests, decisions, and upcoming facility reservations.'],
  'my-organizations': ['My organizations', 'View your organization memberships and booking permissions.'],
  profile: ['My profile', 'Review your account information and contact details.'],
  bookings: ['Booking requests', 'Review, approve, or return booking requests for correction.'],
  organizations: ['Organizations', 'Manage campus organizations and their President, Vice President, and Member access.'],
  facilities: ['Facilities & availability', 'Manage facility information, operating slots, and blocked dates.'],
  accounts: ['User accounts', 'Review registered accounts and their access status.'],
  equipment: ['Equipment inventory', 'Track equipment quantities and requests attached to bookings.'],
  maintenance: ['Maintenance requests', 'Track reported issues, assignments, priorities, and completion.'],
  payments: ['Payment review', 'Review submitted receipts and record payment verification.'],
  announcements: ['Announcements', 'Publish campus and facility notices for users.'],
  feedback: ['Feedback', 'Review submitted feedback and ratings.'],
  notifications: ['Notifications', 'Review operational notices and recent system updates.'],
  reports: ['Reports', 'Review booking, facility, and operations summaries.'],
  audit: ['Audit log', 'Review important administrative and account actions.'],
  settings: ['Workspace settings', 'Configure campus details and operational preferences.'],
}

const previewRows = {
  bookings: [
    { title: 'College intramurals practice', person: 'Sample student leader', detail: 'Argao Campus Gymnasium · Nov 30, 2:00–4:00 PM', status: 'Under Review' },
    { title: 'Faculty sports activity', person: 'Sample faculty account', detail: 'Argao Campus Gymnasium · Dec 1, 9:00–11:00 AM', status: 'Submitted' },
    { title: 'Community volleyball event', person: 'Sample outsider account', detail: 'Argao Campus Gymnasium · Dec 2, 1:00–3:00 PM', status: 'Needs Correction' },
  ],
  'my-bookings': [
    { title: 'Organization practice', person: 'Your account', detail: 'Argao Campus Gymnasium · Nov 30, 2:00–4:00 PM', status: 'Under Review' },
    { title: 'Open gym session', person: 'Your account', detail: 'Argao Campus Gymnasium · Dec 8, 1:00–3:00 PM', status: 'Approved' },
  ],
  facilities: [{ title: 'Argao Campus Gymnasium', person: 'Argao Campus', detail: 'Indoor court · Capacity set by facility admin', status: 'Active' }],
  equipment: [
    { title: 'Volleyball', person: 'Sports equipment', detail: 'Sample inventory item · Quantity managed by operator', status: 'Available' },
    { title: 'Basketball', person: 'Sports equipment', detail: 'Sample inventory item · Quantity managed by operator', status: 'Available' },
    { title: 'Portable scoreboard', person: 'Event equipment', detail: 'Sample inventory item · Quantity managed by operator', status: 'In Use' },
  ],
  maintenance: [
    { title: 'Court lighting inspection', person: 'Sample report', detail: 'Argao Campus Gymnasium · Reported Nov 27', status: 'Reported' },
    { title: 'Scoreboard cable repair', person: 'Sample report', detail: 'Equipment · Priority: Normal', status: 'In Progress' },
  ],
  payments: [
    { title: 'Booking fee receipt', person: 'Sample booking', detail: 'Receipt details hidden in preview · Amount awaiting review', status: 'Pending Verification' },
    { title: 'Facility fee', person: 'Sample booking', detail: 'Sample payment record · Verified by operator', status: 'Verified' },
  ],
  announcements: [{ title: 'Gymnasium schedule update', person: 'Sample announcement', detail: 'Preview only · Audience: all users', status: 'Published' }],
  feedback: [{ title: 'Facility experience', person: 'Sample feedback', detail: 'Preview only · Rating and message shown after API connection', status: 'New' }],
  notifications: [{ title: 'Booking needs review', person: 'Operations notice', detail: 'Sample notification · Connect notification API for live updates', status: 'Unread' }],
  audit: [{ title: 'Booking status changed', person: 'Sample audit event', detail: 'Sensitive details are omitted from this preview', status: 'Recorded' }],
}

const rowsForEmpty = {
  organizations: 'Official organizations and approved memberships will show here after they are added to the database.',
  accounts: 'Registered accounts will appear here when the account service is available.',
  settings: 'Campus and operational settings will be available after the configuration module is connected.',
  'my-organizations': 'Your organization memberships and approved President or Vice President role will appear here after the organization module is connected.',
  profile: 'Your verified account details will appear here. Profile editing will be connected to the account API.',
}

const previewEvents = [
  { day: 4, time: '9:00 AM', title: 'Student organization practice', color: 'green' },
  { day: 7, time: '1:00 PM', title: 'Faculty sports activity', color: 'blue' },
  { day: 12, time: '2:00 PM', title: 'Intramurals preparation', color: 'amber' },
  { day: 18, time: '10:00 AM', title: 'Community court booking', color: 'purple' },
  { day: 23, time: '3:00 PM', title: 'Equipment maintenance', color: 'red' },
]

function Icon({ name }) { return <i className={`fa-solid ${name}`} aria-hidden="true" /> }
function initials(name = '') { return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U' }
function statusClass(status = '') {
  const value = status.toLowerCase()
  if (['active', 'verified', 'available', 'published', 'completed', 'approved'].some(word => value.includes(word))) return 'success'
  if (['progress', 'review', 'unread', 'new', 'reported', 'submitted'].some(word => value.includes(word))) return 'warning'
  if (['correction', 'rejected', 'inactive', 'cancelled'].some(word => value.includes(word))) return 'danger'
  return 'neutral'
}

function PageHeading({ title, description, eyebrow = 'CAMPUS OPERATIONS', action }) {
  return <div className="workspace-page-heading"><div><p className="workspace-eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>{action}</div>
}

function PreviewNotice() {
  return <div className="workspace-preview-notice"><Icon name="fa-flask" /><span><strong>Preview data</strong> — example entries help shape the screen. Connect the API to replace them with live records.</span></div>
}

function SummaryCard({ icon, label, value, note, tone = 'green' }) {
  return <article className="workspace-stat-card"><span className={`workspace-stat-icon tone-${tone}`}><Icon name={icon} /></span><span className="workspace-stat-label">{label}</span><strong>{value}</strong><small>{note}</small></article>
}

function Overview({ role, user, users, usersLoading, activeMembers, onNavigate, preview }) {
  const admin = role === 'Admin'
  const operator = role === 'Operator'
  const campusUser = role === 'User'
  const [todayDate] = useState(() => new Date())
  const [operatorBookings, setOperatorBookings] = useState([])
  const [operatorBookingsLoading, setOperatorBookingsLoading] = useState(operator && !preview)
  const [operatorBookingsError, setOperatorBookingsError] = useState('')
  const [operatorMaintenance, setOperatorMaintenance] = useState([])
  const [operatorMaintenanceLoading, setOperatorMaintenanceLoading] = useState(operator && !preview)
  const today = todayDate.toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  useEffect(() => {
    if (!operator || preview) return undefined
    let active = true
    apiRequest('/operator/operations/bookings')
      .then(rows => { if (active) setOperatorBookings(Array.isArray(rows) ? rows : []) })
      .catch(error => { if (active) setOperatorBookingsError(error.message || 'Could not load approved bookings.') })
      .finally(() => { if (active) setOperatorBookingsLoading(false) })
    apiRequest('/operator/operations/maintenance')
      .then(rows => { if (active) setOperatorMaintenance(Array.isArray(rows) ? rows : []) })
      .catch(() => { if (active) setOperatorMaintenance([]) })
      .finally(() => { if (active) setOperatorMaintenanceLoading(false) })
    return () => { active = false }
  }, [operator, preview])

  const operatorScheduleEntries = operatorBookings.flatMap(booking => {
    const schedules = booking.schedules?.length ? booking.schedules : booking.schedule ? [booking.schedule] : []
    return schedules.map(schedule => ({ booking, schedule }))
  })
  const confirmedToday = operatorScheduleEntries.filter(({ booking, schedule }) => ['Confirmed', 'Ready'].includes(booking.bookingStatus) && schedule.scheduleDate === new Date().toISOString().slice(0, 10)).length
  const openOperationsTasks = operatorMaintenance.filter(task => !['Completed', 'Cancelled'].includes(task.maintenanceStatus)).length
  const operatorPreviewRows = operatorScheduleEntries.filter(({ booking, schedule }) => ['Confirmed', 'Ready'].includes(booking.bookingStatus) && schedule.scheduleDate >= new Date().toISOString().slice(0, 10)).slice(0, 3).map(({ booking, schedule }) => ({
    title: booking.bookingTitle,
    person: booking.organizationDepartment || booking.bookingFor,
    detail: `${schedule.facilityName || 'Facility'} · ${schedule.scheduleDate || ''}, ${formatTime12Hour(schedule.startTime, '')}–${formatTime12Hour(schedule.endTime, '')}`,
    detailPrimary: schedule.facilityName || 'Facility',
    detailSecondary: `${schedule.scheduleDate || ''} · ${formatTime12Hour(schedule.startTime, '')}–${formatTime12Hour(schedule.endTime, '')}`,
    status: booking.bookingStatus,
  }))
  return <>
    <PageHeading title={`Good day, ${user.fullName.split(' ')[0]}`} description={admin ? 'Here’s an overview of your campus facility workspace.' : campusUser ? 'Find a facility, follow your bookings, and stay up to date.' : 'Here’s what needs attention in campus operations today.'} action={<span className="workspace-date"><Icon name="fa-calendar-days" />{today}</span>} eyebrow={admin ? 'ADMINISTRATION' : campusUser ? 'CAMPUS USER' : 'OPERATIONS'} />
    {preview && <PreviewNotice />}
    <div className="workspace-stats">
      {admin ? <>
        <SummaryCard icon="fa-users" label="Registered accounts" value={usersLoading ? '—' : users.length} note="Live account records" />
        <SummaryCard icon="fa-user-check" label="Active accounts" value={usersLoading ? '—' : users.filter(item => item.accountStatus?.toLowerCase() === 'active').length} note="Verified and active" tone="blue" />
        <SummaryCard icon="fa-calendar-check" label="Bookings to review" value="—" note="Booking API not connected" tone="amber" />
        <SummaryCard icon="fa-people-group" label="Organizations" value="—" note="Organization API not connected" tone="purple" />
      </> : campusUser ? <>
        <SummaryCard icon="fa-calendar-check" label="My bookings" value="2" note="Sample preview count" />
        <SummaryCard icon="fa-hourglass-half" label="Awaiting a decision" value="1" note="Sample preview count" tone="amber" />
        <SummaryCard icon="fa-building" label="Available facilities" value="1" note="Argao Campus Gymnasium · preview" tone="blue" />
        <SummaryCard icon="fa-user-shield" label="Booking access" value="Check" note="President/Vice President or staff review" tone="purple" />
      </> : <>
        <SummaryCard icon="fa-calendar-check" label="Approved bookings" value={preview ? '3' : operatorBookingsLoading ? '…' : operatorBookings.length} note={preview ? 'Sample preview count' : operatorBookingsError || 'Confirmed and ready'} tone="amber" />
        <SummaryCard icon="fa-calendar-day" label="Today’s bookings" value={preview ? '4' : operatorBookingsLoading ? '…' : confirmedToday} note={preview ? 'Sample preview count' : 'Approved bookings today'} tone="blue" />
        <SummaryCard icon="fa-screwdriver-wrench" label="Open operations tasks" value={preview ? '2' : operatorMaintenanceLoading ? '…' : openOperationsTasks} note={preview ? 'Sample preview count' : 'Assigned to your account'} tone="red" />
        <SummaryCard icon="fa-user-group" label="Active members" value={activeMembers ?? '—'} note={activeMembers == null ? 'Member API unavailable' : 'Live account count'} tone="purple" />
      </>}
    </div>
    <div className={`workspace-overview-grid ${!campusUser ? 'operations-overview-grid' : ''}`}>
      <section className="workspace-panel">
        <div className="workspace-panel-heading"><div><h2>{campusUser ? 'My recent bookings' : operator ? 'Upcoming bookings' : 'Booking requests'}</h2><p>{admin ? 'A preview of requests awaiting staff review' : campusUser ? 'Follow the status of your facility requests' : operator ? 'Confirmed and ready facility schedules' : 'Requests awaiting operational notes'}</p></div><button className="workspace-text-button" onClick={() => onNavigate(campusUser ? 'my-bookings' : 'bookings')}>{campusUser ? 'My bookings' : 'Open bookings'} <Icon name="fa-arrow-right" /></button></div>
        {operator && !preview && operatorBookingsError
          ? <div className="workspace-empty"><Icon name="fa-circle-exclamation" /><strong>Booking data unavailable</strong><span>{operatorBookingsError}</span></div>
          : operator && !preview && operatorBookingsLoading
            ? <div className="workspace-empty"><span className="workspace-spinner" />Loading live booking requests…</div>
            : operator && !preview && !operatorPreviewRows.length
              ? <div className="workspace-empty compact-empty"><strong>No upcoming approved bookings</strong><span>Confirmed and ready schedules will appear here.</span></div>
              : <RowsTable rows={(operator && !preview ? operatorPreviewRows : (campusUser ? previewRows['my-bookings'] : previewRows.bookings).slice(0, 3))} bookingRequests={!campusUser} operatorView={operator} />}
      </section>
      <section className="workspace-panel">
        <div className="workspace-panel-heading"><div><h2>Upcoming schedule</h2><p>{operator && !preview ? 'Approved facility bookings' : 'Preview of facility activity'}</p></div><button className="workspace-icon-button" aria-label="Open calendar" onClick={() => onNavigate('calendar')}><Icon name="fa-arrow-up-right-from-square" /></button></div>
        <div className="upcoming-list">{(operator && !preview
          ? operatorScheduleEntries.filter(({ booking, schedule }) => ['Confirmed', 'Ready'].includes(booking.bookingStatus) && schedule.scheduleDate >= new Date().toISOString().slice(0, 10)).slice(0, 4).map(({ booking, schedule }) => ({ day: schedule.scheduleDate, time: `${formatTime12Hour(schedule.startTime)}–${formatTime12Hour(schedule.endTime)}`, title: booking.bookingTitle, color: 'green', facility: schedule.facilityName }))
          : previewEvents.slice(0, 4)).map(event => {
          const scheduleStatus = event.color === 'green' ? 'confirmed' : event.color === 'amber' ? 'pending' : 'other'
          return <div className="upcoming-event" key={event.day}>
            <span className={`event-date event-${event.color}`}><strong>{operator && !preview ? new Date(`${event.day}T12:00:00`).getDate() : event.day}</strong><small>{(operator && !preview ? new Date(`${event.day}T12:00:00`).toLocaleDateString('en-US', { month: 'short' }) : todayDate.toLocaleDateString('en-US', { month: 'short' })).toUpperCase()}</small></span>
            <span className="upcoming-event-copy">
              <strong title={event.title}>{event.title}</strong>
              <small title={event.time}>{event.time}</small>
              <small className="upcoming-event-location" title={event.facility || 'Argao Campus Gymnasium'}>{event.facility || 'Argao Campus Gymnasium'}</small>
            </span>
            <i className={`event-dot event-dot-${scheduleStatus}`} aria-hidden="true" />
          </div>
        })}{operator && !preview && !operatorBookingsLoading && (operatorBookingsError || !operatorScheduleEntries.some(({ booking, schedule }) => ['Confirmed', 'Ready'].includes(booking.bookingStatus) && schedule.scheduleDate >= new Date().toISOString().slice(0, 10))) && <div className="workspace-empty compact-empty"><strong>{operatorBookingsError ? 'Schedule unavailable' : 'No confirmed upcoming bookings'}</strong><span>{operatorBookingsError || 'Confirmed and ready reservations will appear here.'}</span></div>}</div>
        <div className="schedule-footnote"><Icon name="fa-circle-info" /><span>{operator && !preview ? 'Approved reservations from live booking records.' : 'Sample schedule — real slots will come from the calendar API.'}</span></div>
      </section>
    </div>
    <section className="workspace-quick-actions"><h2>Quick access</h2><div className="quick-action-grid">
      {(admin ? [['calendar','fa-calendar-days','View calendar'],['organizations','fa-people-group','Organizations'],['facilities','fa-building','Facility setup'],['accounts','fa-users','User accounts']] : campusUser ? [['calendar','fa-calendar-days','Find a time'],['my-bookings','fa-calendar-check','My bookings'],['my-organizations','fa-people-group','My organizations'],['notifications','fa-bell','Notifications']] : [['calendar','fa-calendar-days','View calendar'],['bookings','fa-calendar-check','Review bookings'],['equipment','fa-volleyball','Equipment'],['maintenance','fa-screwdriver-wrench','Maintenance']]).map(([id, icon, label]) => <button key={id} onClick={() => onNavigate(id)}><span><Icon name={icon} /></span>{label}<Icon name="fa-arrow-right" /></button>)}
    </div></section>
    {operator && activeMembers == null && <div className="workspace-inline-error"><Icon name="fa-circle-exclamation" />Could not load the live active-member count.</div>}
  </>
}

const userBookingExamples = [
  { title: 'Stress and Anxiety Management Seminar', date: 'Nov 12, 2026 · Completed event', organization: 'CTUAC Peer Facilitator', status: 'Completed' },
  { title: 'COTE Academic Convocation 2026', date: 'Dec 2, 2026 · 8:00 AM – 12:00 PM', organization: 'COTE Department', status: 'Approved' },
  { title: 'Badminton Tryouts', date: 'Dec 8, 2026 · 3:00 PM – 6:00 PM', organization: 'Athletics Office', status: 'Pending' },
]

function UserOverview({ user, preview, onNavigate }) {
  const [monthName] = useState(() => new Date().toLocaleDateString('en-US', { month: 'long' }))
  return <div className="user-home-content">
    <section className="user-welcome-card">
      <div><h2>Welcome back, {user.fullName.split(' ')[0]}!</h2><p>Check CTU Argao Gym availability and track your requests.</p></div>
      <button onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Book Now</button>
    </section>

    <section className="user-stat-grid" aria-label="Booking summary">
      <article className="user-stat-card"><p>Upcoming Bookings</p><strong className="user-stat-green">{preview ? '1 Active' : '—'}</strong><small>{preview ? 'Next event: Dec 2' : 'Booking data will appear here'}</small></article>
      <article className="user-stat-card"><p>Pending Requests</p><strong className="user-stat-gold">{preview ? '2 Requests' : '—'}</strong><small>{preview ? 'Awaiting staff review' : 'No connected booking data yet'}</small></article>
      <article className="user-stat-card"><p>Total Monthly Bookings</p><strong className="user-stat-blue">{preview ? '14 Bookings' : '—'}</strong><small>{preview ? `Student & organization events · ${monthName}` : 'Monthly total will appear here'}</small></article>
    </section>

    <section className="user-home-lower-grid">
      <article className="workspace-panel user-bookings-panel">
        <div className="user-panel-heading"><h2>My Recent Bookings</h2><button onClick={() => onNavigate('my-bookings')}>View All</button></div>
        {preview ? <div className="user-booking-list">{userBookingExamples.map(booking => <div className="user-booking-item" key={booking.title}>
          <div className="user-booking-info"><strong>{booking.title}</strong><span><span>{booking.date}</span><i /> <b>{booking.organization}</b></span></div>
          <span className={`user-booking-status user-status-${statusClass(booking.status)}`}>{booking.status}</span>
        </div>)}</div> : <div className="user-home-empty"><Icon name="fa-calendar-check" /><strong>Your bookings will show here</strong><span>Once bookings are connected, you can track their status from this section.</span></div>}
      </article>

      <article className="workspace-panel user-announcements-panel">
        <h2>Announcements & Advisories</h2>
        {preview ? <div className="user-announcement-list">
          <div className="user-announcement-card"><div><span className="announcement-tag tag-maintenance">Maintenance</span><small>Today</small></div><strong>Gym Floor Repainting Schedule</strong><p>The facility will undergo maintenance and repainting. Bookings may be suspended during the work.</p></div>
          <div className="user-announcement-card"><div><span className="announcement-tag tag-advisory">Advisory</span><small>Today</small></div><strong>Equipment Security Protocol</strong><p>Please sign the equipment log before and after using school gear.</p></div>
        </div> : <div className="user-home-empty"><Icon name="fa-bullhorn" /><strong>No announcements yet</strong><span>Campus advisories will appear here.</span></div>}
      </article>
    </section>
  </div>
}

function UserBookDetails({ user, preview, onBack, onNavigate }) {
  const accountType = user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType
  const organizationEligible = ['President', 'Vice President', 'Leader', 'Assistant'].includes(user.organizationRole)
  const availableBookingTypes = accountType === 'Outsider'
    ? ['Outsider']
    : accountType === 'Faculty / Staff'
      ? ['Personal Use', 'Faculty / Staff']
      : ['Personal Use', 'Organization / Department']
  const defaultBookingType = preview && organizationEligible && accountType === 'Student'
    ? 'Organization / Department'
    : availableBookingTypes[0]
  const [form, setForm] = useState(() => ({
    title: preview ? 'COTE Academic Convocation 2026' : '',
    bookingFor: defaultBookingType,
    purpose: preview ? 'To reserve the gymnasium for an academic activity that brings students, faculty, and university officials together.' : '',
    date: preview ? '2026-12-02' : '',
    startTime: preview ? '08:00' : '',
    endTime: preview ? '12:00' : '',
    attendees: preview ? '100' : '',
  }))
  const [step, setStep] = useState(1)
  const [equipment, setEquipment] = useState({})
  const [facility, setFacility] = useState('Argao Campus Gymnasium')
  const [acceptedRules, setAcceptedRules] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [notice, setNotice] = useState('')
  const update = (name, value) => setForm(current => ({ ...current, [name]: value }))
  const duration = form.startTime && form.endTime
    ? Math.max(0, (new Date(`1970-01-01T${form.endTime}`).getTime() - new Date(`1970-01-01T${form.startTime}`).getTime()) / 3600000)
    : 0
  const continueToNextStep = event => {
    event.preventDefault()
    if (step === 1) {
      if (!form.title.trim() || !form.purpose.trim() || !form.date || !form.startTime || !form.endTime || !form.attendees) {
        setNotice('Fill in each required field before continuing.')
        return
      }
      if (duration <= 0) {
        setNotice('Expected end time must be later than start time.')
        return
      }
      if (duration > 4) {
        setNotice('A booking request can be up to 4 hours long. Adjust the requested times to continue.')
        return
      }
      if (Number(form.attendees) < 1) {
        setNotice('Enter at least one participant.')
        return
      }
      if (form.bookingFor === 'Organization / Department' && !organizationEligible) {
        setNotice('Organization bookings require an active President or Vice President membership.')
        return
      }
    }
    if (step === 4 && !acceptedRules) {
      setNotice('Read and accept the facility rules before submitting this request.')
      return
    }
    setNotice('')
    if (step < 4) setStep(current => current + 1)
    else setSubmitted(true)
  }
  const goBack = () => { setNotice(''); if (step === 1) onBack(); else setStep(current => current - 1) }
  const dateLabel = form.date ? new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : ''
  const formatTime = value => formatTime12Hour(value)

  if (submitted) return <section className="user-booking-complete">
    <span className="user-booking-complete-icon"><Icon name="fa-check" /></span>
    <p className="user-booking-eyebrow">BOOKING REQUEST PREVIEW</p>
    <h2>Booking request prepared</h2>
    <p className="user-booking-complete-copy">Your details are ready for staff review. This is a local preview only; the request has not been sent because the booking API is not connected yet.</p>
    <div className="user-booking-complete-summary"><strong>{form.title}</strong><span>{dateLabel} · {formatTime(form.startTime)}–{formatTime(form.endTime)}</span><span>{facility} · {form.attendees} expected participants</span></div>
    <div className="user-booking-actions"><button type="button" className="user-back-button" onClick={onBack}>Back to Dashboard</button><button type="button" className="user-next-button" onClick={() => onNavigate('my-bookings')}>View My Bookings</button></div>
  </section>

  return <div className="user-booking-flow">
    <div className="user-booking-stepper" aria-label="Booking progress">
      {['Event Details', 'Schedule', 'Equipment', 'Review & Submit'].map((label, index) => <div className={`user-booking-step ${step === index + 1 ? 'step-current' : ''} ${step > index + 1 ? 'step-done' : ''}`} key={label}>
        <span>{step > index + 1 ? <Icon name="fa-check" /> : index + 1}</span><div><small>STEP {index + 1}</small><strong>{label}</strong></div>{index < 3 && <i />}
      </div>)}
    </div>
    <form onSubmit={continueToNextStep}>
      {step === 1 && <div className="user-booking-form-grid">
        <section className="user-booking-form-card">
          <header><h2>Event & Organizer Information</h2><p>Provide the core details of your organization or personal sports activity booking.</p></header>
          <div className="user-booking-fields">
            <label className="user-form-field"><span>Event / Activity Name</span><input value={form.title} onChange={event => update('title', event.target.value)} placeholder="Enter your event name" required /></label>
            <fieldset className="user-form-field user-booking-type-field"><legend>Booking For</legend><div className="user-booking-type-selector">
              {availableBookingTypes.map(type => {
                const disabled = type === 'Organization / Department' && !organizationEligible
                return <button type="button" key={type} disabled={disabled} className={form.bookingFor === type ? 'selected' : ''} onClick={() => { update('bookingFor', type); setNotice('') }}>{type}</button>
              })}
              {accountType === 'Student' && <button type="button" disabled className="user-type-unavailable">Faculty / Staff</button>}
            </div>{form.bookingFor === 'Organization / Department' && <small className="user-field-help">{user.organizationName || 'Your approved organization'} · {user.organizationRole || 'President'} access</small>}{!organizationEligible && accountType === 'Student' && <small className="user-field-help">Organization bookings require an active President or Vice President membership.</small>}</fieldset>
            <label className="user-form-field"><span>Purpose of Booking</span><textarea value={form.purpose} onChange={event => update('purpose', event.target.value)} placeholder="Explain the purpose of your booking" required /></label>
          </div>
        </section>
        <section className="user-booking-form-card user-schedule-form-card">
          <header><h2>Schedule</h2><p>Choose your requested date and time. Final availability is checked before submission.</p></header>
          <div className="user-booking-fields">
            <label className="user-form-field"><span>Date & Day to be Used</span><input type="date" value={form.date} onChange={event => update('date', event.target.value)} required /><small className="user-field-help">{dateLabel}</small></label>
            <div className="user-form-two-col">
              <label className="user-form-field"><span>Start Time</span><TimeInput12Hour value={form.startTime} onChange={value => update('startTime', value)} required /></label>
              <label className="user-form-field"><span>Expected End Time</span><TimeInput12Hour value={form.endTime} onChange={value => update('endTime', value)} required /></label>
              <label className="user-form-field"><span>Duration</span><input value={duration > 0 ? `${duration} ${duration === 1 ? 'hour' : 'hours'}` : 'Set times above'} readOnly /></label>
              <label className="user-form-field"><span>Expected Number of Participants</span><input type="number" min="1" value={form.attendees} onChange={event => update('attendees', event.target.value)} placeholder="e.g. 50" required /></label>
            </div>
          </div>
        </section>
      </div>}
      {step === 2 && <section className="user-booking-step-panel">
        <header><p className="user-booking-eyebrow">STEP 2 · SCHEDULE</p><h2>Confirm your requested schedule</h2><p>Review the date and time requested. Campus staff will confirm actual facility availability.</p></header>
        <div className="user-booking-summary-grid">
          <div><span>Requested date</span><strong>{dateLabel || '—'}</strong></div>
          <div><span>Requested time</span><strong>{formatTime(form.startTime)} – {formatTime(form.endTime)}</strong></div>
          <div><span>Duration</span><strong>{duration || 0} {duration === 1 ? 'hour' : 'hours'}</strong></div>
          <div><span>Participants</span><strong>{form.attendees || '—'} people</strong></div>
        </div>
        <label className="user-form-field user-booking-facility"><span>Facility</span><select value={facility} onChange={event => setFacility(event.target.value)}><option>Argao Campus Gymnasium</option></select></label>
        <div className="user-booking-info-note"><Icon name="fa-circle-info" /><span>Requested times are not confirmed until campus staff review the request. A booking is limited to a maximum of 4 hours.</span></div>
      </section>}
      {step === 3 && <section className="user-booking-step-panel">
        <header><p className="user-booking-eyebrow">STEP 3 · EQUIPMENT</p><h2>Request equipment</h2><p>Select any campus equipment needed for your activity. Equipment requests are optional.</p></header>
        <div className="user-booking-equipment-list">{[['Volleyball','fa-volleyball'],['Basketball','fa-basketball'],['Portable scoreboard','fa-stopwatch'],['Tables and chairs','fa-chair']].map(([name,icon]) => <label className="user-equipment-option" key={name}><span className="user-equipment-icon"><Icon name={icon} /></span><span className="user-equipment-name"><strong>{name}</strong><small>Availability is confirmed by campus staff</small></span><input type="checkbox" checked={Boolean(equipment[name])} onChange={event => setEquipment(current => ({ ...current, [name]: event.target.checked ? 1 : 0 }))} aria-label={`Request ${name}`} />{equipment[name] ? <input className="user-equipment-quantity" type="number" min="1" value={equipment[name]} onChange={event => setEquipment(current => ({ ...current, [name]: Math.max(1, Number(event.target.value)) }))} aria-label={`${name} quantity`} /> : null}</label>)}</div>
        <p className="user-booking-optional-note">You can continue without requesting equipment.</p>
      </section>}
      {step === 4 && <section className="user-booking-step-panel user-booking-review-panel">
        <header><p className="user-booking-eyebrow">STEP 4 · REVIEW & SUBMIT</p><h2>Review your booking request</h2><p>Check the details below and accept the facility terms before submitting.</p></header>
        <div className="user-booking-review-summary"><div><span>Event</span><strong>{form.title}</strong></div><div><span>Booking for</span><strong>{form.bookingFor}{form.bookingFor === 'Organization / Department' ? ` · ${user.organizationName || 'Your organization'}` : ''}</strong></div><div><span>Purpose</span><strong>{form.purpose}</strong></div><div><span>Schedule</span><strong>{dateLabel} · {formatTime(form.startTime)}–{formatTime(form.endTime)} ({duration} hours)</strong></div><div><span>Facility & participants</span><strong>{facility} · {form.attendees} participants</strong></div><div><span>Equipment</span><strong>{Object.entries(equipment).filter(([,quantity]) => quantity > 0).map(([name,quantity]) => `${name} × ${quantity}`).join(', ') || 'No equipment requested'}</strong></div></div>
        <div className="user-booking-rules"><h3>Facility rules and responsibilities</h3><p>Use only the approved schedule and facilities. Follow campus safety instructions and leave the facility clean and orderly.</p><p>Supervise attendees, take care of facilities and equipment, and report damage or incidents to campus staff.</p><p>Contact the campus administrator to request cancellation. Cancellation and refunds follow campus policy.</p>{accountType === 'Outsider' && <p>For outsider bookings, any rental fee is assessed after approval. Pay only through the campus cashier and wait for staff instructions.</p>}</div>
        <label className="user-booking-accept"><input type="checkbox" checked={acceptedRules} onChange={event => setAcceptedRules(event.target.checked)} /><span>I have read and accept the facility rules, responsibilities, and booking terms.</span></label>
      </section>}
      {notice && <p className="user-booking-notice" role="status">{notice}</p>}
      <div className="user-booking-actions"><button type="button" className="user-back-button" onClick={goBack}>Back</button><button type="submit" className="user-next-button">{step === 4 ? 'Submit Request' : 'Next'} <Icon name={step === 4 ? 'fa-paper-plane' : 'fa-arrow-right'} /></button></div>
    </form>
  </div>
}

function RowsTable({ rows, bookingRequests = false, operatorView = false }) {
  return <div className={`workspace-table-scroll${bookingRequests ? ' booking-requests-table-scroll' : ''}`} tabIndex={bookingRequests ? 0 : undefined} aria-label={bookingRequests ? 'Booking requests table. Scroll horizontally to view all columns.' : undefined}>
    <table className={`workspace-table${bookingRequests ? ' booking-requests-table' : ''}`}>
      {bookingRequests && <colgroup><col style={{ width: '24%' }} /><col style={{ width: '19%' }} /><col style={{ width: '39%' }} /><col style={{ width: '18%' }} /></colgroup>}
      <thead><tr><th scope="col">REQUEST</th><th scope="col">{operatorView ? 'BOOKING TYPE' : 'REQUESTED BY'}</th><th scope="col">DETAILS</th><th scope="col">STATUS</th></tr></thead>
      <tbody>{rows.map((row, index) => {
        return <tr key={`${row.title}-${index}`}>
          <td><strong className="booking-request-title" title={row.title}>{row.title}</strong></td>
          <td title={row.person}><span className="booking-request-person">{row.person}</span></td>
          {bookingRequests
            ? <><td><span className="booking-request-details" title={row.detail}>{row.detailPrimary ? <><span>{row.detailPrimary}</span><small>{row.detailSecondary}</small></> : <span>{row.detail}</span>}</span></td><td><span className={`workspace-status status-${statusClass(row.status)}`} title={row.status}><i />{row.status}</span></td></>
            : <><td>{row.detail}</td><td><span className={`workspace-status status-${statusClass(row.status)}`}><i />{row.status}</span></td></>}
        </tr>
      })}</tbody>
    </table>
  </div>
}

function CalendarPage({ role, preview }) {
  const [month, setMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1) })
  const [selectedDate, setSelectedDate] = useState(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` })
  const [liveBookings, setLiveBookings] = useState([])
  const [liveBlocks, setLiveBlocks] = useState([])
  const [operatorFacility, setOperatorFacility] = useState(null)
  const [calendarLoading, setCalendarLoading] = useState(role === 'Operator' && !preview)
  const [calendarError, setCalendarError] = useState('')
  const [blocksError, setBlocksError] = useState('')
  const monthName = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const startDate = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-01`
  const endDate = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`
  useEffect(() => {
    if (role !== 'Operator' || preview) return undefined
    let active = true
    setCalendarLoading(true)
    setCalendarError('')
    setBlocksError('')
    Promise.allSettled([
      apiRequest('/operator/operations/bookings'),
      apiRequest(`/operator/operations/calendar-blocks?startDate=${startDate}&endDate=${endDate}`),
    ]).then(([bookingsResult, blocksResult]) => {
      if (!active) return
      if (bookingsResult.status === 'fulfilled') setLiveBookings(Array.isArray(bookingsResult.value) ? bookingsResult.value : [])
      else setCalendarError(bookingsResult.reason?.message || 'Could not load the operations calendar.')
      if (blocksResult.status === 'fulfilled') setLiveBlocks(Array.isArray(blocksResult.value) ? blocksResult.value : [])
      else setBlocksError(blocksResult.reason?.message || 'Could not load facility closures.')
    }).finally(() => { if (active) setCalendarLoading(false) })
    return () => { active = false }
  }, [role, preview, startDate, endDate])
  useEffect(() => {
    if (role !== 'Operator' || preview) return undefined
    let active = true
    apiRequest('/operator/operations/facilities')
      .then(rows => { if (active) setOperatorFacility(Array.isArray(rows) ? rows[0] || null : null) })
      .catch(() => { if (active) setOperatorFacility(null) })
    return () => { active = false }
  }, [role, preview])
  const operatorCalendarEvents = role === 'Operator' && !preview
    ? [...liveBookings.flatMap(booking => {
      const schedules = booking.schedules?.length ? booking.schedules : booking.schedule ? [booking.schedule] : []
      return ['Confirmed', 'Ready'].includes(booking.bookingStatus) ? schedules.map(schedule => ({
        id: `${booking.bookingId}-${schedule.scheduleId || schedule.scheduleDate}`,
        date: schedule.scheduleDate.slice(0, 10),
        time: `${formatTime12Hour(schedule.startTime)}–${formatTime12Hour(schedule.endTime)}`,
        title: booking.bookingTitle,
        color: 'green',
        status: 'Approved',
      })) : []
    }), ...liveBlocks.flatMap(block => {
      if (!block.scheduledStartAt || !block.scheduledEndAt) return []
      const start = String(block.scheduledStartAt)
      const end = String(block.scheduledEndAt)
      return [{
        id: `block-${block.maintenanceId}`,
        date: start.slice(0, 10),
        time: `${formatTime12Hour(start.split('T')[1])}–${formatTime12Hour(end.split('T')[1])}`,
        title: block.publicReason || 'Facility closure',
        detail: block.publicDescription,
        color: 'red',
        status: 'Blocked',
      }]
    })]
    : []
  const calendarEvents = role === 'Operator' && !preview ? operatorCalendarEvents : previewEvents.map(event => ({ ...event, date: `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(event.day).padStart(2, '0')}` }))
  const events = calendarEvents.filter(event => event.date === selectedDate)
  const campusUser = role === 'User'
  const shiftMonth = amount => { const next = new Date(month.getFullYear(), month.getMonth() + amount, 1); setMonth(next); setSelectedDate(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`) }
  return <>
    <PageHeading title={campusUser ? 'Find a facility time' : 'Facility calendar'} description={campusUser ? 'Check the gymnasium schedule before requesting a booking.' : 'Review approved reservations and facility activity.'} action={campusUser ? <button className="workspace-primary-button" onClick={() => window.alert('Booking requests will be connected to the booking API.') }><Icon name="fa-plus" /> Request booking</button> : null} />
    {(preview || campusUser) && <PreviewNotice />}
    <section className="workspace-panel calendar-panel">
      <div className="calendar-toolbar"><div><h2>{monthName}</h2><span>{operatorFacility?.facilityName || 'Argao Campus Gymnasium'}{operatorFacility?.capacity ? ` · Capacity ${operatorFacility.capacity}` : ''}{operatorFacility?.facilityStatus ? ` · ${operatorFacility.facilityStatus}` : ''}</span></div><div className="calendar-controls"><button className="workspace-icon-button" aria-label="Previous month" onClick={() => shiftMonth(-1)}><Icon name="fa-chevron-left" /></button><button className="calendar-today" onClick={() => { const now = new Date(); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSelectedDate(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`) }}>Today</button><button className="workspace-icon-button" aria-label="Next month" onClick={() => shiftMonth(1)}><Icon name="fa-chevron-right" /></button></div></div>
      <FacilityCalendarGrid month={month} events={calendarEvents} selectedDate={selectedDate} onSelectDate={setSelectedDate} label="Facility calendar" />
      <div className="calendar-legend"><span><i className="event-dot event-green" /> Approved</span>{(role !== 'Operator' || !preview) && <span><i className="event-dot event-red" /> Blocked / maintenance</span>}{role !== 'Operator' && <span><i className="event-dot event-amber" /> Awaiting review</span>}</div>
    </section>
    <section className="workspace-panel selected-date-panel"><div className="workspace-panel-heading"><div><h2>{new Date(`${selectedDate}T12:00:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })} schedule</h2><p>Items for the selected date</p></div></div>{events.length ? <div className="selected-event-list">{events.map((event, eventIndex) => <div key={event.id || `${event.title}-${eventIndex}`} className="selected-event"><span className={`event-dot event-${event.color || (event.status === 'Blocked' ? 'red' : 'green')}`} /><strong>{event.time || ''}</strong><span>{event.title}{event.detail ? <small>{event.detail}</small> : null}</span><span className={`workspace-status status-${event.status === 'Blocked' ? 'danger' : role === 'Operator' && !preview ? 'success' : 'warning'}`}><i />{event.status || (role === 'Operator' && !preview ? 'Approved' : 'Preview')}</span></div>)}</div> : <div className="workspace-empty compact-empty"><span className="empty-state-icon"><Icon name="fa-calendar-day" /></span><strong>{role === 'Operator' && !preview ? calendarError ? 'Calendar unavailable' : calendarLoading ? 'Loading schedule…' : 'No bookings or closures on this date' : 'No preview events on this date'}</strong><span>{calendarError || blocksError || (role === 'Operator' && !preview ? 'Confirmed bookings and facility closures for the selected date appear here.' : 'Live facility slots will appear when the calendar API is connected.')}</span></div>}</section>
    {role === 'Operator' && blocksError && events.length > 0 && <p className="calendar-role-note" role="status">{blocksError} Confirmed bookings are still shown.</p>}
    <p className="calendar-role-note">{role === 'Admin' ? 'Admin view: manage the campus-wide facility schedule.' : role === 'Operator' ? 'This calendar shows confirmed bookings and facility closures. Payment verification and closure changes are handled by Admin.' : 'Availability shown is a preview. Booking requests will be checked by the system before submission.'}</p>
  </>
}

function AccountsPage({ users, loading, error, query, onQuery, preview }) {
  const visible = users.filter(item => `${item.fullName} ${item.email} ${item.accountType} ${item.role}`.toLowerCase().includes(query.toLowerCase()))
  return <>
    <PageHeading title="User accounts" description="Review registered accounts and access roles." />
    <section className="workspace-panel list-panel">
      <div className="workspace-panel-heading"><div><h2>All accounts <span className="workspace-count">{loading ? '…' : users.length}</span></h2><p>{preview ? 'Example accounts for the frontend preview' : 'Live data from the authentication service'}</p></div><label className="workspace-search"><Icon name="fa-magnifying-glass" /><input value={query} onChange={event => onQuery(event.target.value)} placeholder="Search accounts" /></label></div>
      {error ? <div className="workspace-empty"><Icon name="fa-circle-exclamation" />{error}</div> : loading ? <div className="workspace-empty"><span className="workspace-spinner" />Loading accounts…</div> : visible.length ? <div className="workspace-table-scroll"><table className="workspace-table accounts-table"><thead><tr><th>USER</th><th>ACCOUNT TYPE</th><th>PROGRAM / DEPARTMENT</th><th>ACCESS ROLE</th><th>STATUS</th></tr></thead><tbody>{visible.map(item => <tr key={item.userId}><td><span className="workspace-person"><span className="person-avatar">{initials(item.fullName)}</span><span><strong>{item.fullName}</strong><small>{item.email}</small></span></span></td><td>{item.accountType}</td><td>{item.programDepartment || '—'}</td><td><span className="role-chip">{item.role}</span></td><td><span className={`workspace-status status-${statusClass(item.accountStatus)}`}><i />{item.accountStatus}</span></td></tr>)}</tbody></table></div> : <div className="workspace-empty"><span className="empty-state-icon"><Icon name="fa-users" /></span><strong>{users.length ? 'No matching accounts' : 'No accounts yet'}</strong><span>{users.length ? 'Try another search.' : 'Registered users will appear here.'}</span></div>}
    </section>
  </>
}

function DataPage({ section, role, preview }) {
  const [query, setQuery] = useState('')
  const details = pageDetails[section] || ['Workspace', 'Manage your campus facility operations.']
  const rows = previewRows[section] || []
  const filteredRows = rows.filter(row => `${row.title} ${row.person} ${row.detail} ${row.status}`.toLowerCase().includes(query.toLowerCase()))
  const emptyNote = rowsForEmpty[section]
  if (role === 'Operator' && section === 'reports') return <OperatorReportsPage preview={preview} />
  if (role === 'Operator' && ['maintenance', 'payments', 'announcements', 'notifications'].includes(section)) {
    return <>
      <PageHeading title={details[0]} description={details[1]} />
      <section className="workspace-panel operator-module-unavailable"><span className="empty-state-icon"><Icon name={sectionsIcon(section)} /></span><h2>{details[0]} workflow not connected</h2><p>This section does not have a live operations workflow in the current app yet. It needs supporting records and API actions before it can show or update real information.</p></section>
    </>
  }
  return <>
    <PageHeading title={details[0]} description={details[1]} action={['bookings','facilities','equipment','maintenance','announcements'].includes(section) ? <button className="workspace-primary-button" onClick={() => window.alert('This action will be connected to the API after the backend module is ready.')}><Icon name="fa-plus" /> Add new</button> : null} />
    <PreviewNotice />
    <section className="workspace-panel list-panel">
      <div className="workspace-panel-heading"><div><h2>{details[0]} <span className="workspace-count">{rows.length}</span></h2><p>Example records for frontend planning</p></div><label className="workspace-search"><Icon name="fa-magnifying-glass" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search this page" /></label></div>
      {filteredRows.length ? <RowsTable rows={filteredRows} /> : <div className="workspace-empty"><span className="empty-state-icon"><Icon name={sectionsIcon(section)} /></span><strong>{rows.length ? 'No matching records' : 'No records to show yet'}</strong><span>{emptyNote || 'This screen will display live records after its API and database features are connected.'}</span></div>}
    </section>
    {section === 'organizations' && role === 'Admin' && <div className="organization-hint"><Icon name="fa-circle-info" /><span>PARSERS, Technocrats, and The Equationers are available for student requests. Assign an active faculty adviser to each organization to review pending applications.</span></div>}
    {section === 'my-organizations' && <div className="organization-hint"><Icon name="fa-circle-info" /><span>Only active organization Presidents and Vice Presidents can submit bookings for an organization. Membership and permissions are confirmed by the system.</span></div>}
  </>
}

function sectionsIcon(section) {
  return ({ organizations: 'fa-people-group', facilities: 'fa-building', accounts: 'fa-users', payments: 'fa-money-check-dollar', maintenance: 'fa-screwdriver-wrench', equipment: 'fa-volleyball', announcements: 'fa-bullhorn', notifications: 'fa-bell', feedback: 'fa-comment-dots', audit: 'fa-clock-rotate-left', settings: 'fa-gear' })[section] || 'fa-layer-group'
}

export default function OperationsWorkspace({ role, user, onLogout, preview = false, sectionsOverride, adminUsers = [], adminUsersLoading = false, adminUsersError = '', activeMembers = null }) {
  const sections = sectionsOverride || userSections
  const [workspaceUser, setWorkspaceUser] = useState(user)
  const [activeSection, setActiveSection] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [userQuery, setUserQuery] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [profileView, setProfileView] = useState('overview')
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0)

  useEffect(() => {
    if (role !== 'Operator' || preview) return undefined
    let active = true
    const refreshUnreadCount = async () => {
      try {
        const items = await apiRequest('/notifications/mine')
        if (active) setUnreadNotificationCount((Array.isArray(items) ? items : []).filter(item => !item.isRead).length)
      } catch { /* Keep the last known count when the notification service is temporarily unavailable. */ }
    }
    refreshUnreadCount()
    const interval = window.setInterval(refreshUnreadCount, 30000)
    return () => { active = false; window.clearInterval(interval) }
  }, [role, preview])

  const navigate = id => { setActiveSection(id); setMenuOpen(false) }
  const selectedSection = useMemo(() => sections.some(item => item.id === activeSection) ? activeSection : 'overview', [sections, activeSection])
  let page
  if (selectedSection === 'overview' && role === 'User') page = <UserOverview user={user} preview={preview} onNavigate={navigate} />
  else if (selectedSection === 'book' && role === 'User') page = <UserBookDetails user={user} preview={preview} onBack={() => navigate('overview')} onNavigate={navigate} />
  else if (selectedSection === 'overview') page = <Overview role={role} user={workspaceUser} users={adminUsers} usersLoading={adminUsersLoading} activeMembers={activeMembers} onNavigate={navigate} preview={preview} />
  else if (selectedSection === 'bookings' && role === 'Operator') page = <OperatorBookingsPage preview={preview} searchQuery={searchQuery} />
  else if (selectedSection === 'calendar') page = <CalendarPage role={role} preview={preview} />
  else if (selectedSection === 'equipment' && role === 'Operator') page = <OperatorEquipmentPage preview={preview} searchQuery={searchQuery} />
  else if (selectedSection === 'maintenance' && role === 'Operator' && !preview) page = <OperatorMaintenancePage query={searchQuery} />
  else if (selectedSection === 'notifications' && role === 'Operator' && !preview) page = <NotificationsPage preview={false} notifications={[]} onLiveUnreadChange={setUnreadNotificationCount} query={searchQuery} />
  else if (selectedSection === 'accounts' && role === 'Admin') page = <AccountsPage users={adminUsers} loading={adminUsersLoading} error={adminUsersError} query={userQuery} onQuery={setUserQuery} preview={preview} />
  else if (selectedSection === 'profile') page = <Profile user={workspaceUser} preview={preview} onUserUpdate={updated => setWorkspaceUser(current => ({ ...current, ...updated }))} view={profileView} setView={setProfileView} role={role} />
  else page = <DataPage section={selectedSection} role={role} preview={preview} />

  const profileTitle = profileView === 'details' ? 'Change Details' : 'My Profile'
  return <DashboardLayout user={workspaceUser} role={role} sections={sections} activeSection={selectedSection} onNavigate={navigate} onLogout={onLogout} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen(open => !open)} preview={preview} notificationCount={role === 'Operator' ? unreadNotificationCount : 0} searchQuery={searchQuery} onSearchChange={setSearchQuery} pageTitleOverride={selectedSection === 'profile' ? profileTitle : undefined}>{page}</DashboardLayout>
}
