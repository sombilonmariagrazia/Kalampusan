import { useEffect, useState } from 'react'
import TimeInput12Hour from '../../components/TimeInput12Hour'
import { apiRequest, downloadApiFile } from '../../services/authApi'
import { formatTime12Hour } from '../../utils/timeFormat'

const gymRequestOptions = [
  'Kalampusan Gymnasium with air-conditioning and sound system',
  'Kalampusan Gymnasium with air-conditioning only',
  'Kalampusan Gymnasium with sound system only',
  'Kalampusan Gymnasium only',
]

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

function displayOrganizationRole(role = '') {
  const normalized = role.toLowerCase()
  if (normalized === 'leader' || normalized === 'president') return 'President'
  if (normalized === 'assistant' || normalized === 'vice president') return 'Vice President'
  return role
}

function AvailabilityWindows({ date, facilities, loading, error }) {
  const facility = facilities?.[0]

  if (loading) return <div className="user-booking-availability-message" role="status">Checking availability for this date…</div>
  if (error) return <div className="user-booking-availability-message is-error" role="alert">{error}</div>
  if (!date) return <div className="user-booking-availability-message">Choose a date to see available times.</div>
  if (!facility) return <div className="user-booking-availability-message">The gym is not available for online booking. Please contact the campus administrator.</div>
  if (!facility.windows?.length) return <div className="user-booking-availability-message">No open times on this date. Try another date.</div>

  return <div className="user-booking-availability-content" role="status">
    <div className="user-booking-availability-facility"><strong>{facility.facilityName}</strong><span>Capacity: {facility.capacity} attendees</span></div>
    <div className="user-booking-availability-ranges" aria-label="Available times">
      {facility.windows.map(window => <span className="user-booking-availability-range" key={`${window.startTime}-${window.endTime}`}><strong>{formatTime12Hour(window.startTime)}–{formatTime12Hour(window.endTime)}</strong></span>)}
    </div>
  </div>
}

const previewEquipmentRequisitionItems = [
  { key: 'chairs', label: 'Monoblocks / Plastic chair', icon: 'fa-chair', inventory: 500, unit: '' },
  { key: 'microphones', label: 'Wireless Microphones', icon: 'fa-microphone', inventory: 4, unit: 'units' },
  { key: 'fans', label: 'Industrial Floor Fans', icon: 'fa-fan', inventory: 4, unit: 'units' },
  { key: 'airConditioners', label: 'Air Conditioners', icon: 'fa-snowflake', inventory: 4, unit: 'units' },
]

const equipmentPresentation = [
  { pattern: /monoblocks|plastic chair/i, order: 0, icon: 'fa-chair', unit: '' },
  { pattern: /wireless microphone/i, order: 1, icon: 'fa-microphone', unit: 'units' },
  { pattern: /industrial floor fan/i, order: 2, icon: 'fa-fan', unit: 'units' },
  { pattern: /air conditioner/i, order: 3, icon: 'fa-snowflake', unit: 'units' },
  { pattern: /led wall|led screen/i, order: 4, icon: 'fa-tv', unit: 'units' },
]

