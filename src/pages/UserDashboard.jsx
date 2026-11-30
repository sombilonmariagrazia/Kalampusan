import { useCallback, useEffect, useRef, useState } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import { apiRequest, authRequest } from '../services/authApi'
import '../styles/Dashboard.css'
import '../styles/UserDashboard.css'

const userSections = [
  { id: 'overview', label: 'Home', icon: 'fa-house' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'book', label: 'Book', icon: 'fa-circle-plus' },
  { id: 'my-bookings', label: 'My Bookings', icon: 'fa-clipboard-list' },
  { id: 'feedback', label: 'Review & Feedback', icon: 'fa-toolbox' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'about', label: 'About', icon: 'fa-circle-info' },
  { id: 'profile', label: 'Profile', icon: 'fa-user' },
]

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

function statusClass(status = '') {
  const value = status.toLowerCase()
  if (['active', 'verified', 'available', 'published', 'completed', 'approved'].some(word => value.includes(word))) return 'success'
  if (['progress', 'review', 'unread', 'new', 'reported', 'submitted', 'pending'].some(word => value.includes(word))) return 'warning'
  if (['correction', 'rejected', 'inactive', 'cancelled'].some(word => value.includes(word))) return 'danger'
  return 'neutral'
}

const sampleBookings = [
  { title: 'Stress and Anxiety Management Seminar', date: 'Nov 12, 2026 · Completed event', organization: 'CTUAC Peer Facilitator', status: 'Completed' },
  { title: 'COTE Academic Convocation 2026', date: 'Dec 2, 2026 · 8:00 AM – 12:00 PM', organization: 'COTE Department', status: 'Approved' },
  { title: 'Badminton Tryouts', date: 'Dec 8, 2026 · 3:00 PM – 6:00 PM', organization: 'Athletics Office', status: 'Pending' },
]

const initialFeedbackRecords = [
  { id: 'FB-104', status: 'Pending Review', title: 'Request: Extend evening operating hours', detail: 'We are reviewing the feasibility of extending gym hours until 10 PM.', date: 'Just now' },
  { id: 'FB-103', status: 'Reviewed', title: 'Great session, but water fountain was empty', detail: 'Thank you for your feedback. We will assess the water coolers and refill before peak hours.', date: 'Oct 23, 2026' },
  { id: 'FB-102', status: 'Implemented', title: 'Suggestion: Add more yoga mats', detail: 'We have ordered 20 additional premium yoga mats based on your request.', date: 'Oct 15, 2026' },
]

const previewCalendarEvents = [
  { date: '2026-09-29', title: 'Court Maintenance', type: 'blocked', detail: 'Court maintenance · Facility unavailable' },
  { date: '2026-10-05', title: 'Intramurals Prep', type: 'approved', detail: 'Approved booking · Campus Recreation' },
  { date: '2026-10-12', title: 'Stress & Anxiety Management Seminar', type: 'approved', detail: 'Approved booking · CTUAC Peer Facilitator' },
  { date: '2026-10-14', title: 'CTU Basketball Practice', type: 'ongoing', detail: 'Ongoing activity · Athletics Office' },
  { date: '2026-10-16', title: 'Basketball General Practice', type: 'pending', detail: 'Pending request · Athletics Office' },
  { date: '2026-10-27', title: 'COTE Academic Convocation', type: 'approved', detail: 'Approved booking · COTE Department' },
  { date: '2026-12-02', title: 'COTE Academic Convocation 2026', type: 'approved', detail: 'Approved booking · COTE Department' },
  { date: '2026-12-08', title: 'Badminton Tryouts', type: 'pending', detail: 'Pending request · Athletics Office' },
]

const equipmentRequisitionItems = [
  { key: 'chairs', label: 'Monoblocks / Plastic chair', icon: 'fa-chair', inventory: 500, unit: '' },
  { key: 'microphones', label: 'Wireless Microphones', icon: 'fa-microphone', inventory: 4, unit: 'units' },
  { key: 'fans', label: 'Industrial Floor Fans', icon: 'fa-fan', inventory: 4, unit: 'units' },
  { key: 'airConditioners', label: 'Air Conditioners', icon: 'fa-snowflake', inventory: 4, unit: 'units' },
]

