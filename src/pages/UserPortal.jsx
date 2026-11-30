import { useRef, useState } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import { authRequest } from '../services/authApi'
import '../styles/Dashboard.css'
import '../styles/UserPortal.css'

const userSections = [
  { id: 'overview', label: 'Home', icon: 'fa-house' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'book', label: 'Book', icon: 'fa-circle-plus' },
  { id: 'my-bookings', label: 'My Bookings', icon: 'fa-clipboard-list' },
  { id: 'feedback', label: 'Review & Feedback', icon: 'fa-pen-to-square' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'profile', label: 'Profile', icon: 'fa-user' },
]

const bookingSteps = ['Event Details', 'Schedule', 'Equipment', 'Review & Submit']

const equipmentOptions = [
  { id: 'chairs', label: 'Monoblocks / Plastic chairs', stock: '500 units', initial: 100 },
  { id: 'microphones', label: 'Wireless Microphones', stock: '4 units', initial: 2 },
  { id: 'fans', label: 'Industrial Floor Fans', stock: '4 units', initial: 4 },
  { id: 'airConditioners', label: 'Air Conditioners', stock: '4 units', initial: 2 },
]

const initialBookingRows = [
  {
    id: 'BK-1001', title: 'BSIT Org Intramurals Prep', date: '2026-12-02', time: '1:00 PM - 5:00 PM',
    organization: 'BSIT Organization', status: 'Approved', facility: 'Kalampusan Gymnasium',
    court: 'Court A (Main Hall)', attendees: 45, purpose: 'Varsity practice setup and tactical dry runs.',
    equipment: ['100 plastic chairs', '2 wireless microphones', '4 industrial floor fans', '2 air conditioners', 'Full audio setup'],
    payment: 'Not Applicable', timeline: [
      ['Approved by', 'Engr. Alan Catara (Gym Administrator) · Nov 26, 2026'],
      ['Submitted', 'Nov 24, 2026 by John Christian (BSIT President)'],
    ],
  },
  {
    id: 'BK-1002', title: 'SSG: Meeting for All Organization', date: '2026-12-04', time: '1:00 PM - 5:00 PM',
    organization: 'Student Supreme Government', status: 'Approved', facility: 'Kalampusan Gymnasium',
    court: 'Main Gymnasium', attendees: 80, purpose: 'General organization meeting.',
    equipment: ['40 plastic chairs', '1 wireless microphone'], payment: 'Not Applicable',
    timeline: [['Approved by', 'Gym Administrator · Nov 25, 2026'], ['Submitted', 'Nov 23, 2026']],
  },
  {
    id: 'BK-1003', title: 'SBO Basketball General Practice', date: '2026-12-05', time: '8:00 AM - 12:00 PM',
    organization: 'Student Board', status: 'Pending', facility: 'Kalampusan Gymnasium',
    court: 'Court A', attendees: 25, purpose: 'Basketball team practice.',
    equipment: ['Basketballs · 6 units'], payment: 'Awaiting admin review',
    timeline: [['Submitted', 'Nov 27, 2026 · Awaiting admin review']],
  },
  {
    id: 'BK-1004', title: 'ROTC: Blood Letting', date: '2026-12-06', time: '8:00 AM - 12:00 PM',
    organization: 'ROTC', status: 'Pending', facility: 'Kalampusan Gymnasium',
    court: 'Main Gymnasium', attendees: 100, purpose: 'Campus blood donation activity.',
    equipment: ['100 plastic chairs', '2 tables'], payment: 'Awaiting admin review',
    timeline: [['Submitted', 'Nov 27, 2026 · Awaiting admin review']],
  },
  {
    id: 'BK-1005', title: 'CTU Badminton Tryouts', date: '2026-12-07', time: '3:00 PM - 6:00 PM',
    organization: 'Athletics Office', status: 'Ongoing', facility: 'Kalampusan Gymnasium',
    court: 'Court B', attendees: 30, purpose: 'University badminton tryouts.',
    equipment: ['Badminton net', 'Shuttlecocks'], payment: 'Not Applicable',
    timeline: [['Approved by', 'Athletics Office · Nov 22, 2026'], ['Submitted', 'Nov 20, 2026']],
  },
  {
    id: 'BK-1006', title: 'Weekend Inter-Collegiate Volleyball Friendly', date: '2026-12-08', time: '1:00 PM - 5:00 PM',
    organization: 'Sports Club', status: 'Rejected', facility: 'Kalampusan Gymnasium',
    court: 'Court A', attendees: 60, purpose: 'Inter-collegiate friendly match.',
    equipment: ['Volleyball net', 'Volleyballs · 3 units'], payment: 'No payment due',
    timeline: [['Rejected', 'Nov 21, 2026 · Schedule conflict']],
  },
  {
    id: 'BK-1007', title: 'Wedding Party', date: '2026-12-10', time: '1:00 PM - 5:00 PM',
    organization: 'External organization', status: 'Rejected', facility: 'Kalampusan Gymnasium',
    court: 'Main Gymnasium', attendees: 120, purpose: 'Private event application.',
    equipment: ['Sound system'], payment: 'No payment due',
    timeline: [['Rejected', 'Nov 20, 2026 · Application requirements incomplete']],
  },
]

const initialNotifications = [
  { id: 'notice-1', tone: 'success', icon: 'fa-circle-check', title: 'Booking Approved: Intramurals Basketball Prep', detail: 'Your reservation for Dec 2, 1:00 PM–5:00 PM has been approved by the Sports Coordinator.', time: '5m ago', unread: true },
  { id: 'notice-2', tone: 'warning', icon: 'fa-triangle-exclamation', title: 'Maintenance Schedule Advisory', detail: 'The gym floor is scheduled for waxing from November 5 to November 7. All booking slots are temporarily locked.', time: '1h ago', unread: true },
  { id: 'notice-3', tone: 'info', icon: 'fa-bullhorn', title: 'New Gym Facility Guideline Code Published', detail: 'An updated safety and scheduling memorandum has been posted. Please review before your next activity.', time: '1d ago', unread: true },
  { id: 'notice-4', tone: 'danger', icon: 'fa-circle-xmark', title: 'Booking Rejected: Badminton Free-play Slot', detail: 'Your request for Court C on Nov 24 was rejected due to a competing varsity lineup schedule.', time: '2d ago', unread: false },
  { id: 'notice-5', tone: 'success', icon: 'fa-circle-check', title: 'Approved: Table Tennis Table Booking', detail: 'Equipment request for 2 paddles and 1 box of balls has been verified. Pick them up at the supervisor desk.', time: '3d ago', unread: false },
  { id: 'notice-6', tone: 'warning', icon: 'fa-triangle-exclamation', title: 'Maintenance Resolution: Gym Main Halogen Bulbs', detail: 'The defective light system on Court A has been successfully repaired and reconnected.', time: '1w ago', unread: false },
]

const initialFeedback = [
  { id: 'FB-104', status: 'Pending Review', title: 'Request: Extend evening operating hours', detail: 'We are reviewing the feasibility of extending gym hours until 10 PM.', date: 'Just now' },
  { id: 'FB-103', status: 'Reviewed', title: 'Great session, but water fountain was empty', detail: 'Thank you for your feedback. We will assess the water coolers and refill before peak hours.', date: 'Oct 22, 2026' },
  { id: 'FB-102', status: 'Implemented', title: 'Suggestion: Add more yoga mats', detail: 'We have ordered 20 additional premium yoga mats based on your request.', date: 'Oct 10, 2026' },
]

const requestTypes = [
  'Kalampusan Gymnasium with air-conditioning and sound system',
  'Kalampusan Gymnasium with air-conditioning only',
  'Kalampusan Gymnasium with sound system only',
  'Kalampusan Gymnasium only',
]

