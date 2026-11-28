import { useEffect, useState } from 'react'
import { apiRequest } from '../services/authApi'
import '../styles/AdminDashboard.css'

const navigation = [
  { id: 'overview', label: 'Overview', icon: 'fa-house' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'bookings', label: 'Booking Requests', icon: 'fa-clipboard-list' },
  { id: 'users', label: 'Users', icon: 'fa-users' },
  { id: 'maintenance', label: 'Maintenance Reports', icon: 'fa-screwdriver-wrench' },
  { id: 'analytics', label: 'Analytics', icon: 'fa-chart-column' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'settings', label: 'Profile/Settings', icon: 'fa-user-gear' },
]

const previewUsers = [
  { userId: 'preview-1', fullName: 'Alex Student', email: 'alex.student@example.invalid', accountType: 'Student', programDepartment: 'BSIT', role: 'Member', accountStatus: 'Active' },
  { userId: 'preview-2', fullName: 'Jamie Leader', email: 'jamie.leader@example.invalid', accountType: 'Student', programDepartment: 'BSIT', role: 'Member', accountStatus: 'Active' },
  { userId: 'preview-3', fullName: 'Taylor Faculty', email: 'taylor.faculty@example.invalid', accountType: 'Faculty / Staff', programDepartment: 'CITE', role: 'Operator', accountStatus: 'Active' },
  { userId: 'preview-4', fullName: 'Morgan Outsider', email: 'morgan.outsider@example.invalid', accountType: 'Outsider', programDepartment: '', role: 'Member', accountStatus: 'PendingVerification' },
]

const sampleRequests = [
  { id: 'request-1', title: 'General Recreation Tryouts', organization: 'Campus Recreation', detail: 'Schedule pending confirmation' },
  { id: 'request-2', title: 'Mental Health Month Culminating', organization: 'SASO', detail: 'Oct 29, 2026 · 8:00 AM - 5:00 PM' },
  { id: 'request-3', title: 'Cyber Days 2026', organization: 'BSIT Department', detail: 'Nov 15-17, 2026 · 8:00 AM - 6:00 PM' },
]

const confirmedEvents = [
  { time: '1 PM', title: 'P.E. Class Arnis Practice', detail: 'Instructed by Prof. A. Gadayan' },
]

const archiveTabs = ['Approved Slots (42)', 'Rejected Log', 'Cancelled', 'Completed']

const archiveRows = [
  { code: 'RQ-2049', event: 'LHO Badminton Cup Finals', requester: 'Maria Santos', facility: 'Kalampusan Gym', schedule: 'Nov 7, 2026\n2:00 PM-6:00 PM', booking: 'Approved', payment: 'Unpaid\n₱15,000 due' },
  { code: 'RQ-2041', event: 'Org General Assembly', requester: 'John Christian', facility: 'Kalampusan Gym', schedule: 'Nov 19, 2026\n1:00 PM-5:00 PM', booking: 'Approved', payment: 'Not Applicable' },
  { code: 'RQ-1982', event: 'PE Varsity Practice Lineup', requester: 'Prof. J. Tecson', facility: 'Kalampusan Gym', schedule: 'Nov 22, 2026\n8:00 AM-12:00 PM', booking: 'Approved', payment: 'Not Applicable' },
]