function UserOverview({ user, preview, onNavigate }) {
  const [monthName] = useState(() => new Date().toLocaleDateString('en-US', { month: 'long' }))
  const campusGalleryRef = useRef(null)
  const scrollCampusGallery = direction => campusGalleryRef.current?.scrollBy({ left: direction * 420, behavior: 'smooth' })
  return <div className="user-home-content">
    <section className="user-welcome-card">
      <div><h2>Welcome back, {user.fullName.split(' ')[0]}!</h2><p>Check CTU Argao Gym availability and track your requests.</p></div>
      <button onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Book Now</button>
    </section>

    <section className="user-campus-gallery" aria-labelledby="user-campus-gallery-title">
      <div className="user-campus-gallery-heading">
        <div><h2 id="user-campus-gallery-title">Around the Kalampusan Gym</h2><p>A look at the gym and campus events at CTU Argao.</p></div>
        <div className="user-campus-gallery-controls">
          <span><Icon name="fa-location-dot" /> Argao Campus</span>
          <button type="button" aria-label="Scroll photos left" onClick={() => scrollCampusGallery(-1)}><Icon name="fa-chevron-left" /></button>
          <button type="button" aria-label="Scroll photos right" onClick={() => scrollCampusGallery(1)}><Icon name="fa-chevron-right" /></button>
        </div>
      </div>
      <div className="user-campus-gallery-grid" ref={campusGalleryRef}>
        <article className="user-campus-photo user-campus-photo-entrance">
          <img src="/images/gym-entrance.jpg" alt="Entrance to the CTU Argao gym" loading="lazy" />
          <div><strong>Gym entrance</strong><span>CTU Argao Campus</span></div>
        </article>
        <article className="user-campus-photo">
          <img src="/images/gym-interior.jpg" alt="The gym set up with chairs for a campus event" loading="lazy" />
          <div><strong>Inside the gym</strong><span>Ready for campus events</span></div>
        </article>
        <article className="user-campus-photo">
          <img src="/images/cyber-days-2026.jpg" alt="Students and faculty at Cyber Days 2026" loading="lazy" />
          <div><strong>Cyber Days 2026</strong><span>November 24–25</span></div>
        </article>
      </div>
    </section>

    <section className="user-stat-grid" aria-label="Booking summary">
      <article className="user-stat-card"><p>Upcoming Bookings</p><strong className="user-stat-green">{preview ? '1 Active' : '—'}</strong><small>{preview ? 'Next event: Dec 2' : 'Booking data will appear here'}</small></article>
      <article className="user-stat-card"><p>Pending Requests</p><strong className="user-stat-gold">{preview ? '2 Requests' : '—'}</strong><small>{preview ? 'Awaiting staff review' : 'No connected booking data yet'}</small></article>
      <article className="user-stat-card"><p>Total Monthly Bookings</p><strong className="user-stat-blue">{preview ? '14 Bookings' : '—'}</strong><small>{preview ? `Student & organization events · ${monthName}` : 'Monthly total will appear here'}</small></article>
    </section>

    <section className="user-home-lower-grid">
      <article className="workspace-panel user-bookings-panel">
        <div className="user-panel-heading"><h2>My Recent Bookings</h2><button onClick={() => onNavigate('my-bookings')}>View All</button></div>
        {preview ? <div className="user-booking-list">{sampleBookings.map(booking => <div className="user-booking-item" key={booking.title}>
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

function UserBookDetails({ user, preview, onBack, onSubmitted, bookingDraft }) {
  const accountType = user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType
  const organizationRole = user.organizationRole || user.membershipRole
  const [memberships, setMemberships] = useState(() => Array.isArray(user.organizations) ? user.organizations : user.organizationName ? [{ organizationName: user.organizationName, role: organizationRole, adviserApproved: preview }] : [])
  useEffect(() => {
    if (preview || accountType !== 'Student') return
    let cancelled = false
    apiRequest('/organizations/mine').then(items => {
      if (!cancelled) setMemberships(Array.isArray(items) ? items : [])
    }).catch(() => { if (!cancelled) setMemberships([]) })
    return () => { cancelled = true }
  }, [accountType, preview, user.userId])
  const eligibleOrganizationChoices = memberships.flatMap(membership => {
    const status = String(membership.status || membership.membershipStatus || 'Active').toLowerCase()
    const role = String(membership.role || membership.requestedRole || membership.membershipRole || membership.organizationRole || organizationRole || '').toLowerCase()
    const name = membership.organizationName || membership.name || membership.organization?.name || membership.orgName
    const adviserApproved = membership.adviserApproved === true || String(membership.approvedByRole || '').toLowerCase() === 'faculty adviser' || String(membership.approvedByRole || '').toLowerCase() === 'org adviser'
    const eligible = accountType === 'Faculty / Staff' || (['leader', 'assistant'].includes(role) && membership.isActive !== false && ['active', 'approved'].includes(status) && adviserApproved)
    return eligible && name ? [{ name, role }] : []
  })
  const organizationChoices = accountType === 'Student' ? eligibleOrganizationChoices.slice(0, 1) : eligibleOrganizationChoices
  if (accountType === 'Faculty / Staff' && user.programDepartment && !organizationChoices.some(option => option.name === user.programDepartment)) {
    organizationChoices.push({ name: user.programDepartment, role: 'Faculty / Staff' })
  }
  const canBookForOrganization = accountType === 'Faculty / Staff' || organizationChoices.length > 0
  const bookingTypes = accountType === 'Outsider'
    ? ['Outsider']
    : ['Personal Use', 'Organization / Department']
  const [form, setForm] = useState(() => ({
    title: bookingDraft?.title || (preview ? 'COTE Academic Convocation 2026' : ''),
    bookingFor: preview && accountType === 'Student' && canBookForOrganization ? 'Organization / Department' : bookingTypes[0],
    purpose: bookingDraft?.purpose || (preview ? 'To reserve the gymnasium for an academic activity that brings students, faculty, and university officials together.' : ''),
    date: bookingDraft?.date || (preview ? '2026-12-02' : ''),
    startTime: bookingDraft?.startTime || (preview ? '08:00' : ''),
    endTime: bookingDraft?.endTime || (preview ? '12:00' : ''),
    attendees: bookingDraft?.attendees ? String(bookingDraft.attendees) : (preview ? '100' : ''),
  }))
  const [step, setStep] = useState(1)
  const [equipment, setEquipment] = useState(() => preview ? { chairs: '100', microphones: '2', fans: '4', airConditioners: '2', soundSystem: true } : {})
  const [requester, setRequester] = useState(() => ({
    classification: accountType === 'Outsider' ? 'Campus outsider / external organization' : 'Internal / campus requester',
    organization: form.bookingFor === 'Organization / Department' ? organizationChoices[0]?.name || '' : 'Regular',
    name: user.fullName || '',
    contactNumber: user.contactNumber || (preview ? '09123456789' : ''),
    address: user.address || (preview ? 'Argao, Cebu' : ''),
  }))
  const [organizationOther, setOrganizationOther] = useState('')
  const [requestTypes, setRequestTypes] = useState(() => preview ? ['Kalampusan Gymnasium with air-conditioning and sound system'] : [])
  const [otherRequest, setOtherRequest] = useState('')
  const [acceptedRules, setAcceptedRules] = useState(false)
  const [showDisclosure, setShowDisclosure] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [notice, setNotice] = useState('')
  const [earliestBookingDate] = useState(() => {
    const earliest = new Date()
    earliest.setDate(earliest.getDate() + 2)
    return `${earliest.getFullYear()}-${String(earliest.getMonth() + 1).padStart(2, '0')}-${String(earliest.getDate()).padStart(2, '0')}`
  })
  const update = (name, value) => setForm(current => ({ ...current, [name]: value }))
  const duration = form.startTime && form.endTime
    ? Math.max(0, (new Date(`1970-01-01T${form.endTime}`).getTime() - new Date(`1970-01-01T${form.startTime}`).getTime()) / 3600000)
    : 0
  const facultyPersonalUse = accountType === 'Faculty / Staff' && form.bookingFor === 'Personal Use'
  const outsiderRateApplies = accountType === 'Outsider' || facultyPersonalUse
  const dateLabel = form.date ? new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : ''
  const formatTime = value => value ? new Date(`1970-01-01T${value}`).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : '—'

  const continueBooking = event => {
    event.preventDefault()
    if (step === 1) {
      if (!form.title.trim() || !form.purpose.trim() || !form.date || !form.startTime || !form.endTime || !form.attendees) return setNotice('Fill in each required field before continuing.')
      if (form.date < earliestBookingDate) return setNotice('Submit booking requests at least 2 days before the activity date.')
      if (duration <= 0) return setNotice('Expected end time must be later than start time.')
      if (duration > 4) return setNotice('A booking request can be up to 4 hours long. Adjust the requested times to continue.')
      if (Number(form.attendees) < 1) return setNotice('Enter at least one participant.')
      if (form.bookingFor === 'Organization / Department' && !canBookForOrganization) return setNotice('Organization / Department booking requires an active Leader or Assistant membership approved by that organization’s faculty adviser, or a faculty / staff requester.')
    }
    if (step === 2) {
      if (!requester.classification || !requester.name.trim() || !requester.contactNumber.trim() || !requester.address.trim()) return setNotice('Complete all requester information before continuing.')
      if (form.bookingFor === 'Organization / Department' && (!requester.organization || requester.organization === 'Regular' || (requester.organization === 'Other' && !organizationOther.trim()))) return setNotice('Choose or enter the organization or department for this booking.')
      if (/\d/.test(requester.name)) return setNotice('Enter the requester name using letters only.')
      if (requester.contactNumber.replace(/\D/g, '').length < 7) return setNotice('Enter a valid contact number.')
      if (!requestTypes.length) return setNotice('Select at least one type of facility request.')
      if (requestTypes.includes('Others') && !otherRequest.trim()) return setNotice('Describe the other facility request.')
    }
    if (step === 3) {
      const overLimit = equipmentRequisitionItems.find(item => Number(equipment[item.key] || 0) > item.inventory)
      if (overLimit) return setNotice(`The requested ${overLimit.label.toLowerCase()} exceed available inventory (${overLimit.inventory}).`)
    }
    if (step === 4 && !showDisclosure) {
      setNotice('')
      setShowDisclosure(true)
      return
    }
    if (step === 4 && showDisclosure && !acceptedRules) return setNotice('Read and accept the facility rules before submitting this request.')
    setNotice('')
    if (step < 4) setStep(current => current + 1)
    else { setSubmitted(true); onSubmitted() }
  }
  const editBookingStep = targetStep => { setNotice(''); setAcceptedRules(false); setShowDisclosure(false); setStep(targetStep) }
  const goBack = () => {
    setNotice('')
    if (step === 1) onBack()
    else if (step === 4 && showDisclosure) setShowDisclosure(false)
    else setStep(current => current - 1)
  }

  if (submitted) {
    const facilityOptions = [
      requestTypes.some(type => type.toLowerCase().includes('air-conditioning')) && 'Air-conditioning',
      equipment.soundSystem ? 'Sound system' : requestTypes.some(type => type.toLowerCase().includes('sound system')) && 'Sound system',
      ...requestTypes.filter(type => type === 'Others').map(() => otherRequest),
    ].filter(Boolean)
    const equipmentSummary = [
      ...equipmentRequisitionItems.filter(item => Number(equipment[item.key] || 0) > 0).map(item => `${equipment[item.key]} ${item.key === 'chairs' ? 'plastic chairs' : item.label.toLowerCase()}`),
      ...(equipment.soundSystem ? ['Full sound system'] : []),
    ]
    return <section className="user-booking-submitted">
      <header><h2>Booking request prepared</h2><p>Your details passed the form checks. They have not been sent to staff because the booking API is not connected yet.</p></header>
      <div className="user-booking-submitted-grid">
        <article className="user-booking-submitted-card">
          <h3>Booking summary</h3>
          <section><strong>EVENT</strong><p>{form.title}</p>{requester.organization && <p>{requester.organization}</p>}</section>
          <section><strong>SCHEDULE</strong><p>{form.date ? `${new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${formatTime(form.startTime)}–${formatTime(form.endTime)} (${duration} hours)` : 'No schedule selected'}</p></section>
          <section><strong>FACILITY & OPTIONS</strong><p>Kalampusan Gymnasium</p><p>{facilityOptions.length ? `${facilityOptions.join(' + ')} requested` : 'Gymnasium only'}</p>{equipmentSummary.length > 0 && <p>{equipmentSummary.join(', ')}</p>}</section>
          <section><strong>BOOKING STATUS</strong><p>Disclosure agreement accepted</p><span className="user-pending-review">Preview only · not submitted</span></section>
        </article>
        <article className="user-booking-submitted-card user-booking-next-card">
          <h3>What happens next</h3>
          <section><strong>1. Connect the booking service</strong><p>The request form and validation are ready, but this project does not yet have an API endpoint to save booking requests.</p></section>
          <section><strong>2. Then staff can review requests</strong><p>Once the booking API and database tables are connected, submitted requests can appear in My Bookings for status tracking.</p></section>
          <section><strong>3. Payment follows approval</strong><p>Any applicable fee should be paid only after staff approval and verified through the campus cashier.</p></section>
          <p className="user-booking-payment-reminder">This preview has not created a booking record.</p>
        </article>
      </div>
      <div className="user-booking-submitted-actions"><button type="button" className="user-back-button" onClick={onBack}>Back to Dashboard</button><span className="user-booking-local-note">Local preview only · not saved as a booking</span></div>
    </section>
  }

  return <div className="user-booking-flow">
    <div className="user-booking-stepper" aria-label="Booking progress">
      {['Event Details', 'Information', 'Equipment', 'Review & Submit'].map((label, index) => <div className={`user-booking-step ${step === index + 1 ? 'step-current' : ''} ${step > index + 1 ? 'step-done' : ''}`} key={label}>
        <span>{step > index + 1 ? <Icon name="fa-check" /> : index + 1}</span><div><small>STEP {index + 1}</small><strong>{label}</strong></div>{index < 3 && <i />}
      </div>)}
    </div>
    <form onSubmit={continueBooking}>
      {step === 1 && <div className="user-booking-form-grid">
        <section className="user-booking-form-card">
          <header><h2>Event & Organizer Information</h2><p>Provide the core details of your organization or personal sports activity booking.</p></header>
          <div className="user-booking-fields">
            <label className="user-form-field"><span>Event / Activity Name</span><input value={form.title} onChange={event => update('title', event.target.value)} placeholder="Enter your event name" required /></label>
            <fieldset className="user-form-field user-booking-type-field"><legend>Booking For</legend><div className="user-booking-type-selector">
              {bookingTypes.map(type => {
                const disabled = type === 'Organization / Department' && !canBookForOrganization
                return <button type="button" key={type} disabled={disabled} aria-disabled={disabled} className={`${form.bookingFor === type ? 'selected' : ''} ${disabled ? 'user-type-unavailable' : ''}`} onClick={() => { update('bookingFor', type); setRequester(current => ({ ...current, organization: type === 'Organization / Department' ? current.organization && current.organization !== 'Regular' ? current.organization : organizationChoices[0]?.name || '' : 'Regular' })); setNotice('') }}>{type}</button>
              })}
            </div>{form.bookingFor === 'Organization / Department' && accountType === 'Student' && <small className="user-field-help">Choose an organization where you have an adviser-approved Leader or Assistant membership. Applying for a role does not grant booking access.</small>}{accountType === 'Faculty / Staff' && form.bookingFor === 'Personal Use' && <small className="user-field-help">Faculty / staff personal-use bookings are charged at the outsider rate: ₱15,000 per 4-hour block.</small>}{form.bookingFor === 'Organization / Department' && accountType !== 'Outsider' && <small className="user-field-help">Recognized school organization / academic program bookings are free and prioritized. Only students with an active Leader or Assistant membership approved by that organization’s faculty adviser may book for it. Faculty / staff may submit organization / department requests.</small>}{accountType === 'Student' && !canBookForOrganization && <small className="user-field-help">Organization booking is available after the organization’s faculty adviser approves your Leader or Assistant membership. Ask the adviser assigned to that organization about joining or checking your request.</small>}</fieldset>
            <label className="user-form-field"><span>Purpose of Booking</span><textarea value={form.purpose} onChange={event => update('purpose', event.target.value)} placeholder="Explain the purpose of your booking" required /></label>
          </div>
        </section>
        <section className="user-booking-form-card user-schedule-form-card">
          <header><h2>Schedule</h2><p>Choose your requested date and time. Final availability is checked before submission.</p></header>
          <div className="user-booking-fields">
            <label className="user-form-field"><span>Date & Day to be Used</span><input type="date" min={earliestBookingDate} value={form.date} onChange={event => update('date', event.target.value)} required /><small className="user-field-help">{dateLabel}</small></label>
            <div className="user-form-two-col">
              <label className="user-form-field"><span>Start Time</span><input type="time" value={form.startTime} onChange={event => update('startTime', event.target.value)} required /></label>
              <label className="user-form-field"><span>Expected End Time</span><input type="time" value={form.endTime} onChange={event => update('endTime', event.target.value)} required /></label>
              <label className="user-form-field"><span>Duration</span><input value={duration > 0 ? `${duration} ${duration === 1 ? 'hour' : 'hours'}` : 'Set times above'} readOnly /></label>
              <label className="user-form-field"><span>Expected Number of Participants</span><input type="number" min="1" value={form.attendees} onChange={event => update('attendees', event.target.value)} placeholder="e.g. 50" required /></label>
            </div>
          </div>
        </section>
      </div>}

      {step === 2 && <section className="user-booking-step-panel user-booking-step-two">
        <div className="user-booking-information-grid">
          <section className="user-booking-form-card user-booking-information-card">
            <header><h2>Information</h2><p>Please fill up completely and submit at least 2 days before the date of activity.</p></header>
            <div className="user-booking-fields">
              <label className="user-form-field"><span>Applicant Classification</span><input value={requester.classification} readOnly aria-readonly="true" /><small className="user-field-help">Set from your account type.</small></label>
              <label className="user-form-field"><span>Dept. / Organization</span><select required={form.bookingFor === 'Organization / Department'} value={requester.organization} onChange={event => setRequester(current => ({ ...current, organization: event.target.value }))}>{form.bookingFor !== 'Organization / Department' && <option value="Regular">Regular / Personal booking</option>}<option value="">Select organization / department</option>{organizationChoices.map(option => <option key={option.name} value={option.name}>{option.name}{accountType === 'Student' ? ` · ${option.role}` : ''}</option>)}{accountType === 'Faculty / Staff' && <option value="Other">Other school program / department</option>}</select>{requester.organization === 'Other' && accountType === 'Faculty / Staff' && <input aria-label="Enter school program or department name" required={form.bookingFor === 'Organization / Department'} value={organizationOther} onChange={event => setOrganizationOther(event.target.value)} placeholder="Enter school program or department" />}{form.bookingFor === 'Organization / Department' && accountType === 'Student' && organizationChoices.length === 0 && <small className="user-field-help">No adviser-approved Leader or Assistant membership is linked to your account yet. Contact the organization’s faculty adviser to request membership or check its status.</small>}</label>
              <label className="user-form-field"><span>Name of Requester</span><input value={requester.name} onChange={event => setRequester(current => ({ ...current, name: event.target.value }))} placeholder="Enter requester name" required /></label>
              <label className="user-form-field"><span>Contact Number</span><input type="tel" value={requester.contactNumber} onChange={event => setRequester(current => ({ ...current, contactNumber: event.target.value }))} placeholder="09XXXXXXXXX" required /></label>
              <label className="user-form-field"><span>Address</span><input value={requester.address} onChange={event => setRequester(current => ({ ...current, address: event.target.value }))} placeholder="Enter address" required /></label>
            </div>
          </section>
          <div className="user-booking-request-column">
            <section className="user-booking-form-card user-booking-request-card">
              <header><h2>Type of Request</h2></header>
              <div className="user-request-type-list">{[
                'Kalampusan Gymnasium with air-conditioning and sound system',
                'Kalampusan Gymnasium with air-conditioning only',
                'Kalampusan Gymnasium with sound system only',
                'Kalampusan Gymnasium only',
                'Others',
              ].map(type => <label key={type} className="user-request-type-option"><input type="checkbox" checked={requestTypes.includes(type)} onChange={event => setRequestTypes(current => event.target.checked ? [...current, type] : current.filter(item => item !== type))} /><span>{type === 'Others' ? 'Others (Please specify):' : type}</span>{type === 'Others' && requestTypes.includes('Others') && <input className="user-request-other-input" value={otherRequest} onChange={event => setOtherRequest(event.target.value)} aria-label="Specify other facility request" />}</label>)}</div>
              <div className="user-booking-facility-note"><strong>Facility selection note</strong><span>Requested facility options and equipment are confirmed by staff during review.</span></div>
            </section>
            <section className="user-booking-schedule-summary"><strong>{form.date ? `${new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${formatTime(form.startTime)}–${formatTime(form.endTime)} · ${duration} hours` : 'Date and time not selected'}</strong><span>Kalampusan Gymnasium · {requestTypes.some(type => type.toLowerCase().includes('air-conditioning')) ? 'Air-conditioning' : 'Facility'} + {requestTypes.some(type => type.toLowerCase().includes('sound system')) ? 'sound requested' : 'request'}</span>{form.bookingFor === 'Organization / Department' && accountType !== 'Outsider' && <b>Recognized school organization / program bookings are free and prioritized.</b>}{outsiderRateApplies && <b>₱15,000 per 4-hour block · Pay at the campus cashier only after staff approval.</b>}<small>Requests are confirmed only after staff approval. The form currently allows a maximum of 4 hours per request.</small></section>
          </div>
        </div>
      </section>}

      {step === 3 && <section className="user-booking-step-panel user-equipment-requisition-panel">
        <header><h2>Gymnasium Equipment Requisition</h2><p>Specify requests needed. Damage or loss triggers accountability against the requesting organization.</p></header>
        <div className="user-equipment-table-wrap"><table className="user-equipment-table"><thead><tr><th>Equipment Item</th><th>Available Inventory</th><th>Quantity Requested</th></tr></thead><tbody>
          {equipmentRequisitionItems.map(item => <tr key={item.key}>
            <td><span className="user-equipment-table-item"><span className="user-equipment-table-icon"><Icon name={item.icon} /></span><strong>{item.label}</strong></span></td>
            <td>{item.inventory}{item.unit ? ` ${item.unit}` : ''}</td>
            <td><input type="number" min="0" max={item.inventory} value={equipment[item.key] || ''} placeholder="0" onChange={event => setEquipment(current => ({ ...current, [item.key]: event.target.value }))} aria-label={`Quantity requested for ${item.label}`} /></td>
          </tr>)}
          <tr>
            <td><span className="user-equipment-table-item"><span className="user-equipment-table-icon"><Icon name="fa-music" /></span><span><strong>Integrated Sound System</strong><small>Requires facility tech supervisor oversight</small></span></span></td>
            <td>Standard Rig</td>
            <td><button type="button" className={`user-audio-setup-button ${equipment.soundSystem ? 'selected' : ''}`} aria-pressed={Boolean(equipment.soundSystem)} onClick={() => setEquipment(current => ({ ...current, soundSystem: !current.soundSystem }))}>{equipment.soundSystem ? 'Selected' : 'Full Audio Setup'}</button></td>
          </tr>
        </tbody></table></div>
      </section>}

      {step === 4 && !showDisclosure && <section className="user-booking-step-panel user-booking-review-panel user-booking-final-review">
        <header><h2>Review your booking request</h2><p>Check the details before accepting the disclosure.</p></header>
        <div className="user-final-review-grid">
          <article className="user-final-review-section"><h3>EVENT & ORGANIZATION <button type="button" onClick={() => editBookingStep(1)}>Edit</button></h3><p>{form.title}</p><p>Booking for: {form.bookingFor}</p><p>{requester.organization === 'Other' ? organizationOther : requester.organization || 'Organization to be provided'}</p></article>
          <article className="user-final-review-section"><h3>SCHEDULE & FACILITY <button type="button" onClick={() => editBookingStep(1)}>Edit</button></h3><p>{form.date ? `${new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${formatTime(form.startTime)}–${formatTime(form.endTime)} (${duration} hours)` : 'No date selected'}</p><p>Kalampusan Gymnasium</p><p>{requestTypes.some(type => type.toLowerCase().includes('air-conditioning')) ? 'Air-conditioning: Requested' : 'Air-conditioning: Not requested'} · {equipment.soundSystem ? 'Sound: Full Audio Setup' : requestTypes.some(type => type.toLowerCase().includes('sound system')) ? 'Sound: Requested' : 'Sound: Not requested'}</p></article>
          <article className="user-final-review-section"><h3>REQUESTER <button type="button" onClick={() => editBookingStep(2)}>Edit</button></h3><p>{requester.name} · {requester.classification}</p><p>Dept./Organization: {requester.organization === 'Other' ? organizationOther : requester.organization}</p><p>{requester.contactNumber} · {requester.address}</p></article>
          <article className="user-final-review-section"><h3>EQUIPMENT <button type="button" onClick={() => editBookingStep(3)}>Edit</button></h3><p>{equipmentRequisitionItems.filter(item => Number(equipment[item.key] || 0) > 0).map(item => `${equipment[item.key]} ${item.key === 'chairs' ? 'plastic chairs' : item.label.toLowerCase()}`).join(' · ') || 'No equipment requested'}</p>{equipment.soundSystem && <p>1 sound system · full sound system</p>}</article>
        </div>
        <aside className="user-fee-review"><strong>{form.bookingFor === 'Organization / Department' && accountType !== 'Outsider' ? 'School organization / program booking' : outsiderRateApplies ? facultyPersonalUse ? 'Faculty / staff personal-use fee' : 'Outsider fee' : 'Fee review'}</strong><p>{form.bookingFor === 'Organization / Department' && accountType !== 'Outsider' ? 'Recognized school organization and academic program bookings are free and receive scheduling priority.' : outsiderRateApplies ? '₱15,000 per 4-hour block, payable at the campus cashier only after staff approval.' : 'Ask campus staff whether any fee applies to this personal-use request.'}</p><small>{duration > 4 ? 'Requests over 4 hours are not allowed by the current form.' : 'The current form allows a maximum of 4 hours per request. No payment is due before approval.'}</small></aside>
      </section>}

      {step === 4 && showDisclosure && <section className="user-booking-step-panel user-booking-disclosure-panel">
        <header><h2>Disclosure agreement</h2><p>Read and accept before submitting this request.</p></header>
        <div className="user-booking-disclosure-rules">
          <section><h3>Facility rules</h3><p>Use the approved schedule and facilities. Food and beverages are allowed inside the gymnasium. Keep the area clean, dispose of waste properly, and follow campus safety rules.</p></section>
          <section><h3>Requester responsibilities</h3><p>Supervise attendees, care for facilities and equipment, report damage or incidents, and return equipment as arranged.</p></section>
          <section><h3>Cancellation terms</h3><p>Contact the admin to request cancellation. Cancellation and refund terms follow confirmed campus policy; no refund is guaranteed by this form.</p></section>
          <section><h3>School and personal booking fees</h3><p>Recognized school organization and academic program bookings are free and receive scheduling priority. The ₱15,000 per 4-hour block rate applies to outsider requests and faculty / staff personal-use requests. Pay at the campus cashier only after staff approval. Booking confirmation is not a receipt; staff issue a receipt after verifying payment.</p></section>
        </div>
        <label className="user-booking-accept"><input type="checkbox" checked={acceptedRules} onChange={event => setAcceptedRules(event.target.checked)} /><span>I have read and accept the facility rules, responsibilities, and applicable cancellation and payment terms.</span></label>
        <p className={`user-booking-disclosure-hint ${acceptedRules ? 'accepted' : ''}`}>{acceptedRules ? 'Disclosure accepted. You can submit this request.' : 'Accept the disclosure to enable submission.'}</p>
      </section>}

      {notice && <p className="user-booking-notice" role="status">{notice}</p>}
      <div className="user-booking-actions"><button type="button" className="user-back-button" onClick={goBack}>Back</button><button type="submit" className="user-next-button" disabled={step === 4 && showDisclosure && !acceptedRules}>{step === 4 && showDisclosure ? 'Finish Preview' : 'Next'} <Icon name={step === 4 && showDisclosure ? 'fa-check' : 'fa-arrow-right'} /></button></div>
    </form>
  </div>
}

function UserOrganizations({ user, preview, embedded = false }) {
  const [organizations, setOrganizations] = useState([])
  const [memberships, setMemberships] = useState([])
  const [adviserRequests, setAdviserRequests] = useState([])
  const [organizationId, setOrganizationId] = useState('')
  const [requestedRole, setRequestedRole] = useState('Assistant')
  const [loading, setLoading] = useState(!preview)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const isFaculty = ['FacultyStaff', 'Faculty / Staff'].includes(user.accountType)

  const fetchOrganizationData = useCallback(async () => {
    const [orgList, myMemberships] = await Promise.all([apiRequest('/organizations'), apiRequest('/organizations/mine')])
    let requests = []
    let adviserError = ''
    if (isFaculty) {
      try {
        const response = await apiRequest('/organizations/adviser/requests')
        requests = Array.isArray(response) ? response : []
      } catch (requestError) {
        if (!/forbid|authorized|403/i.test(requestError.message)) adviserError = requestError.message
      }
    }
    return {
      organizations: Array.isArray(orgList) ? orgList : [],
      memberships: Array.isArray(myMemberships) ? myMemberships : [],
      adviserRequests: requests,
      adviserError,
    }
  }, [isFaculty])

  const applyOrganizationData = data => {
    setOrganizations(data.organizations)
    setMemberships(data.memberships)
    setAdviserRequests(data.adviserRequests)
    if (data.adviserError) setError(data.adviserError)
  }

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) { setLoading(true); setError('') }
    try { applyOrganizationData(await fetchOrganizationData()) }
    catch (loadError) { setError(loadError.message || 'Could not load organization information.') }
    finally { setLoading(false) }
  }, [fetchOrganizationData])

  useEffect(() => {
    if (preview) return
    let active = true
    fetchOrganizationData()
      .then(data => { if (active) applyOrganizationData(data) })
      .catch(loadError => { if (active) setError(loadError.message || 'Could not load organization information.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchOrganizationData, preview])

  const submitMembership = async event => {
    event.preventDefault(); setSaving(true); setNotice(''); setError('')
    try {
      await apiRequest(`/organizations/${organizationId}/membership-requests`, { method: 'POST', body: { requestedRole } })
      setNotice('Request sent. You can book for this organization only after its faculty adviser approves it.')
      await load(true)
    } catch (requestError) { setError(requestError.message || 'Could not submit membership request.') }
    finally { setSaving(false) }
  }

  const reviewMembership = async (requestId, decision) => {
    setSaving(true); setNotice(''); setError('')
    try {
      await apiRequest(`/organizations/adviser/requests/${requestId}/decision`, { method: 'POST', body: { decision } })
      setNotice(`Membership request ${decision === 'approve' ? 'approved' : 'rejected'}.`)
      await load()
    } catch (reviewError) { setError(reviewError.message || 'Could not update this request.') }
    finally { setSaving(false) }
  }

  return <>
    {!embedded && <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>My Organization</h1><p>Students can belong to one school organization and request one role: Leader or Assistant.</p></div><button className="workspace-secondary-button" type="button" onClick={() => load(true)} disabled={loading}><Icon name="fa-arrows-rotate" /> Refresh</button></div>}
    {embedded && <div className="user-profile-organization-heading"><div><h3>Organization Access</h3><p>Student membership and gym booking eligibility</p></div><button className="workspace-secondary-button" type="button" onClick={() => load(true)} disabled={loading}><Icon name="fa-arrows-rotate" /> Refresh</button></div>}
    {preview ? <div className="user-home-empty"><strong>One organization at a time</strong><span>Students may request Leader or Assistant for one organization. Its faculty adviser approves the role before organization booking is enabled.</span></div> : <>
      {notice && <p className="user-membership-notice success" role="status">{notice}</p>}{error && <p className="user-membership-notice error" role="alert">{error}</p>}
      {loading ? <div className="user-home-empty"><span>Loading organizations…</span></div> : <>
        {!isFaculty && !memberships.some(item => ['pending', 'active'].includes(String(item.status || '').toLowerCase())) && <section className="workspace-panel user-membership-panel"><header><h2>Request an organization role</h2><p>Choose one organization and apply as its Leader or Assistant. Your faculty adviser must approve the request before you can book the gym for it.</p></header>
          <form className="user-membership-request-form" onSubmit={submitMembership}>
            <label className="user-form-field"><span>Organization</span><select value={organizationId} onChange={event => setOrganizationId(event.target.value)} required><option value="">Choose an organization</option>{organizations.filter(item => item.hasAdviser).map(item => <option key={item.organizationId} value={item.organizationId}>{item.organizationName}</option>)}</select></label>
            <label className="user-form-field"><span>Applying as</span><select value={requestedRole} onChange={event => setRequestedRole(event.target.value)}><option>Leader</option><option>Assistant</option></select></label>
            <button className="workspace-primary-button" type="submit" disabled={saving || !organizationId}><Icon name="fa-paper-plane" /> Send request</button>
          </form>
          {!organizations.some(item => item.hasAdviser) && <small className="user-field-help">No organizations with an assigned adviser are available yet. Contact the admin or your faculty adviser.</small>}
        </section>}

        <section className="workspace-panel user-membership-panel"><header><h2>{isFaculty ? 'My adviser assignments' : 'My organization membership'}</h2><p>{isFaculty ? 'Requests for organizations assigned to you appear here.' : 'Only one organization membership is allowed. Active, adviser-approved Leader or Assistant status enables gym booking for that organization.'}</p></header>
          {memberships.length ? <div className="user-membership-list">{memberships.map(item => <article key={item.membershipRequestId}><div><strong>{item.organizationName}</strong><span>Applied as {item.requestedRole} · {new Date(item.requestedAtUtc).toLocaleDateString()}</span>{item.adviserNote && <small>Adviser note: {item.adviserNote}</small>}</div><span className={`user-booking-status user-status-${statusClass(item.status)}`}>{item.status}</span></article>)}</div> : <div className="user-home-empty"><strong>No organization request yet</strong><span>Your one organization request and adviser’s decision will appear here.</span></div>}
        </section>

        {isFaculty && <section className="workspace-panel user-membership-panel"><header><h2>Pending membership approvals</h2><p>Review the student’s requested role for an organization assigned to you.</p></header>
          {adviserRequests.length ? <div className="user-membership-list">{adviserRequests.map(item => <article key={item.membershipRequestId}><div><strong>{item.studentName} · {item.requestedRole}</strong><span>{item.organizationName} · {item.programDepartment || 'Program not listed'} · {item.email}</span><small>Requested {new Date(item.requestedAtUtc).toLocaleDateString()}</small></div><div className="user-membership-actions"><button type="button" onClick={() => reviewMembership(item.membershipRequestId, 'approve')} disabled={saving}>Approve</button><button type="button" onClick={() => reviewMembership(item.membershipRequestId, 'reject')} disabled={saving}>Reject</button></div></article>)}</div> : <div className="user-home-empty"><strong>No pending requests</strong><span>New membership requests for your organizations will appear here.</span></div>}
        </section>}
      </>}
    </>}
  </>
}

function UserAbout({ onNavigate }) {
  return <div className="user-about-page">
    <section className="user-about-hero">
      <span className="user-about-hero-icon"><Icon name="fa-building-columns" /></span>
      <div><p className="workspace-eyebrow">CTU ARGAO CAMPUS</p><h2>About KALAMPUSAN</h2><p>A gym booking and facility management portal for the Kalampusan Gym.</p></div>
      <button type="button" onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Start a booking</button>
    </section>

    <section className="user-about-purpose">
      <h2>What you can do here</h2>
      <p>Check the booking process, send a request to use the gym, and follow its review status from one place. Every request needs staff approval before it is confirmed.</p>
    </section>

    <section className="user-about-cards" aria-label="Who can book">
      <article><span><Icon name="fa-people-group" /></span><h3>School organizations</h3><p>Organization bookings are free and prioritized. Student Leaders or Assistants may request a booking for their organization after their faculty adviser approves their role.</p></article>
      <article><span><Icon name="fa-chalkboard-user" /></span><h3>Faculty &amp; Staff</h3><p>Faculty and staff can submit requests for department use or personal use. Personal-use requests follow the applicable outsider fee.</p></article>
      <article><span><Icon name="fa-user" /></span><h3>Outsiders</h3><p>Outsider requests are reviewed by staff. If approved, the fee is ₱15,000 per 4-hour period and is paid at the campus cashier.</p></article>
    </section>

    <section className="user-about-steps">
      <h2>Booking at a glance</h2>
      <ol>
        <li><span>1</span><div><strong>Prepare your request</strong><p>Submit event details at least two days before the event.</p></div></li>
        <li><span>2</span><div><strong>Wait for review</strong><p>Admin or staff review the request. It is not confirmed until it is approved.</p></div></li>
        <li><span>3</span><div><strong>Follow payment instructions</strong><p>If a fee applies, pay at the campus cashier after approval. Payment is verified separately.</p></div></li>
      </ol>
    </section>
  </div>
}

function UserCalendar({ onNavigate }) {
  const [month, setMonth] = useState(() => new Date(2026, 9, 1))
  const [filter, setFilter] = useState('all')
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1)
  const gridStart = new Date(monthStart)
  gridStart.setDate(gridStart.getDate() - gridStart.getDay())
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cellCount = Math.ceil((monthStart.getDay() + dayCount) / 7) * 7
  const dates = Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(gridStart)
    date.setDate(gridStart.getDate() + index)
    return date
  })
  const eventMap = new Map()
  previewCalendarEvents.forEach(event => {
    const events = eventMap.get(event.date) || []
    events.push(event)
    eventMap.set(event.date, events)
  })
  const eventTypes = [
    { id: 'approved', label: 'Approved Bookings' },
    { id: 'pending', label: 'Pending Requests' },
    { id: 'ongoing', label: 'Ongoing Activity' },
    { id: 'blocked', label: 'Blocked/Maintenance' },
  ]
  const toDateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

  return <section className="user-calendar-page" aria-label="Gym scheduling calendar">
    <div className="user-calendar-toolbar">
      <div className="user-calendar-month">
        <button type="button" aria-label="Previous month" onClick={() => setMonth(current => new Date(current.getFullYear(), current.getMonth() - 1, 1))}><Icon name="fa-chevron-left" /></button>
        <h2>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
        <button type="button" aria-label="Next month" onClick={() => setMonth(current => new Date(current.getFullYear(), current.getMonth() + 1, 1))}><Icon name="fa-chevron-right" /></button>
      </div>
      <div className="user-calendar-actions">
        <label className="user-calendar-filter"><select aria-label="Filter calendar events" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Filter: All Bookings</option>{eventTypes.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select><Icon name="fa-chevron-down" /></label>
        <button type="button" className="workspace-primary-button" onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Reserve Slot</button>
      </div>
    </div>
    <div className="user-calendar-legend" aria-label="Calendar legend">
      {eventTypes.map(type => <span key={type.id}><i className={`calendar-dot dot-${type.id}`} />{type.label}</span>)}
    </div>
    <p className="user-calendar-reminder"><Icon name="fa-circle-info" /><span><strong>Booking reminder:</strong> Please reserve your slot at least 2 days (48 hours) before your event.</span></p>
    <div className="user-calendar-board">
      <div className="user-calendar-weekdays" role="row">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => <span role="columnheader" key={day}>{day}</span>)}</div>
      <div className="user-calendar-days" role="grid" aria-label={month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}>
        {dates.map(date => {
          const events = (eventMap.get(toDateKey(date)) || []).filter(event => filter === 'all' || event.type === filter)
          return <div className={`user-calendar-day ${date.getMonth() !== month.getMonth() ? 'is-outside-month' : ''}`} role="gridcell" key={toDateKey(date)}>
            <span className="user-calendar-day-number">{date.getDate()}</span>
            {events.map(event => <span className={`user-calendar-event event-${event.type}`} key={event.title} title={event.detail}>{event.title}</span>)}
          </div>
        })}
      </div>
    </div>
    <p className="user-calendar-tip"><Icon name="fa-circle-info" /><span><strong>Scheduling tip:</strong> Hover over or click reserved blocks to view complete facility manager requirements, contact person details, and approved equipment requisitions.</span></p>
  </section>
}

function UserFeedback({ onNavigate }) {
  const [feedbacks, setFeedbacks] = useState(initialFeedbackRecords)
  const [form, setForm] = useState({
    type: '',
    experience: 'Excellent',
    cleanliness: 'Very Clean',
    details: 'The gym was well-ventilated today. The basketball hoops were perfectly aligned, and the floor was clean. However, the water fountain near the entrance was out of order.',
  })
  const [photos, setPhotos] = useState([])
  const [isReadingPhotos, setIsReadingPhotos] = useState(false)
  const [notice, setNotice] = useState('')
  const [submittedFeedback, setSubmittedFeedback] = useState(null)

  const handlePhotoSelection = async event => {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    const remaining = Math.max(0, 3 - photos.length)
    if (!remaining) {
      setNotice('You can attach up to 3 photos.')
      return
    }
    const accepted = []
    const rejected = []
    selected.forEach(file => {
      if (!['image/jpeg', 'image/png'].includes(file.type)) rejected.push(`${file.name}: choose a JPG or PNG image.`)
      else if (file.size > 10 * 1024 * 1024) rejected.push(`${file.name}: the file must be 10 MB or smaller.`)
      else accepted.push(file)
    })
    const filesToRead = accepted.slice(0, remaining)
    if (accepted.length > remaining) rejected.push('Only 3 photos can be attached.')
    if (!filesToRead.length) {
      setNotice(rejected[0] || '')
      return
    }

    setIsReadingPhotos(true)
    const results = await Promise.all(filesToRead.map(file => new Promise(resolve => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string'
        ? { photo: { dataUrl: reader.result, id: `${Date.now()}-${file.name}` } }
        : { error: `Could not read ${file.name}. Please choose another photo.` })
      reader.onerror = () => resolve({ error: `Could not read ${file.name}. Please choose another photo.` })
      reader.readAsDataURL(file)
    })))
    const loadedPhotos = results.filter(result => result.photo).map(result => result.photo)
    const readError = results.find(result => result.error)
    setPhotos(current => [...current, ...loadedPhotos].slice(0, 3))
    setNotice(rejected[0] || readError?.error || '')
    setIsReadingPhotos(false)
  }

  const submitFeedback = event => {
    event.preventDefault()
    const result = {
      type: form.type.trim(),
      experience: form.experience,
      cleanliness: form.cleanliness,
      details: form.details.trim(),
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      photos: photos.length,
    }
    const record = {
      id: `FB-${Date.now()}`,
      title: result.type,
      detail: result.details,
      status: 'Pending Review',
      date: 'Just now',
    }
    setFeedbacks(current => [record, ...current])
    setSubmittedFeedback(result)
    setNotice('')
  }

  const resetForm = () => {
    setSubmittedFeedback(null)
    setForm({
      type: '',
      experience: 'Excellent',
      cleanliness: 'Very Clean',
      details: 'The gym was well-ventilated today. The basketball hoops were perfectly aligned, and the floor was clean. However, the water fountain near the entrance was out of order.',
    })
    setPhotos([])
    setNotice('')
  }

  if (submittedFeedback) return <section className="user-feedback-success">
    <span className="user-feedback-success-icon"><Icon name="fa-check" /></span>
    <h2>Feedback Submitted!</h2>
    <p>Your feedback is saved in this session for Admin review. The feedback service is not connected yet.</p>
    <article className="user-feedback-summary">
      <h3>Feedback Summary</h3>
      <div><small>FEEDBACK</small><strong>{submittedFeedback.type}</strong></div>
      <div><small>SESSION TYPE</small><strong>Basketball Session</strong></div>
      <div><small>OVERALL EXPERIENCE</small><strong>{submittedFeedback.experience}</strong></div>
      <div><small>CLEANLINESS</small><strong>{submittedFeedback.cleanliness}</strong></div>
      <div><small>SUBMITTED</small><strong>{submittedFeedback.date}</strong></div>
      {submittedFeedback.photos > 0 && <div><small>PHOTOS</small><strong>{submittedFeedback.photos} photo{submittedFeedback.photos === 1 ? '' : 's'}</strong></div>}
    </article>
    <div className="user-feedback-success-actions"><button type="button" className="user-feedback-secondary" onClick={() => onNavigate('overview')}>Back to Home</button><button type="button" className="user-feedback-primary" onClick={resetForm}>Submit Another</button></div>
  </section>

  return <div className="user-feedback-layout">
    <form className="user-feedback-form" onSubmit={submitFeedback}>
      <header><h2>Share Your Gym Experience</h2><p>Send ratings, suggestions, booking concerns, or facility issues. Admin reviews submissions and assigns maintenance work when needed.</p></header>
      <label className="user-feedback-field">Feedback Type <b>*</b><input value={form.type} onChange={event => setForm(current => ({ ...current, type: event.target.value }))} placeholder="e.g., General, Suggestion, Booking, Cleanliness, Equipment" required /></label>
      <div className="user-feedback-rating-grid">
        <label className="user-feedback-field">Overall Experience <b>*</b><select value={form.experience} onChange={event => setForm(current => ({ ...current, experience: event.target.value }))}><option>Excellent</option><option>Good</option><option>Fair</option><option>Poor</option></select></label>
        <label className="user-feedback-field">Cleanliness <b>*</b><select value={form.cleanliness} onChange={event => setForm(current => ({ ...current, cleanliness: event.target.value }))}><option>Very Clean</option><option>Clean</option><option>Fair</option><option>Needs Attention</option></select></label>
      </div>
      <label className="user-feedback-field">Detailed Feedback <b>*</b><textarea value={form.details} onChange={event => setForm(current => ({ ...current, details: event.target.value }))} rows="4" required /></label>
      <div className="user-feedback-photo-section">
        <span>Photos of Facility (Optional)</span>
        {photos.length > 0 && <div className="user-feedback-photos">{photos.map((photo, index) => <article key={photo.id}><img src={photo.dataUrl} alt={`Feedback attachment ${index + 1}`} /><div><button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => setPhotos(current => current.filter((_, photoIndex) => photoIndex !== index))}><Icon name="fa-trash" /></button></div></article>)}</div>}
        {photos.length < 3 && <label className="user-feedback-upload"><input type="file" accept="image/png,image/jpeg" multiple disabled={isReadingPhotos} onChange={handlePhotoSelection} /><Icon name="fa-upload" /><strong>{isReadingPhotos ? 'Loading photos…' : 'Upload photos of the gym'}</strong><small>PNG, JPG up to 10MB (Max 3 files)</small></label>}
      </div>
      {notice && <p className="user-feedback-notice" role="status">{notice}</p>}
      <footer><p>Admin reviews feedback and assigns facility issues to maintenance staff when needed.</p><button type="submit" className="user-feedback-primary">Submit</button></footer>
    </form>
    <aside className="user-feedback-history">
      <h2>My Submitted Feedback</h2>
      <div>{feedbacks.map(item => <article key={item.id}>
        <div><span className={`feedback-status feedback-status-${item.status.toLowerCase().replace(/\s+/g, '-')}`}>{item.status}</span><time>{item.date}</time></div>
        <strong>{item.title}</strong><p>{item.detail}</p>
      </article>)}</div>
    </aside>
  </div>
}