export default function BookingDetailsPage({ user, preview, onBack, onSubmitted, bookingDraft }) {
  const accountType = user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType
  const organizationRole = user.organizationRole || user.membershipRole
  const [memberships, setMemberships] = useState(() => Array.isArray(user.organizations) ? user.organizations : user.organizationName ? [{ organizationName: user.organizationName, role: organizationRole, adviserApproved: preview }] : [])
  useEffect(() => {
    if (preview || !['Student', 'Faculty / Staff'].includes(accountType)) return
    let cancelled = false
    apiRequest(accountType === 'Student' ? '/organizations/mine' : '/organizations').then(items => {
      if (!cancelled) setMemberships(Array.isArray(items) ? items : [])
    }).catch(() => { if (!cancelled) setMemberships([]) })
    return () => { cancelled = true }
  }, [accountType, preview, user.userId])
  const eligibleOrganizationChoices = memberships.flatMap(membership => {
    const status = String(membership.status || membership.membershipStatus || 'Active').toLowerCase()
    const role = String(membership.role || membership.requestedRole || membership.membershipRole || membership.organizationRole || organizationRole || '').toLowerCase()
    const name = membership.organizationName || membership.name || membership.organization?.name || membership.orgName
    const adviserApproved = membership.adviserApproved === true || membership.hasAdviser === true || String(membership.approvedByRole || '').toLowerCase() === 'faculty adviser' || String(membership.approvedByRole || '').toLowerCase() === 'org adviser'
    const eligible = accountType === 'Faculty / Staff' || (['leader', 'assistant', 'president', 'vice president'].includes(role) && membership.isActive !== false && ['active', 'approved'].includes(status) && adviserApproved)
    return eligible && name ? [{ name, role, organizationId: membership.organizationId }] : []
  })
  const organizationChoices = eligibleOrganizationChoices
  const canBookForOrganization = organizationChoices.length > 0
  const bookingTypes = accountType === 'Outsider'
    ? ['Outsider']
    : accountType === 'Faculty / Staff'
      ? ['Academic / School Activity', 'Personal Use', 'Organization / Department']
      : ['Personal Use', 'Organization / Department']
  const [form, setForm] = useState(() => ({
    title: bookingDraft?.title || (preview ? 'COTE Academic Convocation 2026' : ''),
    bookingFor: preview && accountType === 'Student' && canBookForOrganization ? 'Organization / Department' : bookingTypes[0],
    purpose: bookingDraft?.purpose || (preview ? 'To reserve the gymnasium for an academic activity that brings students, faculty, and university officials together.' : ''),
    date: bookingDraft?.date || (preview ? '2026-12-02' : ''),
    startTime: bookingDraft?.startTime || (preview ? '08:00' : ''),
    endTime: bookingDraft?.endTime || (preview ? '12:00' : ''),
    facilityId: '',
    attendees: bookingDraft?.attendees ? String(bookingDraft.attendees) : (preview ? '100' : ''),
  }))
  const [step, setStep] = useState(1)
  const [equipment, setEquipment] = useState(() => preview ? { chairs: '100', microphones: '2', fans: '4', airConditioners: '2', soundSystem: true } : {})
  const [availableSlots, setAvailableSlots] = useState([])
  const [extraSchedules, setExtraSchedules] = useState([])
  const [setupSchedules, setSetupSchedules] = useState([])
  const [extraAvailability, setExtraAvailability] = useState({})
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [availabilityError, setAvailabilityError] = useState('')
  const [equipmentCatalog, setEquipmentCatalog] = useState([])
  const [submittedBooking, setSubmittedBooking] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [requestLetterDownloading, setRequestLetterDownloading] = useState(false)
  const [requester, setRequester] = useState(() => ({
    classification: accountType === 'Outsider' ? 'Campus outsider / external organization' : 'Internal / campus requester',
    organization: form.bookingFor === 'Organization / Department' ? organizationChoices[0]?.name || '' : 'Regular',
    name: user.fullName || '',
    contactNumber: user.contactNumber || (preview ? '09123456789' : ''),
    address: user.address || (preview ? 'Argao, Cebu' : ''),
  }))
  const [organizationOther, setOrganizationOther] = useState('')
  const [requestTypes, setRequestTypes] = useState(() => [preview ? gymRequestOptions[0] : gymRequestOptions[3]])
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
  useEffect(() => {
    if (preview) return
    if (!form.date) {
      setAvailableSlots([])
      setAvailabilityError('')
      setLoadingSlots(false)
      return
    }
    let cancelled = false
    setLoadingSlots(true)
    setAvailableSlots([])
    setAvailabilityError('')
    apiRequest(`/bookings/availability?date=${encodeURIComponent(form.date)}`)
      .then(items => {
        if (cancelled) return
        const rows = Array.isArray(items) ? items : []
        setAvailableSlots(rows)
        setForm(current => ({ ...current, facilityId: rows[0] ? String(rows[0].facilityId) : '' }))
      })
      .catch(error => { if (!cancelled) setAvailabilityError(error.message || 'Could not load gym availability.') })
      .finally(() => { if (!cancelled) setLoadingSlots(false) })
    return () => { cancelled = true }
  }, [form.date, preview])
  useEffect(() => {
    if (preview) return
    let cancelled = false
    apiRequest('/bookings/equipment')
      .then(items => { if (!cancelled) setEquipmentCatalog(Array.isArray(items) ? items : []) })
      .catch(error => { if (!cancelled) setNotice(error.message || 'Could not load equipment inventory.') })
    return () => { cancelled = true }
  }, [preview])
  const equipmentRequisitionItems = preview
    ? previewEquipmentRequisitionItems
    : equipmentCatalog
      .filter(item => !/integrated sound system/i.test(item.equipmentName || ''))
      .map(item => {
        const presentation = equipmentPresentation.find(entry => entry.pattern.test(item.equipmentName || ''))
        return {
          key: String(item.equipmentId),
          label: item.equipmentName,
          icon: presentation?.icon || 'fa-box',
          inventory: item.totalQuantity,
          unit: presentation?.unit ?? 'units',
          order: presentation?.order ?? 10,
          equipmentId: item.equipmentId,
        }
      })
      .sort((left, right) => left.order - right.order || left.label.localeCompare(right.label))
  const loadDateAvailability = async date => {
    if (!date || preview) return
    try {
      const rows = await apiRequest(`/bookings/availability?date=${encodeURIComponent(date)}`)
      const choices = Array.isArray(rows) ? rows : []
      setExtraAvailability(current => ({ ...current, [date]: choices }))
      setExtraSchedules(current => current.map(item => item.date === date ? { ...item, facilityId: choices[0] ? String(choices[0].facilityId) : '' } : item))
    } catch (error) { setNotice(error.message || 'Could not load gym availability.') }
  }
  const loadSetupAvailability = async date => {
    if (!date || preview) return
    try {
      const rows = await apiRequest(`/bookings/availability?date=${encodeURIComponent(date)}`)
      const choices = Array.isArray(rows) ? rows : []
      setExtraAvailability(current => ({ ...current, [date]: choices }))
      setSetupSchedules(current => current.map(item => item.date === date ? { ...item, facilityId: choices[0] ? String(choices[0].facilityId) : '' } : item))
    } catch (error) { setNotice(error.message || 'Could not load gym availability.') }
  }
  const update = (name, value) => setForm(current => ({ ...current, [name]: value }))
  const durationMinutes = form.startTime && form.endTime
    ? Math.max(0, (new Date(`1970-01-01T${form.endTime}`).getTime() - new Date(`1970-01-01T${form.startTime}`).getTime()) / 60000)
    : 0
  const duration = durationMinutes / 60
  const durationLabel = durationMinutes > 0 ? `${Math.floor(durationMinutes / 60)} hr ${String(durationMinutes % 60).padStart(2, '0')} min` : ''
  const facultyPersonalUse = accountType === 'Faculty / Staff' && form.bookingFor === 'Personal Use'
  const outsiderRateApplies = accountType === 'Outsider' || facultyPersonalUse
  const selectedSlot = availableSlots.find(item => item.facilityId === Number(form.facilityId))
  const eventScheduleRows = [{ date: form.date, facilityId: form.facilityId, startTime: form.startTime, endTime: form.endTime }, ...extraSchedules]
  const allScheduleRows = [...eventScheduleRows, ...setupSchedules]
  const basePersonalUseFee = outsiderRateApplies
    ? Object.values(eventScheduleRows.reduce((groups, row) => {
      if (!row.date || !row.startTime || !row.endTime || row.endTime <= row.startTime) return groups
      const hours = (new Date(`1970-01-01T${row.endTime}`).getTime() - new Date(`1970-01-01T${row.startTime}`).getTime()) / 3600000
      groups[row.date] = (groups[row.date] || 0) + hours
      return groups
    }, {})).reduce((total, hours) => total + Math.ceil(hours / 4) * 15000, 0)
    : 0
  const estimatedPersonalUseFee = basePersonalUseFee
  const dateLabel = form.date ? new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) : ''
  const formatTime = value => formatTime12Hour(value)
  const downloadDraftRequestLetter = async () => {
    if (requestLetterDownloading || preview) return
    const organizationChoice = organizationChoices.find(option => option.name === requester.organization)
    const equipmentRequests = Object.entries(equipment)
      .filter(([key, quantity]) => /^\d+$/.test(key) && Number(quantity) > 0)
      .map(([equipmentId, quantityRequested]) => ({ equipmentId: Number(equipmentId), quantityRequested: Number(quantityRequested) }))
    setRequestLetterDownloading(true)
    setNotice('')
    try {
      await downloadApiFile('/bookings/request-letter-template', 'Organization-Department-Request-Letter.docx', {
        method: 'POST',
        body: {
          bookingTitle: form.title.trim(),
          organizationDepartment: requester.organization === 'Other' ? organizationOther.trim() : requester.organization,
          organizationId: form.bookingFor === 'Organization / Department' && requester.organization !== 'Other' ? organizationChoice?.organizationId ?? null : null,
          purpose: form.purpose.trim(),
          numberOfAttendees: Number(form.attendees),
          schedules: allScheduleRows.map((range, index) => ({ facilityId: Number(range.facilityId), scheduleDate: range.date, startTime: `${range.startTime}:00`, endTime: `${range.endTime}:00`, rangePurpose: index < eventScheduleRows.length ? 'Event' : 'Setup' })),
          equipment: equipmentRequests,
          facilityRequests: requestTypes,
          otherFacilityRequest: requestTypes.includes('Others') ? otherRequest.trim() : null,
          requesterName: requester.name.trim(),
          requesterContactNumber: requester.contactNumber.trim(),
        },
      })
    } catch (problem) {
      setNotice(problem.message || 'Could not create the prefilled request letter.')
    } finally { setRequestLetterDownloading(false) }
  }
  const isRangeAvailable = (facility, startTime, endTime) => {
    if (!facility || !startTime || !endTime || endTime <= startTime) return false
    const windows = facility.windows || []
    const fitsWindow = windows.some(window => {
      const startsInsideWindow = startTime >= window.startTime && startTime < window.endTime
      return startsInsideWindow && endTime <= window.endTime
    })
    if (fitsWindow) return true
    const closingTime = facility.normalClosingTime
    const startsBeforeClosing = windows.some(window => !window.requiresAdminApproval && startTime >= window.startTime && startTime < window.endTime && window.endTime === closingTime)
    const afterHoursWindow = windows.find(window => window.requiresAdminApproval && window.startTime === closingTime)
    return Boolean(startsBeforeClosing && afterHoursWindow && endTime > closingTime && endTime <= afterHoursWindow.endTime)
  }

  const continueBooking = async event => {
    event.preventDefault()
    if (step === 1) {
      if (!form.title.trim() || !form.purpose.trim() || !form.date || !form.startTime || !form.endTime || !form.attendees) return setNotice('Fill in each required field before continuing.')
      if (!form.facilityId && !preview) return setNotice('The gym is not available for this date. Choose another date.')
      if (form.date < earliestBookingDate) return setNotice('Submit booking requests at least 2 days before the activity date.')
      if (duration <= 0) return setNotice('Expected end time must be later than start time.')
      const firstUseDeadline = Date.now() + 48 * 60 * 60 * 1000
      const requestedStartTimes = allScheduleRows.map(range => ({ date: range.date, time: range.startTime }))
      if (requestedStartTimes.some(range => new Date(`${range.date}T${range.time}:00+08:00`).getTime() < firstUseDeadline)) return setNotice('The first requested use must begin at least 48 hours from now. Choose a later date or start time.')
      const primaryFacility = selectedSlot
      if (!preview && !isRangeAvailable(primaryFacility, form.startTime, form.endTime)) return setNotice('Choose start and end times within the gym’s available hours.')
      const ranges = allScheduleRows.map((range, index) => ({ ...range, facilityId: Number(range.facilityId), rangePurpose: index < eventScheduleRows.length ? 'Event' : 'Setup' }))
      if (ranges.some(range => !range.date || !range.facilityId || !range.startTime || !range.endTime || range.endTime <= range.startTime)) return setNotice('Complete every date, facility, start time, and end time.')
      if (ranges.some(range => range.date < earliestBookingDate)) return setNotice('Every event date must be at least 2 days away.')
      if (new Set(eventScheduleRows.map(range => range.date)).size !== eventScheduleRows.length) return setNotice('Use one event range per date in this booking.')
      const orderedRanges = [...ranges].sort((a, b) => a.date.localeCompare(b.date) || a.facilityId - b.facilityId || a.startTime.localeCompare(b.startTime))
      if (orderedRanges.some((range, index) => index > 0 && range.date === orderedRanges[index - 1].date && range.facilityId === orderedRanges[index - 1].facilityId && range.startTime < orderedRanges[index - 1].endTime)) return setNotice('Setup and event ranges cannot overlap for the same facility.')
      for (const range of [...extraSchedules, ...setupSchedules]) {
        const facility = (extraAvailability[range.date] || []).find(item => item.facilityId === Number(range.facilityId))
        if (!preview && !isRangeAvailable(facility, range.startTime, range.endTime)) return setNotice(`The selected time on ${range.date} is outside the gym’s available hours.`)
      }
      if (Number(form.attendees) < 1) return setNotice('Enter at least one participant.')
      const attendeeCapacity = Number(primaryFacility?.capacity || 1000)
      if (Number(form.attendees) > attendeeCapacity) return setNotice(`The gym capacity is ${attendeeCapacity} participants per event day.`)
      if (extraSchedules.length > 29) return setNotice('One booking can include up to 30 event dates.')
      if (form.bookingFor === 'Organization / Department' && !canBookForOrganization) return setNotice('Organization / Department booking requires an active President or Vice President membership approved by that organization’s faculty adviser, or a faculty / staff requester.')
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
    if (step < 4) {
      setStep(current => current + 1)
      return
    }

    if (preview) {
      setSubmitted(true)
      onSubmitted()
      return
    }

    setSubmitting(true)
    try {
      const organizationChoice = organizationChoices.find(option => option.name === requester.organization)
      const equipmentRequests = Object.entries(equipment)
        .filter(([key, quantity]) => /^\d+$/.test(key) && Number(quantity) > 0)
        .map(([equipmentId, quantityRequested]) => ({ equipmentId: Number(equipmentId), quantityRequested: Number(quantityRequested) }))
      const result = await apiRequest('/bookings', {
        method: 'POST',
        body: {
          schedules: [...eventScheduleRows.map(range => ({ facilityId: Number(range.facilityId), scheduleDate: range.date, startTime: `${range.startTime}:00`, endTime: `${range.endTime}:00`, rangePurpose: 'Event' })), ...setupSchedules.map(range => ({ facilityId: Number(range.facilityId), scheduleDate: range.date, startTime: `${range.startTime}:00`, endTime: `${range.endTime}:00`, rangePurpose: 'Setup' }))],
          bookingTitle: form.title.trim(),
          requesterName: requester.name.trim(),
          requesterContactNumber: requester.contactNumber.trim(),
          requesterAddress: requester.address.trim(),
          bookingFor: form.bookingFor === 'Academic / School Activity' || (accountType === 'Faculty / Staff' && requester.organization === 'Other') ? 'FacultyStaff' : form.bookingFor,
          organizationId: form.bookingFor === 'Organization / Department' && requester.organization !== 'Other' ? organizationChoice?.organizationId ?? null : null,
          organizationDepartment: form.bookingFor === 'Organization / Department' ? requester.organization === 'Other' ? organizationOther.trim() : requester.organization : null,
          purpose: form.purpose.trim(),
          numberOfAttendees: Number(form.attendees),
          facilityRequests: requestTypes,
          otherFacilityRequest: requestTypes.includes('Others') ? otherRequest.trim() : null,
          disclosureAccepted: acceptedRules,
          equipment: equipmentRequests,
        },
      })
      setSubmittedBooking(result)
      setSubmitted(true)
      onSubmitted()
    } catch (error) {
      setNotice(error.message || 'Could not submit the booking request. Please review the details and try again.')
    } finally {
      setSubmitting(false)
    }
  }
  const editBookingStep = targetStep => { setNotice(''); setAcceptedRules(false); setShowDisclosure(false); setStep(targetStep) }
  const goBack = () => {
    setNotice('')
    if (step === 1) onBack()
    else if (step === 4 && showDisclosure) setShowDisclosure(false)
    else setStep(current => current - 1)
  }

  if (submitted) {
    const scheduleRows = submittedBooking?.schedules?.length ? submittedBooking.schedules : [{ scheduleDate: form.date, startTime: form.startTime, endTime: form.endTime }, ...extraSchedules]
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
      <header><h2>{preview ? 'Booking preview prepared' : 'Booking request submitted'}</h2><p>{preview ? 'This is a local preview. It has not created a booking record.' : `Request #${submittedBooking?.bookingId} was sent to staff for review.`}</p></header>
      <div className="user-booking-submitted-grid">
        <article className="user-booking-submitted-card">
          <h3>Booking summary</h3>
          <section><strong>EVENT</strong><p>{form.title}</p>{requester.organization && <p>{requester.organization}</p>}</section>
          <section><strong>SCHEDULE{scheduleRows.length > 1 ? 'S' : ''}</strong>{scheduleRows.map((row, index) => { const day = row.scheduleDate || row.date; const start = String(row.startTime).slice(0, 5); const end = String(row.endTime).slice(0, 5); return <p key={`${day}-${index}`}>{day ? new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'Date not set'} · {formatTime(start)}–{formatTime(end)}</p> })}</section>
          <section><strong>GYM & OPTIONS</strong><p>{selectedSlot?.facilityName || 'KALAMPUSAN Gym · CTU Argao'}</p><p>{facilityOptions.length ? `${facilityOptions.join(' + ')} requested` : 'Gym reservation only'}</p>{equipmentSummary.length > 0 && <p>{equipmentSummary.join(', ')}</p>}</section>
          <section><strong>BOOKING STATUS</strong><p>Facility rules and damage responsibility accepted</p><span className={`user-booking-status user-status-${preview ? 'neutral' : 'warning'}`}>{preview ? 'Preview only · not submitted' : submittedBooking?.bookingStatus || 'Submitted'}</span></section>
        </article>
        <article className="user-booking-submitted-card user-booking-next-card">
          <h3>What happens next</h3>
          <section><strong>1. Staff review</strong><p>Your request is pending staff review. The time slot is held while the request is reviewed.</p></section>
          <section><strong>2. Check your status</strong><p>Open My Bookings to see updates after staff reviews the request.</p></section>
          <section><strong>3. Payment follows approval</strong><p>Any applicable fee should be paid only after staff approval and verified through the campus cashier.</p></section>
          <p className="user-booking-payment-reminder">{preview ? 'This preview has not created a booking record.' : 'A booking is confirmed only after staff approval.'}</p>
          {!preview && submittedBooking?.requiresAfterHoursApproval && <p className="user-booking-payment-reminder">This request includes after-hours use. Please secure a letter approved by the Campus Director. You do not need to upload it here; staff will review the schedule.</p>}
        </article>
      </div>
      <div className="user-booking-submitted-actions"><button type="button" className="user-back-button" onClick={onBack}>Back to Dashboard</button>{preview && <span className="user-booking-local-note">Local preview only · not saved as a booking</span>}</div>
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
            </div>{form.bookingFor === 'Organization / Department' && accountType === 'Student' && <small className="user-field-help">Choose an organization where you have an adviser-approved President or Vice President membership. Applying for a role does not grant booking access.</small>}{accountType === 'Faculty / Staff' && form.bookingFor === 'Personal Use' && <small className="user-field-help">Faculty / staff personal-use bookings are charged at the outsider rate: ₱15,000 per 4-hour block.</small>}{form.bookingFor === 'Organization / Department' && accountType !== 'Outsider' && <small className="user-field-help">Recognized school organization bookings are free and prioritized. Students need an active, adviser-approved President or Vice President membership; faculty and staff may submit department requests.</small>}{accountType === 'Student' && !canBookForOrganization && <small className="user-field-help">Organization booking is available after the organization’s faculty adviser approves your President or Vice President membership. Ask the adviser assigned to that organization about joining or checking your request.</small>}</fieldset>
            <label className="user-form-field"><span>Purpose of Booking</span><textarea value={form.purpose} onChange={event => update('purpose', event.target.value)} placeholder="Explain the purpose of your booking" required /></label>
          </div>
        </section>
        <section className="user-booking-form-card user-schedule-form-card">
          <header><h2>Event dates & times</h2><p>One booking request can cover several dates. Availability is checked live for each date.</p></header>
          <div className="user-booking-fields">
            <label className="user-form-field"><span>First event date</span><input type="date" min={earliestBookingDate} value={form.date} onChange={event => setForm(current => ({ ...current, date: event.target.value, facilityId: '', startTime: '', endTime: '' }))} required /><small className="user-field-help">{dateLabel}</small></label>
            {!preview && <div className="user-form-field user-availability-field"><span>Available times</span><AvailabilityWindows date={form.date} facilities={availableSlots} loading={loadingSlots} error={availabilityError} /></div>}
            <div className="user-form-two-col">
              <label className="user-form-field"><span>Start Time</span><TimeInput12Hour value={form.startTime} onChange={value => update('startTime', value)} required /></label>
              <label className="user-form-field"><span>Expected End Time</span><TimeInput12Hour value={form.endTime} onChange={value => update('endTime', value)} required /></label>
              <label className="user-form-field"><span>Duration</span><input value={durationLabel || 'Set times above'} readOnly /></label>
              <label className="user-form-field"><span>Expected Number of Participants</span><input type="number" min="1" max={availableSlots[0]?.capacity || 1000} value={form.attendees} onChange={event => update('attendees', event.target.value)} placeholder="e.g. 50" required /></label>
            </div>
              {!preview && (availableSlots[0]?.blocks || []).length > 0 && <aside className="user-field-help" aria-label="Gym blocks"><strong>Blocked times for this date</strong>{availableSlots[0].blocks.map((block, index) => <p key={`${block.startTime}-${index}`}>{formatTime(block.startTime)}–{formatTime(block.endTime)}: {block.publicReason}{block.publicDescription ? ` — ${block.publicDescription}` : ''}</p>)}</aside>}
            {!preview && <div className="user-booking-fields">{extraSchedules.map((range, index) => {
              const choices = extraAvailability[range.date] || []
              const setRange = (key, value) => setExtraSchedules(current => current.map((item, i) => i === index ? { ...item, [key]: value, ...(key === 'date' ? { facilityId: '', startTime: '', endTime: '' } : {}) } : item))
              return <div className="user-schedule-extra-row" key={`extra-${index}`}><label className="user-form-field"><span>Additional event date</span><input type="date" min={earliestBookingDate} value={range.date} onChange={event => { setRange('date', event.target.value); loadDateAvailability(event.target.value) }} required /></label><div className="user-form-field user-availability-field"><span>Available times</span><AvailabilityWindows date={range.date} facilities={choices} /></div><div className="user-form-two-col"><label className="user-form-field"><span>Start time</span><TimeInput12Hour value={range.startTime} onChange={value => setRange('startTime', value)} required /></label><label className="user-form-field"><span>End time</span><TimeInput12Hour value={range.endTime} onChange={value => setRange('endTime', value)} required /></label></div>{(choices[0]?.blocks || []).length > 0 && <aside className="user-field-help"><strong>Blocked times on this date</strong>{choices[0].blocks.map((block, blockIndex) => <p key={`${block.startTime}-${blockIndex}`}>{formatTime(block.startTime)}–{formatTime(block.endTime)}: {block.publicReason}{block.publicDescription ? ` — ${block.publicDescription}` : ''}</p>)}</aside>}<button type="button" className="admin-link-button" onClick={() => setExtraSchedules(current => current.filter((_, i) => i !== index))}>Remove date</button></div>
            })}<button type="button" className="admin-link-button user-booking-add-button" disabled={extraSchedules.length >= 29} onClick={() => setExtraSchedules(current => [...current, { date: '', facilityId: '', startTime: '', endTime: '' }])}><Icon name="fa-plus" /> Add another event date{extraSchedules.length >= 29 ? ' · 30 date limit reached' : ''}</button></div>}
            {!preview && <section className="user-booking-fields" aria-label="Optional setup access">
              <strong>Optional setup access</strong>
              {setupSchedules.map((range, index) => {
                const choices = extraAvailability[range.date] || []
                const setRange = (key, value) => setSetupSchedules(current => current.map((item, i) => i === index ? { ...item, [key]: value, ...(key === 'date' ? { facilityId: '', startTime: '', endTime: '' } : {}) } : item))
                return <div className="user-schedule-extra-row" key={`setup-${index}`}>
                  <label className="user-form-field"><span>Setup date</span><input type="date" min={earliestBookingDate} value={range.date} onChange={event => { setRange('date', event.target.value); loadSetupAvailability(event.target.value) }} required /></label>
                  <div className="user-form-field user-availability-field"><span>Available setup times</span><AvailabilityWindows date={range.date} facilities={choices} /></div>
                  <div className="user-form-two-col">
                    <label className="user-form-field"><span>Setup start</span><TimeInput12Hour value={range.startTime} onChange={value => setRange('startTime', value)} required /></label>
                    <label className="user-form-field"><span>Setup end</span><TimeInput12Hour value={range.endTime} onChange={value => setRange('endTime', value)} required /></label>
                  </div>
                  <button type="button" className="admin-link-button" onClick={() => setSetupSchedules(current => current.filter((_, i) => i !== index))}>Remove setup time</button>
                </div>
              })}
              <button type="button" className="admin-link-button user-booking-add-button" onClick={() => setSetupSchedules(current => [...current, { date: '', facilityId: '', startTime: '', endTime: '' }])}><Icon name="fa-plus" /> Add setup access</button>
            </section>}
          </div>
        </section>
      </div>}

      {step === 2 && <section className="user-booking-step-panel user-booking-step-two">
        <div className="user-booking-information-grid">
          <section className="user-booking-form-card user-booking-information-card">
            <header><h2>Information</h2><p>Please fill up completely and submit at least 2 days before the date of activity.</p></header>
            <div className="user-booking-fields">
              <label className="user-form-field"><span>Applicant Classification</span><input value={requester.classification} readOnly aria-readonly="true" /><small className="user-field-help">Set from your account type.</small></label>
              <label className="user-form-field"><span>Dept. / Organization</span><select required={form.bookingFor === 'Organization / Department'} value={requester.organization} onChange={event => setRequester(current => ({ ...current, organization: event.target.value }))}>{form.bookingFor !== 'Organization / Department' && <option value="Regular">Regular / Personal booking</option>}{organizationChoices.map(option => <option key={option.name} value={option.name}>{option.name}{accountType === 'Student' ? ` · ${displayOrganizationRole(option.role)}` : ''}</option>)}{accountType === 'Faculty / Staff' && <option value="Other">Other school program / department</option>}</select>{requester.organization === 'Other' && accountType === 'Faculty / Staff' && <input aria-label="Enter school program or department name" required={form.bookingFor === 'Organization / Department'} value={organizationOther} onChange={event => setOrganizationOther(event.target.value)} placeholder="Enter school program or department" />}{form.bookingFor === 'Organization / Department' && accountType === 'Student' && organizationChoices.length === 0 && <small className="user-field-help">No adviser-approved President or Vice President membership is linked to your account yet. Contact the organization’s faculty adviser to request membership or check its status.</small>}</label>
              <label className="user-form-field"><span>Name of Requester</span><input value={requester.name} onChange={event => setRequester(current => ({ ...current, name: event.target.value }))} placeholder="Enter requester name" maxLength={150} required /></label>
              <label className="user-form-field"><span>Contact Number</span><input type="tel" value={requester.contactNumber} onChange={event => setRequester(current => ({ ...current, contactNumber: event.target.value }))} placeholder="09XXXXXXXXX" maxLength={30} required /></label>
              <label className="user-form-field"><span>Address</span><input value={requester.address} onChange={event => setRequester(current => ({ ...current, address: event.target.value }))} placeholder="Enter address" maxLength={255} required /></label>
            </div>
          </section>
          <div className="user-booking-request-column">
            <section className="user-booking-form-card user-booking-request-card">
              <header><h2>Type Of Request</h2></header>
              <div className="user-request-type-list">{[
                ...gymRequestOptions,
                'Others',
              ].map(type => <label key={type} className="user-request-type-option"><input type="checkbox" checked={requestTypes.includes(type)} onChange={event => setRequestTypes(current => {
                if (!event.target.checked) return current.filter(item => item !== type)
                return gymRequestOptions.includes(type)
                  ? [...current.filter(item => !gymRequestOptions.includes(item)), type]
                  : [...current, type]
              })} /><span>{type === 'Others' ? 'Others (Please specify):' : type}</span>{type === 'Others' && requestTypes.includes('Others') && <input className="user-request-other-input" value={otherRequest} onChange={event => setOtherRequest(event.target.value)} aria-label="Specify other facility request" />}</label>)}</div>
              <aside className="user-booking-facility-note"><strong>Facility selection note</strong><span>Air-conditioning is subject to campus approval. Its use has no additional fee; for outsider bookings, the ₱400 per hour rate applies only if air-conditioning damage is reported and assessed.</span></aside>
            </section>
            <section className="user-booking-schedule-summary"><strong>{form.date ? `${new Date(`${form.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })} · ${formatTime(form.startTime)}–${formatTime(form.endTime)} · ${durationLabel}` : 'Date and time not selected'}</strong><span>{availableSlots[0]?.facilityName || 'KALAMPUSAN Gym · CTU Argao'} · {[requestTypes.some(type => type.toLowerCase().includes('air-conditioning')) && 'Air-conditioning', requestTypes.some(type => type.toLowerCase().includes('sound system')) && 'Sound system', requestTypes.includes('Others') && otherRequest].filter(Boolean).join(' + ') || 'Gymnasium only'}</span>{['Organization / Department', 'Academic / School Activity'].includes(form.bookingFor) && accountType !== 'Outsider' && <b>School organization and academic bookings are free.</b>}{outsiderRateApplies && <b>₱15,000 per 4-hour block for each event date. Pay at the campus cashier only after staff approval.</b>}<small>Requests are reviewed by staff. Add each event date under this same booking request.</small></section>
          </div>
        </div>
      </section>}

      {step === 3 && <section className="user-booking-step-panel user-equipment-requisition-panel">
        <header><h2>Gymnasium Equipment Requisition</h2><p>Specify requests needed. Report damage or loss; CTU-affiliated users are not charged, while outsider repair or replacement costs are assessed by campus staff.</p></header>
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
          <article className="user-final-review-section"><h3>SCHEDULE & GYM <button type="button" onClick={() => editBookingStep(1)}>Edit</button></h3>{allScheduleRows.map((row, index) => <p key={`${row.date}-${index}`}>{row.date ? new Date(`${row.date}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date selected'} · {index >= eventScheduleRows.length ? 'Setup' : 'Event'} · {formatTime(row.startTime)}–{formatTime(row.endTime)}</p>)}<p>KALAMPUSAN Gym · CTU Argao</p><p>{requestTypes.some(type => type.toLowerCase().includes('air-conditioning')) ? 'Air-conditioning: Requested' : 'Air-conditioning: Not requested'} · {equipment.soundSystem ? 'Sound: Full Audio Setup' : requestTypes.some(type => type.toLowerCase().includes('sound system')) ? 'Sound: Requested' : 'Sound: Not requested'}</p></article>
          <article className="user-final-review-section"><h3>REQUESTER <button type="button" onClick={() => editBookingStep(2)}>Edit</button></h3><p>{requester.name} · {requester.classification}</p><p>Dept./Organization: {requester.organization === 'Other' ? organizationOther : requester.organization}</p><p>{requester.contactNumber} · {requester.address}</p></article>
          <article className="user-final-review-section"><h3>EQUIPMENT <button type="button" onClick={() => editBookingStep(3)}>Edit</button></h3><p>{equipmentRequisitionItems.filter(item => Number(equipment[item.key] || 0) > 0).map(item => `${equipment[item.key]} ${item.key === 'chairs' ? 'plastic chairs' : item.label.toLowerCase()}`).join(' · ') || 'No equipment requested'}</p>{equipment.soundSystem && <p>1 sound system · full sound system</p>}</article>
        </div>
        {form.bookingFor === 'Organization / Department' && accountType !== 'Outsider' && !preview && <aside className="user-request-letter-download">
          <div><strong>Organization / department request letter</strong><p>Download an editable letter prefilled with this event’s details. It does not submit or change your booking.</p></div>
          <button type="button" disabled={requestLetterDownloading} onClick={downloadDraftRequestLetter}>{requestLetterDownloading ? 'Preparing letter…' : 'Download prefilled letter'}</button>
        </aside>}
        <aside className="user-fee-review"><strong>{['Organization / Department', 'Academic / School Activity'].includes(form.bookingFor) && accountType !== 'Outsider' ? 'Academic booking' : outsiderRateApplies ? facultyPersonalUse ? 'Faculty / staff personal-use fee' : 'Outsider fee' : 'Personal-use fee review'}</strong><p>{['Organization / Department', 'Academic / School Activity'].includes(form.bookingFor) && accountType !== 'Outsider' ? 'School organization and academic activities are free.' : outsiderRateApplies ? `Estimated total: ₱${estimatedPersonalUseFee.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} for ${eventScheduleRows.length} event date${eventScheduleRows.length === 1 ? '' : 's'}. The deposit is 50% (₱${(estimatedPersonalUseFee / 2).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}); pay at the campus cashier only after staff approval.` : 'Personal-use fee, if any, is confirmed by staff during review.'}</p><small>Outsider and faculty personal-use bookings are billed in 4-hour blocks at ₱15,000 per event date. Air-conditioning use has no additional fee. For outsider bookings, any air-conditioning damage charge is assessed only if damage is reported and is based on the ₱400 per hour damage rate. Any approved balance is due after the event. Each date is checked separately for availability.</small></aside>
      </section>}

      {step === 4 && showDisclosure && <section className="user-booking-step-panel user-booking-disclosure-panel">
        <header><h2>Facility disclosure & confidentiality acknowledgement</h2><p>Read and accept before submitting this request.</p></header>
        <div className="user-booking-disclosure-rules">
          <section><h3>Facility rules</h3><p>Use the approved schedule and facilities. Food and beverages are allowed inside the gymnasium. Keep the area clean, dispose of waste properly, and follow campus safety rules.</p></section>
          <section><h3>Requester responsibilities and damage costs</h3><p>Supervise attendees, care for the gym and its equipment, report damage or incidents immediately, and return equipment as arranged. CTU students, faculty, staff, and recognized organizations are not charged for damage. For outsider bookings, campus staff assess repair or replacement costs based on the damaged or missing item; any assessed charge is payable at the campus cashier.</p></section>
          <section><h3>Cancellation terms</h3><p>You may cancel an approved booking from My Bookings. If a deposit has been verified, 50% of that deposit is retained and the remaining 50% is refunded by cheque. The cheque refund is recorded by campus staff after cancellation.</p></section>
          <section><h3>School and personal booking fees</h3><p>Recognized school organization and academic program bookings are free and receive scheduling priority. The ₱15,000 per 4-hour block rate applies to outsider requests and faculty / staff personal-use requests. Air-conditioning use has no additional fee. For outsider bookings, the ₱400 per hour rate applies only if air-conditioning damage is reported and assessed. Pay at the campus cashier only after staff approval. Booking confirmation is not a receipt; staff issue a receipt after verifying payment.</p></section>
          <section><h3>Privacy and information handling</h3><p>Use requester and event information only to coordinate this booking. Share booking details only with attendees or campus staff who need them for the activity. Keep access and security details private, and notify campus staff if information is shared accidentally. Official campus privacy policies take precedence.</p></section>
        </div>
        <label className="user-booking-accept"><input type="checkbox" checked={acceptedRules} onChange={event => setAcceptedRules(event.target.checked)} /><span>I have read and accept the facility rules, damage responsibility, privacy, cancellation, and payment terms.</span></label>
        <p className={`user-booking-disclosure-hint ${acceptedRules ? 'accepted' : ''}`}>{acceptedRules ? 'Booking terms accepted. You can submit this request.' : 'Accept the booking terms to enable submission.'}</p>
      </section>}

      {notice && <p className="user-booking-notice" role="status">{notice}</p>}
      <div className="user-booking-actions"><button type="button" className="user-back-button" onClick={goBack}>Back</button><button type="submit" className="user-next-button" disabled={submitting || (step === 4 && showDisclosure && !acceptedRules)}>{step === 4 && showDisclosure ? submitting ? 'Submitting…' : preview ? 'Finish Preview' : 'Submit Booking Request' : 'Next'}</button></div>
    </form>
  </div>
}

