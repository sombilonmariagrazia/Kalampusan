import { useState } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import { authRequest } from '../services/authApi'
import '../styles/Dashboard.css'
import '../styles/UserDashboard.css'

const userSections = [
  { id: 'overview', label: 'Home', icon: 'fa-house' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'book', label: 'Book', icon: 'fa-circle-plus' },
  { id: 'my-bookings', label: 'My Bookings', icon: 'fa-clipboard-list' },
  { id: 'feedback', label: 'Review & Feedback', icon: 'fa-toolbox' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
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

const equipmentRequisitionItems = [
  { key: 'chairs', label: 'Monoblocks / Plastic chair', icon: 'fa-chair', inventory: 500, unit: '' },
  { key: 'microphones', label: 'Wireless Microphones', icon: 'fa-microphone', inventory: 4, unit: 'units' },
  { key: 'fans', label: 'Industrial Floor Fans', icon: 'fa-fan', inventory: 4, unit: 'units' },
  { key: 'airConditioners', label: 'Air Conditioners', icon: 'fa-snowflake', inventory: 4, unit: 'units' },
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

function UserBookDetails({ user, preview, onBack, onNavigate, onSubmitted }) {
  const accountType = user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType
  const bookingTypes = accountType === 'Outsider'
    ? ['Outsider']
    : ['Personal Use', 'Organization / Department']
  const [form, setForm] = useState(() => ({
    title: preview ? 'COTE Academic Convocation 2026' : '',
    bookingFor: preview && accountType === 'Student' && ['Leader', 'Assistant'].includes(user.organizationRole) ? 'Organization / Department' : bookingTypes[0],
    purpose: preview ? 'To reserve the gymnasium for an academic activity that brings students, faculty, and university officials together.' : '',
    date: preview ? '2026-12-02' : '',
    startTime: preview ? '08:00' : '',
    endTime: preview ? '12:00' : '',
    attendees: preview ? '100' : '',
  }))
  const [step, setStep] = useState(1)
  const [equipment, setEquipment] = useState(() => preview ? { chairs: '100', microphones: '2', fans: '4', airConditioners: '2', soundSystem: true } : {})
  const [requester, setRequester] = useState(() => ({
    classification: accountType === 'Outsider' ? 'Campus outsider / external organization' : 'Internal / campus requester',
    organization: user.organizationName || 'Regular',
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
      <header><h2>Booking request submitted!</h2><p>Your booking request is awaiting admin review. We’ll notify you once it’s reviewed.</p></header>
      <div className="user-booking-submitted-grid">
        <article className="user-booking-submitted-card">
          <h3>Booking summary</h3>
          <section><strong>EVENT</strong><p>{form.title}</p>{requester.organization && <p>{requester.organization}</p>}</section>
          <section><strong>SCHEDULE</strong><p>{form.date ? `${new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${formatTime(form.startTime)}–${formatTime(form.endTime)} (${duration} hours)` : 'No schedule selected'}</p></section>
          <section><strong>FACILITY & OPTIONS</strong><p>Kalampusan Gymnasium</p><p>{facilityOptions.length ? `${facilityOptions.join(' + ')} requested` : 'Gymnasium only'}</p>{equipmentSummary.length > 0 && <p>{equipmentSummary.join(', ')}</p>}</section>
          <section><strong>BOOKING STATUS</strong><p>Disclosure agreement accepted</p><span className="user-pending-review">Pending review</span></section>
        </article>
        <article className="user-booking-submitted-card user-booking-next-card">
          <h3>What happens next</h3>
          <section><strong>1. Admin reviews your request</strong><p>You will be notified when the booking is approved or rejected.</p></section>
          <section><strong>2. Pay only after approval, if applicable</strong><p>Your approval notice includes the assessed fee and campus cashier instructions. Outsider rental rate: ₱15,000 per 4 hours.</p></section>
          <section><strong>3. Admin verifies cashier payment</strong><p>Payment is marked Paid only after admin verification. A receipt is issued separately from the booking confirmation.</p></section>
          <p className="user-booking-payment-reminder">Payment is required only after approval, if applicable.</p>
        </article>
      </div>
      <div className="user-booking-submitted-actions"><button type="button" className="user-back-button" onClick={onBack}>Back to Dashboard</button><button type="button" className="user-next-button" onClick={() => onNavigate('my-bookings')}>View My Bookings</button></div>
    </section>
  }

  return <div className="user-booking-flow">
    <div className="user-booking-stepper" aria-label="Booking progress">
      {['Event Details', 'Schedule', 'Equipment', 'Review & Submit'].map((label, index) => <div className={`user-booking-step ${step === index + 1 ? 'step-current' : ''} ${step > index + 1 ? 'step-done' : ''}`} key={label}>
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
              {bookingTypes.map(type => <button type="button" key={type} className={form.bookingFor === type ? 'selected' : ''} onClick={() => { update('bookingFor', type); if (type === 'Organization / Department' && (!requester.organization || requester.organization === 'Regular')) setRequester(current => ({ ...current, organization: user.organizationName || '' })); setNotice('') }}>{type}</button>)}
            </div>{form.bookingFor === 'Organization / Department' && <small className="user-field-help">Enter the organization or department details in the next step.</small>}</fieldset>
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
              <label className="user-form-field"><span>Applicant Classification</span><select value={requester.classification} onChange={event => setRequester(current => ({ ...current, classification: event.target.value }))}><option>Internal / campus requester</option><option>Campus outsider / external organization</option></select><small className="user-field-help">Options: Internal / campus user · Campus outsider / external organization</small></label>
              <label className="user-form-field"><span>Dept. / Organization</span><select required={form.bookingFor === 'Organization / Department'} value={requester.organization} onChange={event => setRequester(current => ({ ...current, organization: event.target.value }))}>{form.bookingFor !== 'Organization / Department' && <option value="Regular">Regular / Personal booking</option>}<option value="">Select organization / department</option>{user.organizationName && user.organizationName !== 'Regular' && <option value={user.organizationName}>{user.organizationName}</option>}<option value="Other">Other / Enter manually</option></select>{requester.organization === 'Other' && <input aria-label="Enter organization or department name" required={form.bookingFor === 'Organization / Department'} value={organizationOther} onChange={event => setOrganizationOther(event.target.value)} placeholder="Enter organization or department" />}</label>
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
              <div className="user-booking-facility-note"><strong>Facility selection note</strong><span>Air-conditioning is subject to campus assessment and will be confirmed separately after admin approval.</span></div>
            </section>
            <section className="user-booking-schedule-summary"><strong>{form.date ? `${new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${formatTime(form.startTime)}–${formatTime(form.endTime)} · ${duration} hours` : 'Date and time not selected'}</strong><span>Kalampusan Gymnasium · {requestTypes.some(type => type.toLowerCase().includes('air-conditioning')) ? 'Air-conditioning' : 'Facility'} + {requestTypes.some(type => type.toLowerCase().includes('sound system')) ? 'sound requested' : 'request'}</span>{requester.classification.includes('outsider') && <b>Outsiders: ₱15,000 / 4 hours · Pay at campus cashier after approval.</b>}<small>AC charges, if applicable, are subject to campus assessment.</small></section>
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
        <aside className="user-fee-review"><strong>Fee assessment pending admin review</strong><p>Outsider rate (if applicable): ₱15,000 per 4 hours. AC charges are subject to campus assessment.</p><small>No payment is due before admin approval.</small></aside>
      </section>}

      {step === 4 && showDisclosure && <section className="user-booking-step-panel user-booking-disclosure-panel">
        <header><h2>Disclosure agreement</h2><p>Read and accept before submitting this request.</p></header>
        <div className="user-booking-disclosure-rules">
          <section><h3>Facility rules</h3><p>Use the approved schedule and facilities. Food and beverages are allowed inside the gymnasium. Keep the area clean, dispose of waste properly, and follow campus safety rules.</p></section>
          <section><h3>Requester responsibilities</h3><p>Supervise attendees, care for facilities and equipment, report damage or incidents, and return equipment as arranged.</p></section>
          <section><h3>Cancellation terms</h3><p>Contact the admin to request cancellation. Cancellation and refund terms follow confirmed campus policy; no refund is guaranteed by this form.</p></section>
          <section><h3>Outsider rental & payment</h3><p>Outsiders pay ₱15,000 per 4 hours at the campus cashier after admin approval. Booking confirmation is not a receipt. A receipt is issued only after admin verifies payment.</p></section>
        </div>
        <label className="user-booking-accept"><input type="checkbox" checked={acceptedRules} onChange={event => setAcceptedRules(event.target.checked)} /><span>I have read and accept the facility rules, responsibilities, and applicable cancellation and payment terms.</span></label>
        <p className={`user-booking-disclosure-hint ${acceptedRules ? 'accepted' : ''}`}>{acceptedRules ? 'Disclosure accepted. You can submit this request.' : 'Accept the disclosure to enable submission.'}</p>
      </section>}

      {notice && <p className="user-booking-notice" role="status">{notice}</p>}
      <div className="user-booking-actions"><button type="button" className="user-back-button" onClick={goBack}>Back</button><button type="submit" className="user-next-button" disabled={step === 4 && showDisclosure && !acceptedRules}>{step === 4 && showDisclosure ? 'Next' : 'Next'} <Icon name="fa-arrow-right" /></button></div>
    </form>
  </div>
}

function UserPlaceholder({ section, user, preview, onNavigate, onUserUpdate, profileView, setProfileView }) {
  if (section === 'my-bookings') return <>
    <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>My bookings</h1><p>Track your booking requests, decisions, and upcoming reservations.</p></div></div>
    {preview ? <div className="user-booking-list">{sampleBookings.map(booking => <article className="user-booking-item" key={booking.title}><div className="user-booking-info"><strong>{booking.title}</strong><span><span>{booking.date}</span><i /><b>{booking.organization}</b></span></div><span className={`user-booking-status user-status-${statusClass(booking.status)}`}>{booking.status}</span></article>)}</div> : <div className="user-home-empty"><Icon name="fa-calendar-check" /><strong>No bookings to show</strong><span>Your requests will appear here once the booking service is connected.</span></div>}
  </>
  const meta = {
    calendar: ['Calendar', 'Check the campus facility schedule before requesting a booking.', 'fa-calendar-days'],
    feedback: ['Review & Feedback', 'Share feedback about your facility experience.', 'fa-toolbox'],
    notifications: ['Notifications', 'Updates about your booking requests will appear here.', 'fa-bell'],
    profile: ['My Profile', 'Review your account information.', 'fa-user'],
  }[section] || ['My organizations', 'View organization memberships and booking permissions.', 'fa-people-group']
  return <>
    {section !== 'profile' && <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>{meta[0]}</h1><p>{meta[1]}</p></div>{section === 'calendar' && <button className="workspace-primary-button" onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Book Now</button>}</div>}
    {section === 'profile' ? <UserProfile user={user} preview={preview} onUserUpdate={onUserUpdate} view={profileView} setView={setProfileView} /> : <div className="user-home-empty"><span className="empty-state-icon"><Icon name={meta[2]} /></span><strong>{preview ? 'Example screen' : 'This section is not connected yet'}</strong><span>{preview ? 'This workspace is showing design preview data.' : 'Live information will appear here when the related feature is connected.'}</span></div>}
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
    {notice && <p className={`user-profile-notice user-profile-notice-${noticeType}`} role="status">{notice}</p>}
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
    {view === 'password' && <section className="user-profile-card user-profile-password" id="user-change-password">
      <h3>Change Password</h3>
      <form onSubmit={changePassword}>
        {passwordFields.map(field => <label className="user-profile-field" key={field.id}>
          <span>{field.label} <b>*</b></span>
          <span className="user-profile-input-wrap"><input name={field.id === 'current' ? 'currentPassword' : field.id === 'next' ? 'newPassword' : 'confirmPassword'} required minLength={field.id === 'current' ? undefined : 8} maxLength={64} type={passwordVisible[field.id] ? 'text' : 'password'} autoComplete={field.id === 'current' ? 'current-password' : 'new-password'} placeholder={`Enter ${field.label.toLowerCase()}`} /><button type="button" aria-label={`${passwordVisible[field.id] ? 'Hide' : 'Show'} ${field.label.toLowerCase()}`} onClick={() => setPasswordVisible(current => ({ ...current, [field.id]: !current[field.id] }))}><Icon name={passwordVisible[field.id] ? 'fa-eye-slash' : 'fa-eye'} /></button></span>
          {field.id === 'next' && <span className="user-profile-password-rules"><strong>Must meet these requirements:</strong><span>8 characters minimum</span><span>Have at least one uppercase letter</span><span>Have at least one number</span><span>Contain one special character</span></span>}
        </label>)}
        <button className="user-profile-save" type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update Password'}</button>
      </form>
    </section>}
  </section>
}

export default function UserDashboard({ user, onLogout, onUserUpdate, preview = false }) {
  const [activeSection, setActiveSection] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [bookingSubmitted, setBookingSubmitted] = useState(false)
  const [profileView, setProfileView] = useState('overview')
  const navigate = section => { setActiveSection(section); setMenuOpen(false); if (section === 'book') setBookingSubmitted(false) }
  const selectedSection = userSections.some(section => section.id === activeSection) ? activeSection : 'overview'
  let page
  if (selectedSection === 'overview') page = <UserOverview user={user} preview={preview} onNavigate={navigate} />
  else if (selectedSection === 'book') page = <UserBookDetails user={user} preview={preview} onBack={() => navigate('overview')} onNavigate={navigate} onSubmitted={() => setBookingSubmitted(true)} />
  else page = <UserPlaceholder section={selectedSection} user={user} preview={preview} onNavigate={navigate} onUserUpdate={onUserUpdate} profileView={profileView} setProfileView={setProfileView} />

  return <DashboardLayout user={user} role="User" sections={userSections} activeSection={selectedSection} onNavigate={navigate} onLogout={onLogout} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen(open => !open)} preview={preview} pageTitleOverride={selectedSection === 'profile' ? profileView === 'overview' ? 'My Profile' : profileView === 'password' ? 'Change Password' : 'Change Details' : selectedSection === 'book' && bookingSubmitted ? 'Booking Specifications' : undefined}>{page}</DashboardLayout>
}