function UserPlaceholder({ section, user, preview, onNavigate, onUserUpdate, profileView, setProfileView }) {
  if (section === 'calendar' && preview) return <UserCalendar onNavigate={onNavigate} />
  if (section === 'feedback') return <UserFeedback onNavigate={onNavigate} />
  if (section === 'my-bookings') return <>
    <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>My bookings</h1><p>Track your booking requests, decisions, and upcoming reservations.</p></div></div>
    {preview ? <div className="user-booking-list">{sampleBookings.map(booking => <article className="user-booking-item" key={booking.title}><div className="user-booking-info"><strong>{booking.title}</strong><span><span>{booking.date}</span><i /><b>{booking.organization}</b></span></div><span className={`user-booking-status user-status-${statusClass(booking.status)}`}>{booking.status}</span></article>)}</div> : <div className="user-home-empty"><Icon name="fa-calendar-check" /><strong>No bookings to show</strong><span>Your requests will appear here once the booking service is connected.</span></div>}
  </>
  const meta = {
    calendar: ['Calendar', 'Check the campus facility schedule before requesting a booking.', 'fa-calendar-days'],
    feedback: ['Review & Feedback', 'Share feedback about your facility experience.', 'fa-toolbox'],
    notifications: ['Notifications', 'Updates about your booking requests will appear here.', 'fa-bell'],
    about: ['About Kalampusan', 'Learn about the gym booking portal and its booking process.', 'fa-circle-info'],
    profile: ['My Profile', 'Review your account information.', 'fa-user'],
  }[section] || ['My organization', 'View your organization role and booking access.', 'fa-people-group']
  return <>
    {section !== 'profile' && <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>{meta[0]}</h1><p>{meta[1]}</p></div>{section === 'calendar' && <button className="workspace-primary-button" onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Book Now</button>}</div>}
    {section === 'about' ? <UserAbout onNavigate={onNavigate} /> : section === 'profile' ? <UserProfile user={user} preview={preview} onUserUpdate={onUserUpdate} view={profileView} setView={setProfileView} /> : <div className="user-home-empty"><span className="empty-state-icon"><Icon name={meta[2]} /></span><strong>{preview ? 'Example screen' : 'This section is not connected yet'}</strong><span>{preview ? 'This workspace is showing design preview data.' : 'Live information will appear here when the related feature is connected.'}</span></div>}
  </>
}