const initialBookingForm = (user, preview) => {
  const accountType = user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType
  const organizationAllowed = ['Leader', 'Assistant'].includes(user.organizationRole)
  const bookingFor = preview && accountType === 'Student' && organizationAllowed
    ? 'Organization / Department'
    : accountType === 'Outsider' ? 'Outsider' : 'Personal Use'

  return {
    title: preview ? 'COTE Academic Convocation 2026' : '',
    bookingFor,
    purpose: preview ? 'To reserve the gymnasium for an academic convocation, bringing students, faculty, and university officials together.' : '',
    date: preview ? '2026-12-02' : '',
    startTime: preview ? '08:00' : '',
    endTime: preview ? '12:00' : '',
    attendees: preview ? '100' : '',
    applicantType: accountType === 'Outsider' ? 'Outsider / external organization' : 'Internal / campus requester',
    department: user.organizationName || user.programDepartment || 'Regular',
    applicantName: user.fullName || '',
    contact: user.phoneNumber || '',
    address: user.address || '',
    requestTypes: [requestTypes[0]],
    otherRequest: '',
    equipment: Object.fromEntries(equipmentOptions.map(item => [item.id, preview ? item.initial : 0])),
    fullAudio: preview,
    disclosureAccepted: false,
  }
}

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U'
}

function dateLabel(date, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  if (!date) return '—'
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', options)
}

function bookingStartTimestamp(booking) {
  const [year, month, day] = booking.date.split('-').map(Number)
  const match = booking.time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)/i)
  if (!match) return new Date(year, month - 1, day, 12).getTime()
  let hours = Number(match[1]) % 12
  if (match[3].toUpperCase() === 'PM') hours += 12
  return new Date(year, month - 1, day, hours, Number(match[2])).getTime()
}