const maintenanceReports = [
  { reporter: 'Jordan Reyes', report: '—', category: 'Electrical', priority: 'Medium', status: 'Pending' },
  { reporter: 'Mika Santos', report: 'Suggestion: More water dispensers', category: 'Suggestion', priority: '—', status: 'Reviewed' },
  { reporter: 'Sam Rivera', report: '—', category: 'Equipment', priority: 'High', status: 'In Progress' },
  { reporter: 'Casey Dela Cruz', report: '—', category: 'Electrical', priority: 'High', status: 'Pending' },
  { reporter: 'Alex Morgan', report: '—', category: 'Plumbing', priority: 'Medium', status: 'Pending' },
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
  bookings: 'Scheduling & Booking Archives',
  users: 'User Account Management',
  maintenance: 'Maintenance & Facility Issues',
  analytics: 'Reports & Analytics',
  notifications: 'Administrative Notifications',
  settings: 'Admin Profile & Settings',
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
  if (value === 'pending' || value === 'under review') return 'is-warning'
  return 'is-neutral'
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

function BookingRequests({ requests, requestStatuses, preview, onAction, compact = false }) {
  return <section className={`admin-card admin-bookings-card ${compact ? 'is-compact' : ''}`}>
    <header className="admin-card-heading">
      <div>
        <h2>Recent Booking Requests</h2>
        <p>Example requests · Booking API not connected</p>
      </div>
      <button className="admin-link-button" onClick={() => onAction('bookings')}>Manage All</button>
    </header>
    <div className="admin-request-list">
      {requests.length ? requests.map(request => {
        const status = requestStatuses[request.id] || 'Pending'
        return <article className="admin-request-row" key={request.id}>
          <div className="admin-request-details">
            <strong>{request.title}</strong>
            <span>{request.organization} <i /> {request.detail}</span>
          </div>
          <span className={`admin-status ${statusClass(status)}`}>{status}</span>
          <div className="admin-request-actions">
            <button type="button" className="admin-reject-button" disabled={!preview} onClick={() => onAction(request.id, 'Rejected')}>Reject</button>
            <button type="button" className="admin-approve-button" disabled={!preview} onClick={() => onAction(request.id, 'Approved')}>Approve</button>
          </div>
        </article>
      }) : <p className="admin-empty-message">No requests match your search.</p>}
    </div>
  </section>
}

function UsersSection({ users, loading, error, query, onNotice }) {
  const [filter, setFilter] = useState('All Accounts')
  const filters = ['All Accounts', 'Students', 'Faculty', 'Admin', 'Outsider']
  const students = users.filter(account => account.accountType?.toLowerCase() === 'student').length
  const faculty = users.filter(account => ['facultystaff', 'faculty / staff', 'faculty'].includes(account.accountType?.toLowerCase())).length
  const admins = users.filter(account => account.role?.toLowerCase() === 'admin').length
  const filteredUsers = users.filter(account => {
    const matchesQuery = `${account.fullName} ${account.email} ${account.accountType} ${account.role} ${account.programDepartment}`.toLowerCase().includes(query.toLowerCase())
    const type = account.accountType?.toLowerCase()
    const role = account.role?.toLowerCase()
    const matchesFilter = filter === 'All Accounts'
      || (filter === 'Students' && type === 'student')
      || (filter === 'Faculty' && ['facultystaff', 'faculty / staff', 'faculty'].includes(type))
      || (filter === 'Admin' && role === 'admin')
      || (filter === 'Outsider' && type === 'outsider')
    return matchesQuery && matchesFilter
  })

  return <>
    <section className="admin-user-metrics">
      <MetricCard label="Total Users" value={loading ? '…' : users.length.toLocaleString()} note="Live account records" tone="dark" />
      <MetricCard label="Students Registered" value={loading ? '…' : students.toLocaleString()} note="Student accounts" tone="green" />
      <MetricCard label="Faculty Members" value={loading ? '…' : faculty.toLocaleString()} note="Faculty / staff" tone="blue" />
      <MetricCard label="Admin Accounts" value={loading ? '…' : admins.toLocaleString()} note="Authorized admins" tone="gold" />
    </section>
    <section className="admin-card admin-table-card admin-users-card">
      <div className="admin-user-toolbar">
        <div className="admin-user-filters">{filters.map(item => <button key={item} className={filter === item ? 'is-active' : ''} onClick={() => setFilter(item)}>{item}</button>)}</div>
        <button className="admin-primary-button" onClick={() => onNotice('Account creation is not connected yet. Use the registration flow to create accounts.')}>＋ Add Account</button>
      </div>
      {error ? <p className="admin-empty-message" role="alert">{error}</p> : loading ? <p className="admin-empty-message">Loading users…</p> : filteredUsers.length ? <div className="admin-table-scroll">
        <table className="admin-users-table">
          <thead><tr><th>User / Student Name</th><th>Email Address</th><th>Account Type</th><th>Department / Affiliation</th><th>Status</th><th>Date Joined</th><th>Actions</th></tr></thead>
          <tbody>{filteredUsers.map(account => <tr key={account.userId}>
            <td><span className="admin-user-cell"><span className="admin-user-avatar">{initials(account.fullName)}</span><strong>{account.fullName}</strong></span></td>
            <td>{account.email}</td>
            <td><span className={`admin-type-badge type-${account.accountType?.toLowerCase().replace(/[^a-z]+/g, '-')}`}>{account.accountType === 'FacultyStaff' ? 'Faculty' : account.accountType}</span></td>
            <td>{account.programDepartment || '—'}</td>
            <td><span className={`admin-status ${statusClass(account.accountStatus)}`}>{account.accountStatus}</span></td>
            <td>{account.createdAtUtc?.slice(0, 10) || '—'}</td>
            <td><span className="admin-row-actions"><button aria-label={`View ${account.fullName}`} onClick={() => onNotice(`Account details for ${account.fullName} are read-only.`)}><Icon name="fa-eye" /></button><button aria-label={`Account status action for ${account.fullName}`} onClick={() => onNotice('Account status changes are not connected yet.')}><Icon name="fa-ban" /></button></span></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="admin-empty-message">No users match this filter.</p>}
    </section>
  </>
}

function CalendarSection({ preview }) {
  const [month, setMonth] = useState(() => {
    const date = new Date()
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })
  const [selectedDay, setSelectedDay] = useState(19)
  const [recurring, setRecurring] = useState(false)
  const [blockDate, setBlockDate] = useState(() => {
    const date = new Date()
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-19`
  })
  const [blockNotice, setBlockNotice] = useState('')
  const [blockedDays, setBlockedDays] = useState([])
  const monthLabel = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const events = [
    { day: 2, label: 'Gymnasium Repairs', type: 'blocked' },
    { day: 4, label: 'Recreation Cup', type: 'booked' },
    { day: 8, label: 'Upper Gym Maintenance', type: 'blocked' },
    { day: 9, label: 'Court Maintenance', type: 'blocked' },
    { day: 16, label: 'PE Varsity Practice', type: 'booked' },
    { day: 19, label: 'Gym Slot Block', type: 'blocked' },
  ]
  const shiftMonth = amount => {
    const nextMonth = new Date(month.getFullYear(), month.getMonth() + amount, 1)
    setMonth(nextMonth)
    setSelectedDay(1)
    setBlockDate(`${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-01`)
  }
  const applyBlock = event => {
    event.preventDefault()
    if (preview) {
      setBlockedDays(current => [...new Set([...current, blockDate])])
      setBlockNotice('Schedule block added to this preview only.')
    } else {
      setBlockNotice('Calendar API is not connected. This schedule block was not saved.')
    }
  }

  return <div className="admin-calendar-layout">
    <section className="admin-card admin-calendar-card">
      <header className="admin-calendar-toolbar">
        <div className="admin-month-controls"><button aria-label="Previous month" onClick={() => shiftMonth(-1)}>‹</button><h2>{monthLabel}</h2><button aria-label="Next month" onClick={() => shiftMonth(1)}>›</button></div>
        <div className="admin-calendar-legend"><span><i className="legend-booked" />Booked</span><span><i className="legend-blocked" />Blocked Slot</span></div>
      </header>
      <div className="admin-calendar-week">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day}>{day}</span>)}</div>
      <div className="admin-calendar-grid">
        {Array.from({ length: firstDay }, (_, index) => <span className="admin-calendar-blank" key={`blank-${index}`} />)}
        {Array.from({ length: daysInMonth }, (_, index) => {
          const day = index + 1
          const eventsForDay = events.filter(item => item.day === day)
          const dateKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const isBlocked = blockedDays.includes(dateKey)
          return <button type="button" key={day} onClick={() => { setSelectedDay(day); setBlockDate(`${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`) }} className={`admin-calendar-day ${selectedDay === day ? 'is-selected' : ''} ${isBlocked ? 'is-blocked' : ''}`}>
            <span>{day}</span>{eventsForDay.map(item => <small key={item.label} className={`calendar-event-${item.type}`}>{item.label}</small>)}{isBlocked && <small className="calendar-event-blocked">Schedule Block</small>}
          </button>
        })}
      </div>
      <p className="admin-section-note">Select a date to review or block its schedule. Live reservations will load when the calendar service is connected.</p>
    </section>
    <form className="admin-card admin-block-form" onSubmit={applyBlock}>
      <h2>Block Gym Time Slot</h2>
      <p>Prevent any organization or student from submitting reservation requests for specified dates.</p>
      <label className="admin-switch-row">Recurring Block<input type="checkbox" checked={recurring} onChange={event => setRecurring(event.target.checked)} /><span /></label>
      <label className="admin-field">Block Duration<input type="date" value={blockDate} onChange={event => setBlockDate(event.target.value)} required /></label>
      <div className="admin-time-fields">
        <label className="admin-field">Start Time<input type="time" defaultValue="08:00" required /></label>
        <label className="admin-field">End Time<input type="time" defaultValue="17:00" required /></label>
      </div>
      <label className="admin-field">Reason for Blocking<select defaultValue="PTA Meeting"><option>PTA Meeting</option><option>Maintenance</option><option>Campus Event</option><option>Other</option></select></label>
      {blockDate.endsWith('-19') && <div className="admin-conflict-warning"><strong><Icon name="fa-circle-exclamation" /> Conflict Warning</strong><span>Booking Conflict Found: “Organization General Assembly” is scheduled on the selected date, 8:00 AM to 12:00 PM.</span></div>}
      {blockNotice && <p className="admin-form-notice" role="status">{blockNotice}</p>}
      <button className="admin-primary-button" type="submit">Apply Schedule Block</button>
    </form>
  </div>
}

function BookingArchive({ query, onNotice }) {
  const [activeTab, setActiveTab] = useState(archiveTabs[0])
  const [paymentFilter, setPaymentFilter] = useState('All payment statuses')
  const tabStatus = activeTab.startsWith('Rejected') ? 'Rejected' : activeTab === 'Cancelled' ? 'Cancelled' : activeTab === 'Completed' ? 'Completed' : 'Approved'
  const records = activeTab.startsWith('Approved')
    ? archiveRows
    : archiveRows.slice(0, 2).map(row => ({ ...row, booking: tabStatus }))
  const filteredRecords = records.filter(row => {
    const matchesSearch = `${row.code} ${row.event} ${row.requester} ${row.facility} ${row.schedule}`.toLowerCase().includes(query.toLowerCase())
    const payment = row.payment.toLowerCase()
    const matchesPayment = paymentFilter === 'All payment statuses'
      || (paymentFilter === 'Unpaid' && payment.includes('unpaid'))
      || (paymentFilter === 'Paid' && payment.includes('paid') && !payment.includes('unpaid'))
      || (paymentFilter === 'Not Applicable' && payment.includes('not applicable'))
    return matchesSearch && matchesPayment
  })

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
            <td><button className="admin-review-button" onClick={() => onNotice(`Review for ${row.code} is not connected to a booking service yet.`)}>Review</button></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="admin-empty-message">No archived bookings match these filters.</p>}
    </div>
    <div className="admin-table-pagination"><span>Showing 1-{filteredRecords.length} of {activeTab.startsWith('Approved') ? '42' : filteredRecords.length} archived bookings</span><div><button aria-label="Previous page" disabled>‹</button><button aria-label="Next page" disabled>›</button></div></div>
    <p className="admin-section-note">Example booking records · Booking API not connected. Payment filters: Unpaid · Not Applicable.</p>
  </section>
}

function MaintenanceSection({ query, onNotice }) {
  const visibleReports = maintenanceReports.filter(report => `${report.reporter} ${report.report} ${report.category} ${report.priority} ${report.status}`.toLowerCase().includes(query.toLowerCase()))

  return <div className="admin-maintenance-layout">
    <section className="admin-card admin-maintenance-table-card">
      <header className="admin-card-heading"><div><h2>Feedback & Facility Issues</h2><p>Example reports · Maintenance API not connected</p></div></header>
      <div className="admin-table-scroll">
        <table className="admin-maintenance-table">
          <thead><tr><th>Reporter</th><th>Report / Feedback</th><th>Category</th><th>Priority</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{visibleReports.map(report => <tr key={`${report.reporter}-${report.category}`}>
            <td>{report.reporter}</td><td>{report.report}</td><td>{report.category}</td>
            <td><span className={`priority-badge ${priorityClass(report.priority)}`}>{report.priority}</span></td>
            <td>{report.status}</td><td><button className="admin-review-button" onClick={() => onNotice(`Maintenance report from ${report.reporter} is sample data; task assignment is not connected.`)}>{report.status === 'Reviewed' ? 'View' : 'Assign'}</button></td>
          </tr>)}</tbody>
        </table>
        {!visibleReports.length && <p className="admin-empty-message">No reports match your search.</p>}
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
    {!visibleNotifications.length && <p className="admin-empty-message">No notifications to display.</p>}</div>
  </section>
}

function SettingsSection({ user, onNotice }) {
  const [email, setEmail] = useState(user.email || '')
  const [policies, setPolicies] = useState({ autoApproval: true, bookingLimits: true, waiverRequired: false, weekendAccess: true })
  const togglePolicy = id => setPolicies(current => ({ ...current, [id]: !current[id] }))
  const policyRows = [
    ['autoApproval', 'PE Auto-Approval', 'Skip physical coordination approval for scheduled department activities.'],
    ['bookingLimits', 'Limit Bookings', 'Block student accounts from securing more than 2 slots in a single week.'],
    ['waiverRequired', 'Require Waiver', 'Force users to accept gym safety codes on mobile prior to checking in.'],
    ['weekendAccess', 'Weekend Access', 'Lock or unlock scheduling facilities for general campus sports activities.'],
  ]

  return <form className="admin-settings-page" onSubmit={event => { event.preventDefault(); onNotice('Profile and policy settings are not connected to the server yet.') }}>
    <section className="admin-card admin-profile-card">
      <span className="admin-profile-photo">{initials(user.fullName)}</span>
      <div><h2>{user.fullName}</h2><span className="admin-coordinator-badge">FACILITY COORDINATOR</span><p>Employee Identification ID: {user.userId || 'Preview account'}</p><small>Office of Facilities, Engineering, & Grounds Administration · Argao Campus</small></div>
    </section>
    <div className="admin-settings-grid">
      <section className="admin-card admin-security-card">
        <h2>System Security & Portal Keys</h2>
        <label className="admin-field">Administrator Assigned Email<input type="email" value={email} onChange={event => setEmail(event.target.value)} /></label>
        <label className="admin-field">Change Password<input type="password" placeholder="Enter a new password" autoComplete="new-password" /></label>
        <label className="admin-field">Security Verification Code<input type="text" placeholder="Enter verification code if prompted" /></label>
        <label className="admin-field">System Maintenance Window<select defaultValue="Daily Automatic Sync (12:00 AM)"><option>Daily Automatic Sync (12:00 AM)</option><option>Weekly Sync (Sunday 12:00 AM)</option></select></label>
      </section>
      <section className="admin-card admin-policy-card">
        <h2>Operational Policy Overrides</h2>
        {policyRows.map(([id, title, detail]) => <label className="admin-policy-row" key={id}><span><strong>{title}</strong><small>{detail}</small></span><input type="checkbox" checked={policies[id]} onChange={() => togglePolicy(id)} /><i /></label>)}
      </section>
    </div>
    <div className="admin-settings-footer"><span>Last backup successfully archived: Today, 12:00 AM (124 KB SQL File)</span><button className="admin-primary-button" type="submit">Save Changes</button></div>
  </form>
}

export default function AdminDashboard({ user, onLogout, preview = false }) {
  const [currentYear] = useState(() => new Date().getFullYear())
  const [users, setUsers] = useState(() => preview ? previewUsers : [])
  const [usersLoading, setUsersLoading] = useState(() => !preview)
  const [usersError, setUsersError] = useState('')
  const [activeSection, setActiveSection] = useState('overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [requestStatuses, setRequestStatuses] = useState({})
  const [notifications, setNotifications] = useState(initialNotifications)
  const [notice, setNotice] = useState('')
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (preview) return undefined
    apiRequest('/admin/users')
      .then(data => { if (!cancelled) setUsers(Array.isArray(data) ? data : []) })
      .catch(error => { if (!cancelled) setUsersError(error.message) })
      .finally(() => { if (!cancelled) setUsersLoading(false) })
    return () => { cancelled = true }
  }, [preview])

  const activeUsers = users.filter(account => account.accountStatus?.toLowerCase() === 'active').length
  const visibleRequests = sampleRequests.filter(request => `${request.title} ${request.organization} ${request.detail}`.toLowerCase().includes(searchQuery.toLowerCase()))
  const unreadNotifications = notifications.filter(item => item.unread).length
  const navigate = section => {
    setActiveSection(section)
    setMenuOpen(false)
    setNotice('')
  }
  const handleRequestAction = (requestId, action) => {
    if (requestId === 'bookings') {
      navigate('bookings')
      return
    }
    if (!preview) {
      setNotice('Booking actions will be available when the booking API is connected.')
      return
    }
    setRequestStatuses(current => ({ ...current, [requestId]: action }))
  }
  const handleNotificationRead = id => setNotifications(current => current.map(item => item.id === id ? { ...item, unread: false } : item))

  let sectionContent
  if (activeSection === 'overview') sectionContent = <>
    <section className="admin-welcome-banner">
      <h2>System Overview • CTU Argao Gym Coordinator</h2>
      <p>Manage reservation requests, monitor schedules, catalog equipment returns, and oversee facility maintenance from this main panel.</p>
    </section>
    <section className="admin-metrics" aria-label="System summary">
      <MetricCard label="Total Bookings (Monthly)" value={preview ? '42 Approved' : '—'} note={preview ? '+12% vs Oct' : 'Booking API not connected'} tone="green" />
      <MetricCard label="Pending Requests" value={preview ? '8 Pending' : '—'} note={preview ? 'Action Required' : 'Booking API not connected'} tone="gold" />
      <MetricCard label="Active Users" value={usersLoading ? '…' : `${formatCount(activeUsers)} Users`} note={usersError ? 'Account data unavailable' : 'Verified users'} tone="dark" />
      <MetricCard label="Active Maintenance Issues" value={preview ? '3 Open Issues' : '—'} note={preview ? '1 Critical' : 'Maintenance API not connected'} tone="red" />
    </section>
    <div className="admin-overview-grid">
      <BookingRequests requests={visibleRequests} requestStatuses={requestStatuses} preview={preview} onAction={handleRequestAction} />
      <div className="admin-overview-aside">
        <section className="admin-card admin-confirmed-card">
          <header className="admin-card-heading"><div><h2>Confirmed Today</h2>{!preview && <p>Example schedule · Calendar API not connected</p>}</div></header>
          <div className="admin-confirmed-event">{confirmedEvents.map(event => <article key={event.title}>
            <strong>{event.time}</strong><span><b>{event.title}</b><small>{event.detail}</small></span>
          </article>)}</div>
        </section>
        <section className="admin-alert-card">
          <h2><Icon name="fa-circle-exclamation" /> System Alerts{preview ? ' (1)' : ''}</h2>
          <p>{preview ? <><strong>CRITICAL:</strong> Low badminton shuttlecock stock remaining. Athletics Office requests immediate procurement review ahead of CTU System Meet.</> : 'Sample alert only. Inventory and maintenance updates will appear when those APIs are connected.'}</p>
        </section>
      </div>
    </div>
  </>
  else if (activeSection === 'bookings') sectionContent = <BookingArchive query={searchQuery} onNotice={setNotice} />
  else if (activeSection === 'users') sectionContent = <UsersSection users={users} loading={usersLoading} error={usersError} query={searchQuery} onNotice={setNotice} />
  else if (activeSection === 'calendar') sectionContent = <CalendarSection preview={preview} />
  else if (activeSection === 'maintenance') sectionContent = <MaintenanceSection query={searchQuery} onNotice={setNotice} />
  else if (activeSection === 'analytics') sectionContent = <AnalyticsSection onNotice={setNotice} />
  else if (activeSection === 'notifications') sectionContent = <NotificationsSection notifications={notifications} onClear={() => setNotifications([])} onMarkAllRead={() => setNotifications(current => current.map(item => ({ ...item, unread: false })))} onToggleRead={handleNotificationRead} query={searchQuery} preview={preview} />
  else sectionContent = <SettingsSection user={user} onNotice={setNotice} />

  return <main className="admin-dashboard">
    {menuOpen && <button className="admin-sidebar-backdrop" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside className={`admin-sidebar ${menuOpen ? 'is-open' : ''}`}>
      <a className="admin-brand" href="#overview" onClick={event => { event.preventDefault(); navigate('overview') }}>
        <img src="/images/kalampusan-logo.png" alt="" />
        <span><strong>KALAMPUSAN</strong><small>ADMIN PORTAL</small></span>
      </a>
      <nav className="admin-nav" aria-label="Admin navigation">
        {navigation.map(item => <button key={item.id} className={`admin-nav-item ${activeSection === item.id ? 'is-active' : ''}`} onClick={() => navigate(item.id)}>
          <Icon name={item.icon} /><span>{item.label}</span>{item.id === 'notifications' && <i className="admin-nav-dot" aria-label="Unread notifications" />}
        </button>)}
      </nav>
      <div className="admin-sidebar-bottom">
        <div className="admin-campus-label"><span />Argao Campus<small>Cebu Technological University</small></div>
        <button className="admin-logout" onClick={onLogout}><Icon name="fa-arrow-right-from-bracket" />Log Out</button>
      </div>
    </aside>
    <section className="admin-main">
      <header className="admin-topbar">
        <button className="admin-menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(open => !open)}><Icon name="fa-bars" /></button>
        <h1>{activeSection === 'overview' ? 'Administrative Overview' : pageTitles[activeSection]}</h1>
        <div className="admin-topbar-actions">
          <label className="admin-search"><Icon name="fa-magnifying-glass" /><input value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Search reports, codes, users..." aria-label="Search dashboard" /></label>
          <button className="admin-notification-button" aria-label="Open notifications" onClick={() => navigate('notifications')}><Icon name="fa-bell" />{unreadNotifications > 0 && <span>{unreadNotifications}</span>}</button>
          <button className="admin-profile-button" onClick={() => navigate('settings')}><span className="admin-profile-avatar">{initials(user.fullName)}</span><span><strong>{user.fullName}</strong><small>{user.programDepartment || 'Facilities Dept'}</small></span></button>
        </div>
      </header>
      <div className="admin-content">
        {activeSection === 'overview' && <div className="admin-page-heading"><span>admin-dashboard</span></div>}
        {notice && <p className="admin-notice" role="status">{notice}</p>}
        {sectionContent}
        <footer className="admin-footer">© {currentYear} KALAMPUSAN · Argao Campus</footer>
      </div>
    </section>
  </main>
}