function UserProfile({ user, preview, onUserUpdate, view, setView }) {
  const [passwordVisible, setPasswordVisible] = useState({ current: false, next: false, confirm: false })
  const [editing, setEditing] = useState(false)
  const [photo, setPhoto] = useState(() => { try { return localStorage.getItem(`kalampusan.profile-photo.${user.userId || user.email}`) || '' } catch { return '' } })
  const [notice, setNotice] = useState('')
  const [noticeType, setNoticeType] = useState('success')
  const [saving, setSaving] = useState(false)
  const [details, setDetails] = useState({ fullName: user.fullName || '', address: user.address || '', contactNumber: user.contactNumber || '', programDepartment: user.programDepartment || '' })
  const [preferences, setPreferences] = useState(() => {
    try { return { language: 'English (United States)', theme: 'System Adaptive (Light Theme)', emailUpdates: true, maintenanceAlerts: true, eventReminders: false, ...JSON.parse(localStorage.getItem(`kalampusan.profile-preferences.${user.userId || user.email}`) || '{}') } }
    catch { return { language: 'English (United States)', theme: 'System Adaptive (Light Theme)', emailUpdates: true, maintenanceAlerts: true, eventReminders: false } }
  })
  const passwordFields = [
    { id: 'current', label: 'Current Password' },
    { id: 'next', label: 'New Password' },
    { id: 'confirm', label: 'Confirm Password' },
  ]

  const savePreferences = next => {
    setPreferences(next)
    try { localStorage.setItem(`kalampusan.profile-preferences.${user.userId || user.email}`, JSON.stringify(next)) } catch { /* Preferences stay available for this session. */ }
  }
  const handlePhoto = event => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setNoticeType('error'); setNotice('Choose an image file to use as your profile picture.'); return }
    if (file.size > 2 * 1024 * 1024) { setNoticeType('error'); setNotice('Please choose an image smaller than 2 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => {
      const image = String(reader.result)
      setPhoto(image)
      try { localStorage.setItem(`kalampusan.profile-photo.${user.userId || user.email}`, image); window.dispatchEvent(new CustomEvent('kalampusan:profile-photo', { detail: image })); setNoticeType('success'); setNotice('Profile picture updated on this device.') }
      catch { setNoticeType('error'); setNotice('This image could not be saved in this browser. Try a smaller image.') }
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }
  const saveDetails = async event => {
    event.preventDefault(); setNotice(''); setSaving(true)
    if (!/^[\p{L}][\p{L}\p{M}\s.'’-]*$/u.test(details.fullName.trim())) { setSaving(false); setNoticeType('error'); setNotice('Enter a name using letters and standard name punctuation.'); return }
    if (details.contactNumber && details.contactNumber.replace(/\D/g, '').length < 7) { setSaving(false); setNoticeType('error'); setNotice('Enter a valid contact number, or leave it blank.'); return }
    try {
      const updated = preview ? details : await authRequest('/profile', { body: details })
      onUserUpdate?.(updated)
      setDetails(current => ({ ...current, ...updated }))
      setEditing(false); setView('overview'); setNoticeType('success'); setNotice('Your profile details have been saved.')
    } catch (error) { setNoticeType('error'); setNotice(error.message || 'Could not save your profile. Please try again.') }
    finally { setSaving(false) }
  }
  const changePassword = async event => {
    event.preventDefault(); setNotice('')
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const currentPassword = form.get('currentPassword'), newPassword = form.get('newPassword'), confirmPassword = form.get('confirmPassword')
    if (newPassword !== confirmPassword) { setNoticeType('error'); setNotice('The new passwords do not match.'); return }
    if (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,64}$/.test(newPassword)) { setNoticeType('error'); setNotice('Use 8–64 characters with an uppercase letter, a number, and a special character.'); return }
    setSaving(true)
    try {
      if (!preview) await authRequest('/change-password', { body: { currentPassword, newPassword } })
      formElement.reset(); setView('overview'); setNoticeType('success'); setNotice(preview ? 'Password form is ready in preview.' : 'Your password has been changed.')
    } catch (error) { setNoticeType('error'); setNotice(error.message || 'Could not change your password. Please try again.') }
    finally { setSaving(false) }
  }

  return <section className={`user-profile-page user-profile-page-${view}`}>
    {view !== 'overview' && <div className="user-profile-subpage-heading"><button type="button" className="user-profile-back-button" onClick={() => { setEditing(false); setView('overview') }} aria-label="Back to My Profile"><Icon name="fa-arrow-left" /></button><div><h2>{view === 'password' ? 'Change Password' : 'Change Profile Details'}</h2><p>{view === 'password' ? 'Choose a new password to keep your account secure.' : 'Update your account information below.'}</p></div></div>}
    <section className="user-profile-banner">
      <div className="user-profile-picture-wrap">{photo ? <img src={photo} alt="Profile" className="user-profile-picture" /> : <span className="user-profile-picture user-profile-initials">{(user.fullName || 'User').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</span>}
        <label className="user-profile-photo-button" title="Change profile picture"><Icon name="fa-camera" /><span>Change photo</span><input type="file" accept="image/*" onChange={handlePhoto} aria-label="Choose a profile picture" /></label>
      </div>
      <div className="user-profile-identity"><div className="user-profile-name-row"><h2>{user.fullName || 'Campus User'}</h2><span className="user-profile-verified"><Icon name="fa-circle-check" /> VERIFIED USER</span></div><p>{user.studentId ? `Student ID: ${user.studentId} · ` : ''}{user.programDepartment || 'College of Technology · Bachelor of Science in Information Technology (BSIT)'}</p><p>{user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType || 'Student'}{user.organizationName ? ` · ${user.organizationName}` : ''}</p></div>
    </section>
    {notice && <p className={`user-profile-notice user-profile-notice-${noticeType}`} role={noticeType === 'error' ? 'alert' : 'status'}><Icon name={noticeType === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'} /><span>{notice}</span></p>}
    <div className="user-profile-columns">
      <section className="user-profile-card user-profile-account">
        <div className="user-profile-card-heading"><h3>Account Information</h3>{!editing && view === 'overview' && <button type="button" className="user-profile-outline-button" onClick={() => { setDetails({ fullName: user.fullName || '', address: user.address || '', contactNumber: user.contactNumber || '', programDepartment: user.programDepartment || '' }); setEditing(true); setView('details') }}>Change Details</button>}</div>
        <form onSubmit={saveDetails}>
          <label className="user-profile-detail-field"><span>Full Name <b>*</b></span><input required minLength="2" maxLength="100" disabled={!editing} value={details.fullName} onChange={event => setDetails(current => ({ ...current, fullName: event.target.value }))} /></label>
          <label className="user-profile-detail-field"><span>Email Address <b>*</b></span><input type="email" disabled value={user.email || ''} /></label>
          <label className="user-profile-detail-field"><span>Address</span><input maxLength="200" disabled={!editing} value={details.address} onChange={event => setDetails(current => ({ ...current, address: event.target.value }))} placeholder="Add your address" /></label>
          <label className="user-profile-detail-field"><span>Contact Number</span><input type="tel" maxLength="20" disabled={!editing} value={details.contactNumber} onChange={event => setDetails(current => ({ ...current, contactNumber: event.target.value }))} placeholder="Add your contact number" /></label>
          {editing && <label className="user-profile-detail-field"><span>Program / Department</span><input maxLength="120" disabled={user.accountType === 'Outsider'} value={details.programDepartment} onChange={event => setDetails(current => ({ ...current, programDepartment: event.target.value }))} /></label>}
          <p className="user-profile-updated">Last profile update: {user.updatedAtUtc ? new Date(user.updatedAtUtc).toLocaleDateString() : 'Today'}</p>
          <div className="user-profile-account-actions">{view === 'overview' && <button type="button" className="user-profile-outline-button" onClick={() => setView('password')}>Change Password</button>}{editing && <><button type="button" className="user-profile-cancel-button" onClick={() => { setEditing(false); setView('overview') }}>Cancel</button><button type="submit" className="user-profile-save" disabled={saving}>{saving ? 'Saving…' : 'Save Details'}</button></>}</div>
        </form>
      </section>
      <section className="user-profile-card user-profile-preferences">
        <h3>System Preferences</h3>
        <label className="user-profile-detail-field"><span>Default Display Language</span><select value={preferences.language} onChange={event => savePreferences({ ...preferences, language: event.target.value })}><option>English (United States)</option><option>Filipino</option></select></label>
        <label className="user-profile-detail-field"><span>Portal Theme Mode</span><select value={preferences.theme} onChange={event => savePreferences({ ...preferences, theme: event.target.value })}><option>System Adaptive (Light Theme)</option><option>Light Theme</option><option>Dark Theme</option></select></label>
        <h4>Notification Rules</h4>
        {[['emailUpdates', 'School Email Updates', 'Receive booking approvals and status logs immediately.'], ['maintenanceAlerts', 'Real-time Maintenance Alerts', 'Get urgent notifications on physical facility closures.'], ['eventReminders', 'Event Reminders', 'Receive a reminder email 2 hours before your schedule.']].map(([key, title, description]) => <label className="user-profile-toggle-row" key={key}><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" checked={preferences[key]} onChange={event => savePreferences({ ...preferences, [key]: event.target.checked })} /></label>)}
      </section>
    </div>
    {view === 'overview' && <UserOrganizations user={user} preview={preview} embedded />}
    {view === 'password' && <section className="user-profile-card user-profile-password" id="user-change-password">
      <h3>Change Password</h3>
      <form onSubmit={changePassword}>
        {passwordFields.map(field => <label className="user-profile-field" key={field.id}>
          <span>{field.label} <b>*</b></span>
          <span className="user-profile-input-wrap"><input name={field.id === 'current' ? 'currentPassword' : field.id === 'next' ? 'newPassword' : 'confirmPassword'} required minLength={field.id === 'current' ? undefined : 8} maxLength={64} type={passwordVisible[field.id] ? 'text' : 'password'} autoComplete={field.id === 'current' ? 'current-password' : 'new-password'} placeholder={`Enter ${field.label.toLowerCase()}`} /><button type="button" aria-label={`${passwordVisible[field.id] ? 'Hide' : 'Show'} ${field.label.toLowerCase()}`} onClick={() => setPasswordVisible(current => ({ ...current, [field.id]: !current[field.id] }))}><Icon name={passwordVisible[field.id] ? 'fa-eye-slash' : 'fa-eye'} /></button></span>
          {field.id === 'next' && <span className="user-profile-password-rules"><strong>For a stronger password:</strong><span>At least 8 characters</span><span>At least one uppercase letter</span><span>At least one number</span><span>At least one special character</span><span>Use a password you don’t use for another account.</span></span>}
        </label>)}
        <button className="user-profile-save" type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update Password'}</button>
      </form>
    </section>}
  </section>
}

function UserHelpChat({ onNavigate, onUseDraft, preview }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState([{ role: 'assistant', content: 'Hi! I can explain the booking steps and rules, or help you prepare. I can’t check live availability or submit a booking yet.' }])
  const scrollRef = useRef(null)
  const suggestions = ['How do I book?', 'Where is the gym?', 'Can I book for my organization?', 'How do I request Leader or Assistant access?', 'What fees apply to personal use?']

  const answerLocation = text => /\b(location|address|map|directions|how do i get|how to get)\b/i.test(text) || /\bwhere\b.*\b(kalampusan|gym|campus|facility|venue|there|it)\b/i.test(text)

  useEffect(() => {
    if (open && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, open])

  const send = async text => {
    const content = text.trim()
    if (!content || busy) return
    const nextMessages = [...messages, { role: 'user', content }]
    setMessages(nextMessages)
    setInput('')
    if (answerLocation(content)) {
      setMessages(current => [...current, {
        role: 'assistant',
        content: 'Kalampusan Gymnasium is at Cebu Technological University (CTU) – Argao Campus, Ed Kintanar Street, Lamacan, Argao, Cebu, Philippines. The map opens the campus location; please ask the campus guard for the exact gym entrance or building directions.',
        mapUrl: 'https://www.google.com/maps/search/?api=1&query=Cebu+Technological+University+Argao+Campus+Ed+Kintanar+Street+Lamacan+Argao+Cebu'
      }])
      return
    }
    if (preview) {
      setMessages(current => [...current, { role: 'assistant', content: 'Sign in to use the AI assistant. You can still open the booking form preview below.' }])
      return
    }
    setBusy(true)
    try {
      const response = await apiRequest('/assistant/chat', { method: 'POST', body: { messages: nextMessages.slice(-12) } })
      let result = response
      for (let depth = 0; depth < 3 && result?.reply && typeof result.reply === 'object'; depth++) result = result.reply
      if (typeof result?.reply !== 'string' || !result.reply.trim()) throw new Error('The assistant reply was empty. Restart the Kalampusan API and try again.')
      setMessages(current => [...current, { role: 'assistant', content: result.reply, bookingDraft: result.bookingDraft || null }])
    } catch (error) {
      setMessages(current => [...current, { role: 'assistant', content: error.message || 'I could not reach the assistant. Please try again.' }])
    } finally { setBusy(false) }
  }

  return <>
    {open && <section id="user-help-chat" className="user-help-chat" role="dialog" aria-label="Kalampusan booking assistant">
      <header className="user-help-chat-header"><span className="user-help-chat-avatar"><Icon name="fa-robot" /></span><span><strong>Booking Assistant</strong><small>Kalampusan · AI help</small></span><button type="button" onClick={() => setOpen(false)} aria-label="Close assistant"><Icon name="fa-xmark" /></button></header>
      <div className="user-help-chat-messages" ref={scrollRef} aria-live="polite">
        {messages.map((message, index) => <div key={`${message.role}-${index}`} className={`user-help-chat-turn ${message.role === 'user' ? 'from-user' : 'from-assistant'}`}><p className={`user-help-chat-message ${message.role === 'user' ? 'from-user' : 'from-assistant'}`}>{message.content}</p>{message.mapUrl && <a className="user-help-chat-draft-button" href={message.mapUrl} target="_blank" rel="noreferrer"><Icon name="fa-location-dot" /> Open campus in Google Maps</a>}{message.bookingDraft && <button type="button" className="user-help-chat-draft-button" onClick={() => { onUseDraft(message.bookingDraft); setOpen(false) }}><Icon name="fa-arrow-right" /> Review this booking draft</button>}</div>)}
        {busy && <p className="user-help-chat-message from-assistant"><Icon name="fa-ellipsis" /> Thinking…</p>}
      </div>
      <button type="button" className="user-help-chat-book-button" onClick={() => { setOpen(false); onNavigate('book') }}><Icon name="fa-pen-to-square" /> Open booking form</button>
      <section className="user-help-chat-suggestions" aria-label="Suggested questions">
        <h3><Icon name="fa-circle-question" /> You may want to ask:</h3>
        <div className="user-help-chat-suggestion-list" aria-live="polite" aria-label="Swipe to see more suggested questions">
          {suggestions.map(prompt => <button key={prompt} type="button" onClick={() => send(prompt)} disabled={busy}>{prompt}</button>)}
        </div>
      </section>
      <form className="user-help-chat-form" onSubmit={event => { event.preventDefault(); send(input) }}><input value={input} onChange={event => setInput(event.target.value)} placeholder="Ask about booking…" aria-label="Message the booking assistant" maxLength={1200} disabled={busy} /><button type="submit" aria-label="Send message" disabled={busy || !input.trim()}><Icon name="fa-paper-plane" /></button></form>
      <small className="user-help-chat-note">Messages go to Gemini for a reply. Don’t include personal details, passwords, payment information, or verification codes.</small>
    </section>}
    <button type="button" className={`user-help-chat-launcher ${open ? 'is-open' : ''}`} onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="user-help-chat" aria-label={open ? 'Close booking assistant' : 'Open booking assistant'}><Icon name={open ? 'fa-xmark' : 'fa-comments'} /></button>
  </>
}

export default function UserDashboard({ user, onLogout, onUserUpdate, preview = false }) {
  const [activeSection, setActiveSection] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [bookingSubmitted, setBookingSubmitted] = useState(false)
  const [profileView, setProfileView] = useState('overview')
  const [bookingDraft, setBookingDraft] = useState(null)
  const [draftVersion, setDraftVersion] = useState(0)
  const navigate = section => { setActiveSection(section); setMenuOpen(false); if (section === 'book') { setBookingSubmitted(false); setBookingDraft(null); setDraftVersion(version => version + 1) } }
  const useBookingDraft = draft => { setBookingDraft(draft); setDraftVersion(version => version + 1); setActiveSection('book'); setBookingSubmitted(false); setMenuOpen(false) }
  const selectedSection = userSections.some(section => section.id === activeSection) ? activeSection : 'overview'
  const compactPreview = preview && ['calendar', 'feedback'].includes(selectedSection)
  const pageTitleOverride = selectedSection === 'calendar' && preview
    ? 'Gym Scheduling Calendar'
    : selectedSection === 'profile'
      ? profileView === 'overview' ? 'My Profile' : profileView === 'password' ? 'Change Password' : 'Change Details'
      : selectedSection === 'book' && bookingSubmitted ? 'Booking Specifications' : undefined
  const searchPlaceholder = selectedSection === 'feedback' ? 'Search feedback, sessions, users...' : 'Search bookings, codes...'
  let page
  if (selectedSection === 'overview') page = <UserOverview user={user} preview={preview} onNavigate={navigate} />
  else if (selectedSection === 'book') page = <UserBookDetails key={draftVersion} user={user} preview={preview} onBack={() => navigate('overview')} onSubmitted={() => setBookingSubmitted(true)} bookingDraft={bookingDraft} />
  else page = <UserPlaceholder section={selectedSection} user={user} preview={preview} onNavigate={navigate} onUserUpdate={onUserUpdate} profileView={profileView} setProfileView={setProfileView} />

  return <>
    <DashboardLayout user={user} role="User" sections={userSections} activeSection={selectedSection} onNavigate={navigate} onLogout={onLogout} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen(open => !open)} preview={preview} layoutClassName={compactPreview ? 'workspace-calendar-preview' : ''} pageTitleOverride={pageTitleOverride} searchPlaceholder={searchPlaceholder}>{page}</DashboardLayout>
    <UserHelpChat onNavigate={navigate} onUseDraft={useBookingDraft} preview={preview} />
  </>
}