function cancellationDeadlineLabel(booking) {
  return new Date(bookingStartTimestamp(booking) - 48 * 60 * 60 * 1000).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function statusTone(status = '') {
  const value = status.toLowerCase()
  if (['approved', 'completed', 'implemented', 'cancelled'].includes(value)) return 'success'
  if (['pending', 'pending review', 'under review'].includes(value)) return 'warning'
  if (['rejected'].includes(value)) return 'danger'
  if (['ongoing'].includes(value)) return 'info'
  return 'neutral'
}

function StatusBadge({ children }) {
  return <span className={`portal-status portal-status-${statusTone(children)}`}>{children}</span>
}

function UserHome({ user, bookings, onNavigate }) {
  const pendingCount = bookings.filter(item => item.status === 'Pending').length
  const upcoming = bookings.filter(item => ['Approved', 'Ongoing'].includes(item.status)).length
  const thisMonth = bookings.length
  const firstName = user.fullName?.split(' ')[0] || 'there'

  return <div className="user-home-content">
    <section className="user-welcome-card">
      <div>
        <h2>Welcome back, {firstName}!</h2>
        <p>Check CTU Argao Gym availability and track your requests.</p>
      </div>
      <button onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Book Now</button>
    </section>

    <section className="user-stat-grid" aria-label="Booking summary">
      <article className="user-stat-card"><p>Upcoming Bookings</p><strong className="user-stat-green">{upcoming} Active</strong><small>Approved and ongoing events</small></article>
      <article className="user-stat-card"><p>Pending Requests</p><strong className="user-stat-gold">{pendingCount} Requests</strong><small>Awaiting admin review</small></article>
      <article className="user-stat-card"><p>Total Monthly Bookings</p><strong className="user-stat-blue">{thisMonth} Bookings</strong><small>Student &amp; organization events</small></article>
    </section>

    <section className="user-home-lower-grid">
      <article className="workspace-panel user-bookings-panel">
        <div className="user-panel-heading"><h2>My Recent Bookings</h2><button onClick={() => onNavigate('my-bookings')}>View All</button></div>
        <div className="user-booking-list">
          {bookings.slice(0, 3).map(booking => (
            <div className="user-booking-item" key={booking.id}>
              <div className="user-booking-info">
                <strong>{booking.title}</strong>
                <span><span>{dateLabel(booking.date, { month: 'short', day: 'numeric' })} · {booking.time}</span><i /> <b>{booking.organization}</b></span>
              </div>
              <span className={`user-booking-status user-status-${statusTone(booking.status)}`}>{booking.status}</span>
            </div>
          ))}
        </div>
      </article>

      <article className="workspace-panel user-announcements-panel">
        <h2>Announcements &amp; Advisories</h2>
        <div className="user-announcement-list">
          <div className="user-announcement-card"><div><span className="announcement-tag tag-maintenance">Maintenance</span><small>Today</small></div><strong>Gym Floor Repainting Schedule</strong><p>The facility will undergo maintenance and repainting. Booking slots may be suspended during this work.</p></div>
          <div className="user-announcement-card"><div><span className="announcement-tag tag-advisory">Advisory</span><small>Today</small></div><strong>Equipment Security Protocol</strong><p>Please sign the equipment log before and after using school gear.</p></div>
        </div>
      </article>
    </section>
  </div>
}

function BookingStepper({ step }) {
  const currentStep = Math.min(step, 4)
  return <div className="user-booking-stepper" aria-label="Booking progress">
    {bookingSteps.map((label, index) => {
      const stepNumber = index + 1
      const complete = stepNumber < currentStep
      return <div className={`user-booking-step ${stepNumber === currentStep ? 'step-current' : ''} ${complete ? 'step-complete' : ''}`} key={label}>
        <span>{complete ? <Icon name="fa-check" /> : stepNumber}</span>
        <div><small>STEP {stepNumber}</small><strong>{label}</strong></div>
        {index < bookingSteps.length - 1 && <i />}
      </div>
    })}
  </div>
}

function FormField({ label, children, help, className = '' }) {
  return <label className={`portal-form-field ${className}`}>
    <span>{label}</span>
    {children}
    {help && <small>{help}</small>}
  </label>
}

function BookingWizard({ step, form, setForm, user, notice, setNotice, onStep, onExit, onSubmit }) {
  const accountType = user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType
  const organizationAllowed = ['Leader', 'Assistant'].includes(user.organizationRole)
  const duration = form.startTime && form.endTime
    ? (new Date(`1970-01-01T${form.endTime}`).getTime() - new Date(`1970-01-01T${form.startTime}`).getTime()) / 3600000
    : 0
  const bookingDate = form.date
    ? new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    : ''
  const setField = (field, value) => setForm(current => ({ ...current, [field]: value }))

  const continueStep = event => {
    event.preventDefault()
    setNotice('')
    if (step === 1) {
      if (!form.title.trim() || !form.purpose.trim() || !form.date || !form.startTime || !form.endTime || !form.attendees) {
        setNotice('Complete each required event and schedule field before continuing.')
        return
      }
      if (duration <= 0) {
        setNotice('Expected end time must be later than start time.')
        return
      }
      if (duration > 4) {
        setNotice('General student bookings are limited to a maximum of four hours.')
        return
      }
      if (new Date(`${form.date}T${form.startTime}`).getTime() - Date.now() < 48 * 60 * 60 * 1000) {
        setNotice('Submit booking requests at least 48 hours before the event starts.')
        return
      }
      if (Number(form.attendees) < 1) {
        setNotice('Enter at least one participant.')
        return
      }
      if (form.bookingFor === 'Organization / Department' && !organizationAllowed) {
        setNotice('Organization bookings require an active Leader or Assistant membership.')
        return
      }
    }
    if (step === 2 && (!form.applicantName.trim() || !form.contact.trim() || !form.address.trim() || !form.requestTypes.length)) {
      setNotice('Complete the requester information and select at least one facility option.')
      return
    }
    if (step === 5 && !form.disclosureAccepted) {
      setNotice('Accept the disclosure agreement before submitting your booking request.')
      return
    }
    if (step === 5) onSubmit()
    else onStep(step + 1)
  }

  const toggleRequestType = value => setForm(current => ({
    ...current,
    requestTypes: current.requestTypes.includes(value)
      ? current.requestTypes.filter(item => item !== value)
      : [...current.requestTypes, value],
  }))

  return <div className="user-booking-flow">
    <BookingStepper step={step} />
    <form onSubmit={continueStep}>
      {step === 1 && <div className="user-booking-form-grid">
        <section className="user-booking-form-card">
          <header><h2>Event &amp; Organizer Information</h2><p>Provide the core details of your organization or personal sports activity booking.</p></header>
          <div className="user-booking-fields">
            <FormField label="Event / Activity Name"><input value={form.title} onChange={event => setField('title', event.target.value)} placeholder="Enter your event name" required /></FormField>
            <fieldset className="user-form-field user-booking-type-field"><legend>Booking For</legend><div className="user-booking-type-selector">
              {(accountType === 'Outsider' ? ['Outsider'] : accountType === 'Faculty / Staff' ? ['Personal Use', 'Faculty / Staff'] : ['Personal Use', 'Organization / Department']).map(type => {
                const disabled = type === 'Organization / Department' && !organizationAllowed
                return <button type="button" key={type} disabled={disabled} className={form.bookingFor === type ? 'selected' : ''} onClick={() => { setField('bookingFor', type); setNotice('') }}>{type}</button>
              })}
              {accountType === 'Student' && <button type="button" disabled className="user-type-unavailable">Faculty / Staff</button>}
            </div>{form.bookingFor === 'Organization / Department' && <small className="user-field-help">{user.organizationName || 'Your approved organization'} · {user.organizationRole || 'Leader'} access</small>}{!organizationAllowed && accountType === 'Student' && <small className="user-field-help">Organization bookings require an active Leader or Assistant membership.</small>}</fieldset>
            <FormField label="Purpose of Booking"><textarea value={form.purpose} onChange={event => setField('purpose', event.target.value)} placeholder="Explain the purpose of your booking" required /></FormField>
          </div>
        </section>
        <section className="user-booking-form-card">
          <header><h2>Schedule</h2><p>Scheduling constraints are limited to maximum 4-hour slots during student general use.</p></header>
          <div className="user-booking-fields">
            <FormField label="Date & Day to be Used" help={bookingDate}><input type="date" value={form.date} onChange={event => setField('date', event.target.value)} required /></FormField>
            <div className="user-form-two-col">
              <FormField label="Start Time"><input type="time" value={form.startTime} onChange={event => setField('startTime', event.target.value)} required /></FormField>
              <FormField label="Expected End Time"><input type="time" value={form.endTime} onChange={event => setField('endTime', event.target.value)} required /></FormField>
              <FormField label="Type of Time"><input value={duration > 0 ? `${duration} hrs` : 'Set times above'} readOnly /></FormField>
              <FormField label="Expected Number of Participants"><input type="number" min="1" value={form.attendees} onChange={event => setField('attendees', event.target.value)} placeholder="e.g. 50" required /></FormField>
            </div>
          </div>
        </section>
      </div>}

      {step === 2 && <div className="user-booking-form-grid user-step-two-grid">
        <section className="user-booking-form-card">
          <header><h2>Information</h2><p>Please fill up completely and submit at least 2 days before the date of the activity.</p></header>
          <div className="user-booking-fields">
            <FormField label="Applicant Classification"><select value={form.applicantType} onChange={event => setField('applicantType', event.target.value)}><option>Internal / campus requester</option><option>Outsider / external organization</option></select><small className="user-field-help">Options: Internal / campus · Outsider / external organization</small></FormField>
            <FormField label="Dept. / Organization"><select value={form.department} onChange={event => setField('department', event.target.value)}><option>{form.department || 'Select department'}</option><option>BSIT Department</option><option>Student Supreme Government</option><option>Regular</option></select></FormField>
            <FormField label="Name of Requisitioner"><input value={form.applicantName} onChange={event => setField('applicantName', event.target.value)} required /></FormField>
            <FormField label="Contact Number"><input type="tel" value={form.contact} onChange={event => setField('contact', event.target.value)} placeholder="Enter contact number" required /></FormField>
            <FormField label="Address"><input value={form.address} onChange={event => setField('address', event.target.value)} placeholder="City, Province" required /></FormField>
          </div>
        </section>
        <div className="user-step-two-aside">
          <section className="user-booking-form-card">
            <header><h2>Type of Request</h2></header>
            <div className="user-request-type-list">{requestTypes.map(type => <label key={type}><input type="checkbox" checked={form.requestTypes.includes(type)} onChange={() => toggleRequestType(type)} /><span>{type}</span></label>)}
              <label className="user-other-request"><input type="checkbox" checked={Boolean(form.otherRequest)} onChange={event => setField('otherRequest', event.target.checked ? 'Other facility request' : '')} /><span>Others (Please specify):</span><input aria-label="Specify other request" value={form.otherRequest} onChange={event => setField('otherRequest', event.target.value)} /></label>
            </div>
            <div className="user-booking-note"><strong>Facility selection note</strong><p>Air-conditioning is subject to campus assessment and will be confirmed separately after admin approval.</p></div>
          </section>
          <section className="user-booking-summary-strip">
            <strong>{dateLabel(form.date, { month: 'short', day: 'numeric', year: 'numeric' })} · {form.startTime}–{form.endTime} · {duration} hours</strong>
            <span>Kalampusan Gymnasium · {form.requestTypes.length ? 'Facility options selected' : 'No options selected'}</span>
            <b>{form.applicantType.startsWith('Outsider') ? 'Outsider fee assessed after approval.' : 'Payment is not due before admin approval.'}</b>
          </section>
        </div>
      </div>}

      {step === 3 && <section className="user-booking-form-card user-equipment-card">
        <header><h2>Gymnasium Equipment Requisition</h2><p>Specify resource counts needed. Damage or loss triggers accountability against the requesting organization.</p></header>
        <div className="user-equipment-table">
          <div className="user-equipment-head"><strong>Equipment Item</strong><strong>Available Inventory</strong><strong>Quantity Requested</strong></div>
          {equipmentOptions.map(item => <label className="user-equipment-row" key={item.id}>
            <span className="user-equipment-name"><i><Icon name={item.id === 'microphones' ? 'fa-microphone' : item.id === 'fans' ? 'fa-fan' : item.id === 'airConditioners' ? 'fa-snowflake' : 'fa-chair'} /></i><span><strong>{item.label}</strong>{item.id === 'microphones' && <small>Handle with care</small>}</span></span>
            <span className="user-equipment-stock">{item.stock}</span>
            <input aria-label={`${item.label} quantity`} type="number" min="0" max={Number.parseInt(item.stock, 10)} value={form.equipment[item.id]} onChange={event => setForm(current => ({ ...current, equipment: { ...current.equipment, [item.id]: Math.min(Number.parseInt(item.stock, 10), Math.max(0, Number(event.target.value))) } }))} />
          </label>)}
          <label className="user-equipment-row user-audio-row"><span className="user-equipment-name"><i><Icon name="fa-music" /></i><span><strong>Integrated Sound System</strong><small>Requires facility tech supervisor oversight</small></span></span><span className="user-equipment-stock">Standard Rig</span><span><input type="checkbox" checked={form.fullAudio} onChange={event => setField('fullAudio', event.target.checked)} /> Full Audio Setup</span></label>
        </div>
      </section>}

      {step === 4 && <section className="user-booking-form-card user-review-card">
        <header><h2>Review your booking request</h2><p>Check the details before accepting the disclosure.</p></header>
        <div className="user-review-columns">
          <section><h3>Event &amp; Organization · <button type="button" onClick={() => onStep(1)}>Edit</button></h3><p><strong>{form.title}</strong><br />{form.bookingFor}<br />{form.purpose}</p></section>
          <section><h3>Schedule &amp; Facility · <button type="button" onClick={() => onStep(1)}>Edit</button></h3><p>{dateLabel(form.date, { month: 'long', day: 'numeric', year: 'numeric' })} · {form.startTime}–{form.endTime} ({duration} hours)<br />Kalampusan Gymnasium<br />{form.requestTypes.join('; ') || 'No facility options selected'}</p></section>
          <section><h3>Requester · <button type="button" onClick={() => onStep(2)}>Edit</button></h3><p>{form.applicantName} · {form.applicantType}<br />{form.department}<br />{form.contact}<br />{form.address}</p></section>
          <section><h3>Equipment · <button type="button" onClick={() => onStep(3)}>Edit</button></h3><p>{equipmentOptions.filter(item => form.equipment[item.id] > 0).map(item => `${form.equipment[item.id]} ${item.label}`).join('; ') || 'No equipment requested'}{form.fullAudio ? '; Full audio setup' : ''}</p></section>
        </div>
        <div className="user-fee-note"><strong>Fee assessment pending admin review</strong><p>{form.applicantType.startsWith('Outsider') ? 'Outsider rate (if applicable): ₱15,000 per 4 hours. AC charges are subject to campus assessment.' : 'No payment is due before admin approval.'}</p><small>Payment instructions will be provided after approval, if applicable.</small></div>
      </section>}

      {step === 5 && <section className="user-booking-form-card user-disclosure-card">
        <header><h2>Disclosure agreement</h2><p>Read and accept before submitting this request.</p></header>
        <div className="user-disclosure-copy">
          <section><h3>Facility rules</h3><p>Use the approved schedule and facilities. Food and beverages are allowed inside the gymnasium. Keep the area clean, dispose of waste properly, and follow campus safety rules.</p></section>
          <section><h3>Requester responsibilities</h3><p>Supervise attendees, care for facilities and equipment, report damage or incidents, and return equipment as arranged.</p></section>
          <section><h3>Cancellation terms</h3><p>Contact the admin to request cancellation. Cancellation and refund terms follow confirmed campus policy; no refund is guaranteed by this form.</p></section>
          <section><h3>Outsider rental &amp; payment</h3><p>Outsiders pay ₱15,000 per 4 hours at the campus cashier after admin approval. A booking confirmation is not a receipt.</p></section>
        </div>
        <label className="user-disclosure-check"><input type="checkbox" checked={form.disclosureAccepted} onChange={event => setField('disclosureAccepted', event.target.checked)} /><span>I have read and accept the facility rules, responsibilities, and applicable cancellation and payment terms.</span></label>
        {!form.disclosureAccepted && <p className="user-disclosure-hint">Accept the disclosure to enable submission.</p>}
      </section>}

      {notice && <p className="user-booking-notice" role="status">{notice}</p>}
      <div className="user-booking-actions">
        <button type="button" className="user-back-button" onClick={() => step === 1 ? onExit() : onStep(step === 5 ? 4 : step - 1)}>{step === 1 ? 'Back to Dashboard' : 'Back'}</button>
        <button type="submit" className="user-next-button" disabled={step === 5 && !form.disclosureAccepted}>{step === 5 ? 'Submit Request' : 'Next'} <Icon name={step === 5 ? 'fa-paper-plane' : 'fa-arrow-right'} /></button>
      </div>
    </form>
  </div>
}

function BookingSubmitted({ booking, onHome, onBookings }) {
  return <section className="user-submission-page">
    <span className="user-success-icon"><Icon name="fa-check" /></span>
    <h2>Booking request submitted!</h2>
    <p>Your request is held in memory for this visit only. The booking service is not connected, so it has not been sent to Admin.</p>
    <div className="user-submission-grid">
      <section className="user-booking-form-card"><h3>Booking summary</h3><dl><dt>Event</dt><dd>{booking.title}</dd><dt>Schedule</dt><dd>{dateLabel(booking.date)} · {booking.time}</dd><dt>Facility &amp; options</dt><dd>{booking.facility}<br />{booking.requestTypes.join(' · ')}</dd><dt>Booking status</dt><dd>Disclosure agreement accepted<br />Pending review</dd></dl></section>
      <section className="user-booking-form-card"><h3>What happens next</h3><ol><li><strong>Admin reviews your request</strong><span>You will be notified when the booking is approved or rejected.</span></li><li><strong>Pay only after approval, if applicable</strong><span>Payment instructions will be included in the approval notice.</span></li><li><strong>Admin verifies cashier payment</strong><span>A receipt is issued separately after payment verification.</span></li></ol></section>
    </div>
    <div className="user-booking-actions"><button className="user-back-button" onClick={onHome}>Back to Dashboard</button><button className="user-next-button" onClick={onBookings}>View My Bookings</button></div>
  </section>
}

function CalendarPage({ bookings, onReserve }) {
  const [month, setMonth] = useState(() => { const today = new Date(); return new Date(today.getFullYear(), today.getMonth(), 1) })
  const [selectedDate, setSelectedDate] = useState(() => new Date().getDate())
  const [filter, setFilter] = useState('All Bookings')
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay()
  const daysInMonth = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const monthLabel = month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const dateKey = day => `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  const staticEvents = [
    { day: 2, title: 'Court Maintenance', status: 'Blocked / Maintenance', tone: 'red', time: '8:00 AM' },
    { day: 5, title: 'Intramurals Prep', status: 'Approved', tone: 'green', time: '1:00 PM' },
    { day: 12, title: 'Stress & Anxiety Management', status: 'Approved', tone: 'green', time: '9:00 AM' },
    { day: 14, title: 'CTU Basketball Practice', status: 'Ongoing', tone: 'blue', time: '2:00 PM' },
    { day: 16, title: 'Basketball General Practice', status: 'Pending', tone: 'amber', time: '1:00 PM' },
    { day: 19, title: 'Court Maintenance', status: 'Blocked / Maintenance', tone: 'red', time: '8:00 AM' },
  ].map(event => ({ ...event, date: dateKey(event.day) }))
  const bookingEvents = bookings
    .filter(booking => !['Cancelled', 'Rejected'].includes(booking.status))
    .map(booking => ({
      day: Number(booking.date.slice(-2)),
      date: booking.date,
      title: booking.title,
      status: booking.status,
      tone: booking.status === 'Pending' ? 'amber' : booking.status === 'Ongoing' ? 'blue' : 'green',
      time: booking.time.split(' - ')[0],
    }))
  const monthKey = `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`
  const events = [...staticEvents, ...bookingEvents].filter(event => {
    const matchesMonth = event.date.startsWith(monthKey)
    const matchesFilter = filter === 'All Bookings' || event.status === filter
    return matchesMonth && matchesFilter
  })
  const selectedEvents = events.filter(event => event.day === selectedDate)

  return <div className="user-calendar-page">
    <section className="workspace-panel user-calendar-tools">
      <div className="calendar-toolbar">
        <div className="user-calendar-month"><div><button className="workspace-icon-button" aria-label="Previous month" onClick={() => { setMonth(current => new Date(current.getFullYear(), current.getMonth() - 1, 1)); setSelectedDate(1) }}><Icon name="fa-chevron-left" /></button><h2>{monthLabel}</h2><button className="workspace-icon-button" aria-label="Next month" onClick={() => { setMonth(current => new Date(current.getFullYear(), current.getMonth() + 1, 1)); setSelectedDate(1) }}><Icon name="fa-chevron-right" /></button></div></div>
        <div className="user-calendar-actions"><label>Filter: <select value={filter} onChange={event => setFilter(event.target.value)}><option>All Bookings</option><option>Approved</option><option>Pending</option><option>Ongoing</option><option>Blocked / Maintenance</option></select></label><button className="workspace-primary-button" onClick={() => onReserve(dateKey(selectedDate))}><Icon name="fa-plus" /> Reserve Slot</button></div>
      </div>
      <div className="user-calendar-legend"><span><i className="event-dot event-green" />Approved bookings</span><span><i className="event-dot event-amber" />Pending requests</span><span><i className="event-dot event-blue" />Ongoing activity</span><span><i className="event-dot event-red" />Blocked / maintenance</span></div>
      <div className="user-calendar-reminder"><Icon name="fa-circle-info" /><span><strong>Booking reminder:</strong> Please reserve your slot at least 2 days (48 hours) before your event.</span></div>
      <div className="calendar-weekdays">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span key={day}>{day}</span>)}</div>
      <div className="calendar-grid">{Array.from({ length: firstWeekday }, (_, index) => <span className="calendar-blank" key={`blank-${index}`} />)}{Array.from({ length: daysInMonth }, (_, index) => {
        const day = index + 1
        const dayEvents = events.filter(event => event.day === day)
        const selected = selectedDate === day
        return <button type="button" key={day} className={`calendar-day ${selected ? 'selected' : ''} ${dayEvents.length ? 'has-events' : ''}`} onClick={() => setSelectedDate(day)}>
          <span>{day}</span>{dayEvents.slice(0, 2).map((event, eventIndex) => <small key={`${event.title}-${eventIndex}`} className={`calendar-event-chip event-${event.tone}`}>{event.title}</small>)}{dayEvents.length > 2 && <small className="calendar-more">+{dayEvents.length - 2} more</small>}
        </button>
      })}</div>
    </section>
    <section className="workspace-panel selected-date-panel"><div className="workspace-panel-heading"><div><h2>{month.toLocaleDateString('en-US', { month: 'long' })} {selectedDate} schedule</h2><p>Facility events and availability for the selected date</p></div><button className="workspace-text-button" onClick={() => onReserve(dateKey(selectedDate))}>Reserve this date <Icon name="fa-arrow-right" /></button></div>
      {selectedEvents.length ? <div className="selected-event-list">{selectedEvents.map((event, index) => <div key={`${event.title}-${index}`} className="selected-event"><span className={`event-dot event-${event.tone}`} /><strong>{event.time}</strong><span>{event.title}</span><StatusBadge>{event.status}</StatusBadge></div>)}</div> : <div className="workspace-empty compact-empty"><span className="empty-state-icon"><Icon name="fa-calendar-day" /></span><strong>No bookings on this date</strong><span>Select Reserve Slot to request this date.</span></div>}
    </section>
  </div>
}

function MyBookings({ bookings, onView, onCancel, onNewBooking }) {
  const [filter, setFilter] = useState('All Bookings')
  const tabs = [
    ['All Bookings', bookings.length],
    ['Pending', bookings.filter(item => item.status === 'Pending').length],
    ['Approved', bookings.filter(item => item.status === 'Approved').length],
    ['Ongoing', bookings.filter(item => item.status === 'Ongoing').length],
    ['Completed', bookings.filter(item => item.status === 'Completed').length],
  ]
  const visible = filter === 'All Bookings' ? bookings : bookings.filter(item => item.status === filter)

  return <div className="user-my-bookings">
    <div className="user-bookings-toolbar"><div className="user-booking-tabs">{tabs.map(([label, count]) => <button key={label} className={filter === label ? 'is-active' : ''} onClick={() => setFilter(label)}>{label}<span>{count}</span></button>)}</div><button className="workspace-primary-button" onClick={onNewBooking}><Icon name="fa-plus" /> New Booking Request</button></div>
    <section className="workspace-panel user-booking-list-panel">
      {visible.length ? visible.map(booking => <article className="user-booking-row" key={booking.id}>
        <div><strong>{booking.title}</strong><span>{dateLabel(booking.date, { month: 'short', day: 'numeric', year: 'numeric' })} · {booking.time} · {booking.organization}</span></div>
        <StatusBadge>{booking.status}</StatusBadge>
        <div className="user-booking-row-actions">
          {['Pending', 'Approved'].includes(booking.status) && <button className="user-cancel-link" onClick={() => onCancel(booking)}>Cancel Booking</button>}
          <button className="user-view-details" onClick={() => onView(booking)}>View Details</button>
        </div>
      </article>) : <div className="workspace-empty"><span className="empty-state-icon"><Icon name="fa-calendar-check" /></span><strong>No {filter.toLowerCase()} bookings</strong><span>Change filters or submit a new booking request.</span></div>}
    </section>
    <div className="user-bookings-pagination"><span>Showing 1-{visible.length} of {visible.length} results</span><button className="is-current">1</button></div>
  </div>
}

function BookingDetails({ booking, onBack, onCancel }) {
  return <div className="user-booking-details-page">
    <div className="user-details-toolbar"><button className="user-portal-back-link" onClick={onBack}><Icon name="fa-arrow-left" /> Back to Bookings</button><button className="workspace-primary-button" onClick={() => window.print()}><Icon name="fa-download" /> Print Confirmation</button></div>
    <div className="user-booking-detail-title"><div><small>BOOKING {booking.id}</small><h2>{booking.title}</h2><p>{booking.purpose}</p></div><StatusBadge>{booking.status}</StatusBadge></div>
    <div className="user-booking-detail-grid">
      <section className="workspace-panel user-detail-card"><h3><Icon name="fa-calendar-check" /> Event &amp; Organizers</h3><p><strong>Activity Title:</strong> {booking.title}</p><p><strong>Organization:</strong> {booking.organization}</p><p><strong>Facility:</strong> {booking.facility}</p><p><strong>Expected Crowd:</strong> {booking.attendees || '—'} Persons</p></section>
      <section className="workspace-panel user-detail-card"><h3><Icon name="fa-clock" /> Selected Schedule</h3><p><strong>Date:</strong> {dateLabel(booking.date, { month: 'long', day: 'numeric', year: 'numeric' })}</p><p><strong>Time:</strong> {booking.time}</p><p><strong>Facility:</strong> {booking.facility} — {booking.court || 'Main Gymnasium'}</p><p><strong>Air-conditioning:</strong> Requested / subject to confirmation</p></section>
      <section className="workspace-panel user-detail-card"><h3><Icon name="fa-list-check" /> Booking Timeline</h3><ul className="user-booking-timeline">{(booking.timeline || [['Submitted', 'Request received']]).map(([label, detail], index) => <li key={`${label}-${index}`}><i /><span><strong>{label}</strong><small>{detail}</small></span></li>)}</ul>{['Pending', 'Approved'].includes(booking.status) && <button className="user-cancel-link" onClick={() => onCancel(booking)}>Cancel Booking</button>}</section>
      <section className="workspace-panel user-detail-card"><h3><Icon name="fa-volleyball" /> Equipment Reserved</h3>{booking.equipment?.length ? <ul className="user-equipment-summary">{booking.equipment.map(item => <li key={item}><span>{item}</span><strong>Requested</strong></li>)}</ul> : <p>No equipment requested.</p>}</section>
      <section className="workspace-panel user-detail-card user-payment-card"><h3><Icon name="fa-receipt" /> Payment &amp; Documents</h3><div className="user-payment-state"><div><strong>Payment State</strong><p>{booking.payment || 'No payment due before approval.'}</p><small>Booking confirmation is not proof of payment.</small></div><StatusBadge>{booking.payment === 'Not Applicable' ? 'Not Applicable' : booking.status === 'Approved' ? 'Pending Payment' : 'Pending Review'}</StatusBadge></div><p className="user-policy-note"><strong>Policy note</strong><br />Outsider bookings may be subject to facility fees. Payment instructions appear only after admin approval.</p></section>
    </div>
  </div>
}

function CancellationReview({ booking, reason, setReason, onBack, onContinue, eligible }) {
  return <section className="user-cancel-page">
    <div className="user-cancel-card">
      <h2>Cancel This Booking?</h2><p>Are you sure you want to cancel this booking? This action cannot be undone.</p>
      <div className="user-cancel-policy"><strong>Cancellation Eligibility</strong><span>{eligible ? 'This booking can be cancelled at least 48 hours before the event starts.' : 'This booking is within 48 hours of the event and may not be eligible for cancellation.'}</span></div>
      <section className="user-cancel-summary"><h3>Booking Summary</h3><dl><dt>Event</dt><dd>{booking.title}</dd><dt>Date</dt><dd>{dateLabel(booking.date, { month: 'long', day: 'numeric', year: 'numeric' })}</dd><dt>Time</dt><dd>{booking.time}</dd><dt>Facility</dt><dd>{booking.court || 'Main Gymnasium'}</dd><dt>Status</dt><dd><StatusBadge>{booking.status}</StatusBadge></dd><dt>Cancellation Eligibility</dt><dd><StatusBadge>{eligible ? 'Eligible' : 'Contact Admin'}</StatusBadge></dd></dl></section>
      <label className="portal-form-field"><span>Reason for Cancellation (Optional)</span><textarea value={reason} onChange={event => setReason(event.target.value)} placeholder="Add a cancellation note if needed..." /></label>
      <small className="user-cancel-deadline">Cancellation deadline: {cancellationDeadlineLabel(booking)}.</small>
      <div className="user-booking-actions"><button className="user-back-button" onClick={onBack}>Back</button><button className="user-cancel-continue" onClick={onContinue} disabled={!eligible}>Continue</button></div>
    </div>
  </section>
}

function CancelConfirmation({ booking, reason, onKeep, onConfirm }) {
  return <div className="user-modal-backdrop" role="presentation">
    <section className="user-cancel-modal" role="dialog" aria-modal="true" aria-labelledby="cancel-confirm-title">
      <h2 id="cancel-confirm-title">Confirm Cancellation?</h2><p>Cancel this booking? This action cannot be undone.</p>
      <div className="user-modal-booking"><strong>{booking.title}</strong><span>{dateLabel(booking.date)} · {booking.time}</span>{reason && <small>Note: {reason}</small>}</div>
      <div><button onClick={onKeep}>Keep Booking</button><button onClick={onConfirm}>Confirm Cancellation</button></div>
    </section>
  </div>
}

function BookingCancelled({ booking, onBack }) {
  return <section className="user-cancelled-success">
    <span className="user-success-icon"><Icon name="fa-check" /></span>
    <h2>Booking Cancelled</h2>
    <p>{booking.title} has been cancelled. The reserved slot is released and the booking will show as Cancelled in My Bookings.</p>
    <div><strong>Event: {dateLabel(booking.date, { month: 'long', day: 'numeric', year: 'numeric' })} · {booking.time}</strong><small>Cancellation is held in memory for this visit only; it was not sent to a booking service.</small></div>
    <button className="workspace-primary-button" onClick={onBack}>Back to My Bookings</button>
  </section>
}

function FeedbackPage({ feedback, onSubmit }) {
  const [form, setForm] = useState({ type: '', experience: 'Excellent', cleanliness: 'Very Clean', message: '', files: [] })
  const [notice, setNotice] = useState('')
  const update = (field, value) => setForm(current => ({ ...current, [field]: value }))
  const submit = event => {
    event.preventDefault()
    if (!form.type.trim() || !form.message.trim()) {
      setNotice('Complete the feedback type and detailed feedback before submitting.')
      return
    }
    onSubmit(form)
  }

  return <div className="user-feedback-page">
    <form className="workspace-panel user-feedback-form" onSubmit={submit}>
      <h2>Share Your Gym Experience</h2><p>Share ratings, suggestions, booking concerns, or facility issues. The feedback service is not connected, so submissions remain in memory for this visit and are not sent to Admin.</p>
      <FormField label="Feedback Type *"><input value={form.type} onChange={event => update('type', event.target.value)} placeholder="e.g., General, Suggestion, Booking, Cleanliness, Equipment" required /></FormField>
      <div className="user-form-two-col"><FormField label="Overall Experience *"><select value={form.experience} onChange={event => update('experience', event.target.value)}><option>Excellent</option><option>Good</option><option>Average</option><option>Poor</option></select></FormField><FormField label="Cleanliness *"><select value={form.cleanliness} onChange={event => update('cleanliness', event.target.value)}><option>Very Clean</option><option>Clean</option><option>Needs Improvement</option><option>Unclean</option></select></FormField></div>
      <FormField label="Detailed Feedback *"><textarea value={form.message} onChange={event => update('message', event.target.value)} placeholder="Tell us about your experience or suggestions..." required /></FormField>
      <label className="user-upload-box"><Icon name="fa-cloud-arrow-up" /><strong>Upload photos of the gym</strong><span>PNG, JPG up to 10MB (Max 3 files)</span><input type="file" accept="image/png,image/jpeg" multiple onChange={event => update('files', Array.from(event.target.files || []).slice(0, 3).map(file => file.name))} />{form.files.length > 0 && <small>{form.files.join(', ')}</small>}</label>
      {notice && <p className="user-booking-notice" role="alert">{notice}</p>}
      <button className="workspace-primary-button" type="submit">Submit Feedback <Icon name="fa-paper-plane" /></button>
      <small className="user-feedback-note">No Admin notification is sent because the feedback service is not connected.</small>
    </form>
    <aside className="workspace-panel user-submitted-feedback"><h2>My Submitted Feedback</h2>{feedback.map(item => <article key={item.id}><div><StatusBadge>{item.status}</StatusBadge><small>{item.date}</small></div><strong>{item.title}</strong><p>{item.detail}</p></article>)}</aside>
  </div>
}

function FeedbackSubmitted({ feedback, onHome, onSubmitAnother }) {
  return <section className="user-submission-page user-feedback-submitted">
    <span className="user-success-icon"><Icon name="fa-check" /></span><h2>Feedback Submitted!</h2><p>Your feedback is stored in memory for this visit only. It has not been sent to Admin because the feedback service is not connected.</p>
    <div className="user-feedback-summary"><h3>Feedback Summary</h3><div><span>FEEDBACK</span><strong>{feedback.title}</strong><span>SESSION TYPE</span><strong>{feedback.sessionType}</strong><span>OVERALL EXPERIENCE</span><strong>{feedback.experience}</strong><span>CLEANLINESS</span><strong>{feedback.cleanliness}</strong><span>SUBMITTED</span><strong>{feedback.date}</strong></div></div>
    <div className="user-booking-actions"><button className="user-back-button" onClick={onHome}>Back to Home</button><button className="user-next-button" onClick={onSubmitAnother}>Submit Another</button></div>
  </section>
}

function NotificationsPage({ notifications, onToggle, onDeleteAll, onMarkAllRead }) {
  return <section className="workspace-panel user-notifications-page">
    <div className="user-notifications-heading"><div><h2>All Advisories &amp; Alerts</h2><p>Sample notices only; read and delete changes are held in memory and are not synced to an account.</p></div><div><button onClick={onDeleteAll}>Delete All</button><button onClick={onMarkAllRead}>Mark All as Read</button></div></div>
    <div className="user-notification-list">{notifications.length ? notifications.map(item => <article className={`user-notification-row ${item.unread ? 'is-unread' : ''}`} key={item.id}>
      <span className={`user-notification-icon tone-${item.tone}`}><Icon name={item.icon} /></span><button onClick={() => onToggle(item.id)}><strong>{item.title}</strong><small>{item.detail}</small></button><time>{item.time}</time>
    </article>) : <div className="workspace-empty"><span className="empty-state-icon"><Icon name="fa-bell-slash" /></span><strong>No notifications</strong><span>New booking and facility updates will appear here.</span></div>}</div>
  </section>
}

function ProfilePage({ user, onUserUpdate, preview }) {
  const profileFormRef = useRef(null)
  const [profile, setProfile] = useState({
    fullName: user.fullName || '',
    email: user.email || '',
    address: user.address || '',
    contact: user.contactNumber || user.phoneNumber || '',
    programDepartment: user.programDepartment || '',
  })
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeType, setNoticeType] = useState('success')
  const [saving, setSaving] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [passwordNotice, setPasswordNotice] = useState('')
  const [preferences, setPreferences] = useState(() => {
    const defaults = { language: 'English (United States)', theme: 'System Adaptive (Light Theme)', emailUpdates: true, maintenanceAlerts: true, eventReminders: false }
    try {
      return { ...defaults, ...JSON.parse(localStorage.getItem(`kalampusan.profile-preferences.${user.userId || user.email}`) || '{}') }
    } catch {
      return defaults
    }
  })
  const [photo, setPhoto] = useState(() => {
    try {
      return localStorage.getItem(`kalampusan.profile-photo.${user.userId || user.email}`) || ''
    } catch {
      return ''
    }
  })
  const update = (field, value) => setProfile(current => ({ ...current, [field]: value }))
  const [profileUpdated] = useState(() => dateLabel(new Date().toISOString().slice(0, 10), { month: 'long', day: 'numeric', year: 'numeric' }))

  const saveProfile = async event => {
    event.preventDefault()
    setNotice('')
    setSaving(true)
    const profileDetails = {
      fullName: profile.fullName.trim(),
      address: profile.address.trim(),
      contactNumber: profile.contact.trim(),
      programDepartment: profile.programDepartment.trim(),
    }
    try {
      const updated = preview ? profileDetails : await authRequest('/profile', { body: profileDetails })
      setProfile(current => ({ ...current, ...updated, contact: updated.contactNumber ?? current.contact }))
      onUserUpdate?.(updated)
      setEditing(false)
      setNoticeType('success')
      setNotice(preview ? 'Profile changes are local to this preview.' : 'Your profile details have been saved.')
    } catch (error) {
      setNoticeType('error')
      setNotice(error.message || 'Could not save your profile. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const savePreferences = next => {
    setPreferences(next)
    try {
      localStorage.setItem(`kalampusan.profile-preferences.${user.userId || user.email}`, JSON.stringify(next))
      setNoticeType('success')
      setNotice('Preferences saved on this device.')
    } catch {
      setNoticeType('error')
      setNotice('Preferences changed for this visit but could not be saved on this device.')
    }
  }

  const handlePhoto = event => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setNoticeType('error')
      setNotice('Choose an image file to use as your profile picture.')
      event.target.value = ''
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setNoticeType('error')
      setNotice('Please choose an image smaller than 2 MB.')
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setNoticeType('error')
        setNotice('Could not read the selected image.')
        return
      }
      try {
        localStorage.setItem(`kalampusan.profile-photo.${user.userId || user.email}`, reader.result)
        setPhoto(reader.result)
        window.dispatchEvent(new CustomEvent('kalampusan:profile-photo', { detail: reader.result }))
        setNoticeType('success')
        setNotice('Profile picture saved on this device.')
      } catch {
        setNoticeType('error')
        setNotice('This image could not be saved in this browser. Try a smaller image.')
      }
    }
    reader.onerror = () => {
      setNoticeType('error')
      setNotice('Could not read the selected image.')
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  const changePassword = async event => {
    event.preventDefault()
    setPasswordNotice('')
    const form = new FormData(event.currentTarget)
    const currentPassword = form.get('currentPassword')
    const newPassword = form.get('newPassword')
    const confirmPassword = form.get('confirmPassword')
    if (newPassword !== confirmPassword) {
      setPasswordNotice('The new passwords do not match.')
      return
    }
    if (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,64}$/.test(String(newPassword))) {
      setPasswordNotice('Use 8–64 characters with an uppercase letter, a number, and a special character.')
      return
    }
    setSaving(true)
    try {
      if (!preview) await authRequest('/change-password', { body: { currentPassword, newPassword } })
      setPasswordOpen(false)
      setPasswordNotice('')
      setNoticeType(preview ? 'warning' : 'success')
      setNotice(preview ? 'Password changes are unavailable in preview mode.' : 'Your password has been changed.')
    } catch (error) {
      setPasswordNotice(error.message || 'Could not change your password. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="user-profile-page">
    <section className="workspace-panel user-profile-banner"><div className="user-profile-avatar-wrap"><span className="user-profile-avatar">{photo ? <img src={photo} alt="Profile" /> : initials(profile.fullName)}</span><label className="user-profile-photo-button" title="Change profile picture"><Icon name="fa-camera" /><input type="file" accept="image/*" onChange={handlePhoto} aria-label="Choose a profile picture" /></label></div><div><h2>{profile.fullName}</h2><span className="user-verified-badge"><Icon name="fa-circle-check" /> VERIFIED USER</span><p>{user.studentId ? `Student ID: ${user.studentId}` : user.userId ? `Student ID: ${user.userId}` : 'Student ID: CTU-ARG-2023-0192'}<br />{profile.programDepartment || 'College of Technology · Bachelor of Science in Information Technology (BSIT)'}</p></div></section>
    <div className="user-profile-grid">
      <section className="workspace-panel user-profile-card"><h2>Account Information</h2>
        <form id="user-profile-form" ref={profileFormRef} onSubmit={saveProfile}>
          <FormField label="Full Name *"><input value={profile.fullName} onChange={event => update('fullName', event.target.value)} disabled={!editing} required minLength="2" maxLength="100" /></FormField>
          <FormField label="Email Address *"><input type="email" value={profile.email} disabled /></FormField>
          <FormField label="Address"><input value={profile.address} onChange={event => update('address', event.target.value)} disabled={!editing} maxLength="200" placeholder="Add your address" /></FormField>
          <FormField label="Contact Number"><input type="tel" value={profile.contact} onChange={event => update('contact', event.target.value)} disabled={!editing} maxLength="20" placeholder="Add your contact number" /></FormField>
          {editing && <FormField label="Program / Department"><input value={profile.programDepartment} onChange={event => update('programDepartment', event.target.value)} disabled={user.accountType === 'Outsider'} maxLength="120" /></FormField>}
          <small className="user-profile-updated">Last profile update: {user.updatedAtUtc ? dateLabel(user.updatedAtUtc.slice(0, 10), { month: 'long', day: 'numeric', year: 'numeric' }) : profileUpdated}</small>
        </form>
        <div className="user-profile-actions">{editing ? <><button type="button" className="user-back-button" onClick={() => { setEditing(false); setNotice('') }}>Cancel</button><button type="button" className="workspace-primary-button" onClick={() => profileFormRef.current?.requestSubmit()} disabled={saving}>{saving ? 'Saving…' : 'Save Details'}</button></> : <><button type="button" className="user-back-button" onClick={() => { setPasswordNotice(''); setPasswordOpen(true) }}>Change Password</button><button type="button" className="workspace-primary-button" onClick={() => { setNotice(''); setEditing(true) }}>Change Details</button></>}</div>
      </section>
      <section className="workspace-panel user-profile-card"><h2>System Preferences</h2><p className="user-profile-notice">Preferences are saved on this device only.</p>
        <FormField label="Default Display Language"><select value={preferences.language} onChange={event => savePreferences({ ...preferences, language: event.target.value })}><option>English (United States)</option><option>Filipino</option></select></FormField>
        <FormField label="Portal Theme Mode"><select value={preferences.theme} onChange={event => savePreferences({ ...preferences, theme: event.target.value })}><option>System Adaptive (Light Theme)</option><option>Dark Theme</option></select></FormField>
        <h3>Notification Rules</h3>
        {[['emailUpdates', 'School Email Updates', 'Receive booking approvals and status logs immediately.'], ['maintenanceAlerts', 'Real-time Maintenance Alerts', 'Get urgent notifications about facility closures.'], ['eventReminders', 'Event Reminders', 'Receive a reminder email 2 hours before your schedule.']].map(([key, title, detail]) => <label className="user-preference-row" key={key}><span><strong>{title}</strong><small>{detail}</small></span><input type="checkbox" checked={preferences[key]} onChange={() => savePreferences({ ...preferences, [key]: !preferences[key] })} /><i /></label>)}
      </section>
    </div>
    {notice && <p className={`user-profile-notice user-profile-notice-${noticeType}`} role="status">{notice}</p>}
    {passwordOpen && <div className="user-modal-backdrop"><form className="user-password-modal" onSubmit={changePassword}><h2>Change Password</h2><FormField label="Current Password"><input name="currentPassword" type="password" autoComplete="current-password" required /></FormField><FormField label="New Password"><input name="newPassword" type="password" autoComplete="new-password" minLength="8" maxLength="64" required /></FormField><FormField label="Confirm Password"><input name="confirmPassword" type="password" autoComplete="new-password" minLength="8" maxLength="64" required /></FormField>{passwordNotice && <p className="user-profile-notice user-profile-notice-error" role="alert">{passwordNotice}</p>}<div><button type="button" className="user-back-button" onClick={() => setPasswordOpen(false)}>Cancel</button><button className="workspace-primary-button" type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update Password'}</button></div></form></div>}
  </div>
}

export default function UserPortal({ user, onLogout, onUserUpdate, preview = false }) {
  const [portalUser, setPortalUser] = useState(user)
  const [activeSection, setActiveSection] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [bookingStep, setBookingStep] = useState(1)
  const [bookingScreen, setBookingScreen] = useState('form')
  const [bookingForm, setBookingForm] = useState(() => initialBookingForm(user, preview))
  const [bookings, setBookings] = useState(initialBookingRows)
  const [selectedBooking, setSelectedBooking] = useState(null)
  const [bookingView, setBookingView] = useState('list')
  const [cancelReason, setCancelReason] = useState('')
  const [cancelDialog, setCancelDialog] = useState(false)
  const [bookingNotice, setBookingNotice] = useState('')
  const [feedback, setFeedback] = useState(initialFeedback)
  const [submittedFeedback, setSubmittedFeedback] = useState(null)
  const [feedbackScreen, setFeedbackScreen] = useState('form')
  const [notifications, setNotifications] = useState(initialNotifications)
  const [currentTime] = useState(() => Date.now())

  const unreadCount = notifications.filter(item => item.unread).length
  const dataNotice = preview
    ? 'Preview data only. Changes are not sent to account services; profile photos and preferences are saved only on this device.'
    : 'Booking, feedback, and notification data are samples. Profile details and passwords use account services; photos and preferences stay on this device.'
  const selectedSection = userSections.some(item => item.id === activeSection) ? activeSection : 'overview'
  const selectedBookingIsEligible = selectedBooking
    ? bookingStartTimestamp(selectedBooking) - currentTime >= 48 * 60 * 60 * 1000
    : false

  const navigate = section => {
    setActiveSection(section)
    setMenuOpen(false)
    setBookingNotice('')
    setCancelDialog(false)
    if (section === 'book') {
      setBookingStep(1)
      setBookingScreen('form')
    }
    if (section === 'my-bookings') {
      setBookingView('list')
      setSelectedBooking(null)
      setCancelReason('')
    }
    if (section === 'feedback') {
      setFeedbackScreen('form')
      setSubmittedFeedback(null)
    }
  }

  const beginBookingOnDate = date => {
    setBookingForm(current => ({ ...current, date }))
    setBookingStep(1)
    setBookingScreen('form')
    navigate('book')
  }

  const submitBooking = () => {
    const booking = {
      id: `BK-${Date.now().toString().slice(-6)}`,
      title: bookingForm.title,
      date: bookingForm.date,
      time: `${new Date(`1970-01-01T${bookingForm.startTime}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })} - ${new Date(`1970-01-01T${bookingForm.endTime}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`,
      organization: bookingForm.department || portalUser.organizationName || portalUser.fullName,
      status: 'Pending',
      facility: 'Kalampusan Gymnasium',
      court: 'Main Gymnasium',
      attendees: Number(bookingForm.attendees),
      purpose: bookingForm.purpose,
      equipment: [
        ...equipmentOptions.filter(item => bookingForm.equipment[item.id] > 0).map(item => `${bookingForm.equipment[item.id]} ${item.label}`),
        ...(bookingForm.fullAudio ? ['Full audio setup'] : []),
      ],
      payment: 'Awaiting admin review',
      requestTypes: [...bookingForm.requestTypes, ...(bookingForm.otherRequest.trim() ? [`Other: ${bookingForm.otherRequest.trim()}`] : [])],
      timeline: [['Submitted', `${new Date().toLocaleDateString('en-US')} · Awaiting admin review`]],
    }
    setBookings(current => [booking, ...current])
    setSelectedBooking(booking)
    setBookingScreen('submitted')
  }

  const submitFeedback = form => {
    const item = {
      id: `FB-${Date.now().toString().slice(-4)}`,
      title: form.type,
      detail: form.message,
      status: 'Pending Review',
      date: 'Just now',
    }
    setFeedback(current => [item, ...current])
    setSubmittedFeedback({ ...form, title: form.type, sessionType: bookingForm.bookingFor, date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) })
    setFeedbackScreen('submitted')
  }

  const confirmCancellation = () => {
    if (!selectedBooking) return
    const cancelledBooking = { ...selectedBooking, status: 'Cancelled', cancellationReason: cancelReason }
    setBookings(current => current.map(item => item.id === selectedBooking.id ? cancelledBooking : item))
    setSelectedBooking(cancelledBooking)
    setCancelDialog(false)
    setBookingView('cancelled')
  }

  let pageTitle = 'Dashboard Overview'
  let content

  if (selectedSection === 'overview') content = <UserHome user={portalUser} bookings={bookings} onNavigate={navigate} />
  else if (selectedSection === 'calendar') {
    pageTitle = 'Gym Scheduling Calendar'
    content = <CalendarPage bookings={bookings} onReserve={beginBookingOnDate} />
  } else if (selectedSection === 'book') {
    pageTitle = bookingScreen === 'submitted' ? 'Booking Specifications' : 'Book Details'
    content = bookingScreen === 'submitted'
      ? <BookingSubmitted booking={selectedBooking} onHome={() => navigate('overview')} onBookings={() => navigate('my-bookings')} />
      : <BookingWizard step={bookingStep} form={bookingForm} setForm={setBookingForm} user={portalUser} notice={bookingNotice} setNotice={setBookingNotice} onStep={setBookingStep} onExit={() => navigate('overview')} onSubmit={submitBooking} />
  } else if (selectedSection === 'my-bookings') {
    pageTitle = bookingView === 'list' ? 'My Facility Bookings' : 'Booking Specifications'
    if (bookingView === 'detail') content = <BookingDetails booking={selectedBooking} onBack={() => setBookingView('list')} onCancel={booking => { setSelectedBooking(booking); setBookingView('cancel-review') }} />
    else if (bookingView === 'cancel-review') content = <>
      <CancellationReview booking={selectedBooking} reason={cancelReason} setReason={setCancelReason} eligible={selectedBookingIsEligible} onBack={() => setBookingView('list')} onContinue={() => setCancelDialog(true)} />
      {cancelDialog && <CancelConfirmation booking={selectedBooking} reason={cancelReason} onKeep={() => setCancelDialog(false)} onConfirm={confirmCancellation} />}
    </>
    else if (bookingView === 'cancelled') content = <BookingCancelled booking={selectedBooking} onBack={() => { setBookingView('list'); setSelectedBooking(null) }} />
    else content = <MyBookings bookings={bookings} onView={booking => { setSelectedBooking(booking); setBookingView('detail') }} onCancel={booking => { setSelectedBooking(booking); setCancelReason(''); setBookingView('cancel-review') }} onNewBooking={() => navigate('book')} />
  } else if (selectedSection === 'feedback') {
    pageTitle = 'Review & Feedback'
    content = feedbackScreen === 'submitted'
      ? <FeedbackSubmitted feedback={submittedFeedback} onHome={() => navigate('overview')} onSubmitAnother={() => { setFeedbackScreen('form'); setSubmittedFeedback(null) }} />
      : <FeedbackPage feedback={feedback} onSubmit={submitFeedback} />
  } else if (selectedSection === 'notifications') {
    pageTitle = 'Notification Feed'
    content = <NotificationsPage notifications={notifications} onToggle={id => setNotifications(current => current.map(item => item.id === id ? { ...item, unread: false } : item))} onDeleteAll={() => setNotifications([])} onMarkAllRead={() => setNotifications(current => current.map(item => ({ ...item, unread: false })))} />
  } else {
    pageTitle = 'My Profile'
    content = <ProfilePage user={portalUser} onUserUpdate={updated => { setPortalUser(current => ({ ...current, ...updated })); onUserUpdate?.(updated) }} preview={preview} />
  }

  return <DashboardLayout user={portalUser} role="User" sections={userSections} activeSection={selectedSection} onNavigate={navigate} onLogout={onLogout} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen(open => !open)} preview={preview} headerTitle={pageTitle} notificationCount={unreadCount}><div className="user-session-notice" role="note"><Icon name="fa-circle-info" /><span>{dataNotice}</span></div>{content}</DashboardLayout>
}
