import { useEffect, useState } from 'react'
import TimeInput12Hour from '../../components/TimeInput12Hour'
import { apiRequest, downloadApiFile, previewApiFile } from '../../services/authApi'
import { formatTime12Hour } from '../../utils/timeFormat'
import '../../styles/MyBookingsPage.css'

const statusTone = status => {
  const value = String(status || '').toLowerCase()
  if (['approved', 'confirmed', 'completed', 'ready'].includes(value)) return 'success'
  if (['submitted', 'underreview', 'awaitingdeposit'].includes(value)) return 'warning'
  if (['rejected', 'needscorrection', 'cancelled', 'expired'].includes(value)) return 'danger'
  return 'neutral'
}

const statusLabel = status => String(status || '').replace(/([a-z])([A-Z])/g, '$1 $2')
const isDepositUnderReview = booking => booking?.bookingStatus === 'AwaitingDeposit'
  && booking?.depositPayment?.paymentStatus === 'PendingVerification'
  && booking?.depositPayment?.receiptProofAvailable
const bookingStatusLabel = booking => isDepositUnderReview(booking)
  ? 'Payment Under Review'
  : statusLabel(booking?.bookingStatus || booking?.BookingStatus)
const isOrganizationBooking = booking => ['organization', 'organization / department'].includes(String(booking.bookingFor || booking.BookingFor || '').trim().toLowerCase())
const cancellableStatuses = ['Submitted', 'UnderReview', 'NeedsCorrection', 'Approved', 'AwaitingDeposit', 'Confirmed', 'Ready']
const dateLabel = value => {
  if (!value) return 'Date unavailable'
  const raw = String(value)
  const parsed = new Date(`${raw.slice(0, 10)}T12:00:00`)
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
const timeLabel = value => {
  return formatTime12Hour(value, '')
}
const dateTimeLabel = value => value ? new Date(value).toLocaleString() : ''
const moneyLabel = value => value == null ? '—' : `₱${Number(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export default function MyBookingsPage({ preview, sampleBookings, onNavigate, query = '', targetBookingId = null }) {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [correctionEdits, setCorrectionEdits] = useState({})
  const [savingCorrection, setSavingCorrection] = useState(false)
  const [selectedBooking, setSelectedBooking] = useState(null)
  const [cancellationBooking, setCancellationBooking] = useState(null)
  const [cancellationReason, setCancellationReason] = useState('')
  const [savingCancellation, setSavingCancellation] = useState(false)
  const [depositDrafts, setDepositDrafts] = useState({})
  const [depositProofs, setDepositProofs] = useState({})
  const [depositSubmittingId, setDepositSubmittingId] = useState(null)
  const [depositMessages, setDepositMessages] = useState({})
  const [completionSubmittingId, setCompletionSubmittingId] = useState(null)
  const [completionMessages, setCompletionMessages] = useState({})
  const [requestLetterDownloadingId, setRequestLetterDownloadingId] = useState(null)

  useEffect(() => {
    if (!selectedBooking) return undefined
    const closeOnEscape = event => { if (event.key === 'Escape') { if (cancellationBooking) setCancellationBooking(null); else setSelectedBooking(null) } }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedBooking, cancellationBooking])

  useEffect(() => {
    if (preview) return
    let active = true
    setLoading(true)
    setError('')
    apiRequest('/bookings/mine')
      .then(items => { if (active) setBookings(Array.isArray(items) ? items : []) })
      .catch(problem => { if (active) setError(problem.message || 'Could not load your bookings.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [preview, reloadKey])

  useEffect(() => {
    if (preview || loading || !targetBookingId) return
    const target = document.getElementById(`my-booking-deposit-${targetBookingId}`)
      || document.getElementById(`my-booking-${targetBookingId}`)
    if (!target) return
    target.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target.focus({ preventScroll: true })
  }, [preview, loading, bookings, targetBookingId])

  const submitCorrection = async booking => {
    const edit = correctionEdits[booking.bookingId] || {
      bookingTitle: booking.bookingTitle || '', purpose: booking.purpose || '', numberOfAttendees: booking.numberOfAttendees || 1,
      schedules: (booking.schedules || []).map(schedule => ({ facilityId: schedule.facilityId, scheduleDate: String(schedule.scheduleDate).slice(0, 10), startTime: String(schedule.startTime).slice(0, 5), endTime: String(schedule.endTime).slice(0, 5), rangePurpose: schedule.rangePurpose || 'Event' })),
    }
    const reply = correctionEdits[booking.bookingId]?.response || ''
    if (reply.trim().length < 5 || savingCorrection) return
    setSavingCorrection(true); setError('')
    try {
      const result = await apiRequest(`/bookings/${booking.bookingId}/correction-response`, { method: 'PUT', body: {
        bookingTitle: edit.bookingTitle.trim(), purpose: edit.purpose.trim(), numberOfAttendees: Number(edit.numberOfAttendees), response: reply.trim(),
        schedules: edit.schedules.map(schedule => ({ ...schedule, startTime: `${schedule.startTime}:00`, endTime: `${schedule.endTime}:00` })),
      } })
      setBookings(current => current.map(item => item.bookingId === booking.bookingId ? {
        ...item, ...result,
        schedules: (result.schedules || []).map((schedule, index) => ({ ...schedule, facilityName: item.schedules?.[index]?.facilityName, rangePurpose: item.schedules?.[index]?.rangePurpose })),
        bookingStatus: 'UnderReview', correctionDeadlineAt: null, rejectionReason: null,
      } : item))
    } catch (problem) { setError(problem.message || 'Could not submit the correction response.') }
    finally { setSavingCorrection(false) }
  }

  const cancelBooking = async booking => {
    if (!booking || cancellationReason.trim().length < 5 || savingCancellation) return
    setSavingCancellation(true); setError('')
    try {
      const result = await apiRequest(`/bookings/${booking.bookingId}/cancel`, { method: 'POST', body: { reason: cancellationReason.trim() } })
      const applyCancellation = item => item.bookingId === booking.bookingId ? { ...item, ...result } : item
      setBookings(current => current.map(applyCancellation))
      if (selectedBooking?.bookingId === booking.bookingId) setSelectedBooking(current => current ? applyCancellation(current) : current)
      else setSelectedBooking(null)
      setCancellationReason('')
      setCancellationBooking(null)
      try {
        const items = await apiRequest('/bookings/mine')
        if (Array.isArray(items)) {
          setBookings(items)
          if (selectedBooking?.bookingId === booking.bookingId) {
            const updated = items.find(item => item.bookingId === booking.bookingId)
            if (updated) setSelectedBooking(updated)
          }
        }
      } catch { setError('Booking cancelled successfully, but the list could not refresh. Reload My Bookings to see the latest details.') }
    } catch (problem) { setError(problem.message || 'Could not cancel this booking.') }
    finally { setSavingCancellation(false) }
  }

  const reportEventCompleted = async booking => {
    if (!booking || completionSubmittingId != null) return
    setCompletionSubmittingId(booking.bookingId)
    setCompletionMessages(current => ({ ...current, [booking.bookingId]: '' }))
    setError('')
    try {
      const result = await apiRequest(`/bookings/${booking.bookingId}/completion-report`, { method: 'POST' })
      const applyReport = item => item.bookingId === booking.bookingId ? { ...item, ...result } : item
      setBookings(current => current.map(applyReport))
      setSelectedBooking(current => current?.bookingId === booking.bookingId ? applyReport(current) : current)
      setCompletionMessages(current => ({ ...current, [booking.bookingId]: '' }))
    } catch (problem) {
      setCompletionMessages(current => ({ ...current, [booking.bookingId]: problem.message || 'Could not send the completion report.' }))
    } finally { setCompletionSubmittingId(null) }
  }

  const submitDepositProof = async booking => {
    const draft = depositDrafts[booking.bookingId] || {}
    const file = depositProofs[booking.bookingId]
    const paymentMethod = draft.paymentMethod || booking.depositPayment?.paymentMethod || 'InPerson'
    const receiptNumber = String(draft.receiptNumber ?? '').trim()
    if ((paymentMethod === 'InPerson' && !receiptNumber) || !file || depositSubmittingId != null) return
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setDepositMessages(current => ({ ...current, [booking.bookingId]: 'Choose a JPG or PNG receipt photo no larger than 5 MB.' }))
      return
    }
    setDepositSubmittingId(booking.bookingId)
    setDepositMessages(current => ({ ...current, [booking.bookingId]: '' }))
    try {
      const dataBase64 = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onerror = () => reject(new Error('Could not read the receipt photo.'))
        reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
        reader.readAsDataURL(file)
      })
      const result = await apiRequest(`/bookings/${booking.bookingId}/deposit-submission`, { method: 'POST', body: { receiptNumber, paymentMethod, contentType: file.type, dataBase64 } })
      const updatePayment = item => item.bookingId === booking.bookingId ? { ...item, depositPayment: { ...item.depositPayment, ...result } } : item
      setBookings(current => current.map(updatePayment))
      setSelectedBooking(current => current?.bookingId === booking.bookingId ? { ...current, depositPayment: { ...current.depositPayment, ...result } } : current)
      setDepositMessages(current => ({ ...current, [booking.bookingId]: 'Receipt submitted. The slot remains held while the administrator verifies it, until the deadline shown above.' }))
    } catch (problem) {
      setDepositMessages(current => ({ ...current, [booking.bookingId]: problem.message || 'Could not submit the receipt.' }))
    } finally { setDepositSubmittingId(null) }
  }

  const correctionEditFor = booking => correctionEdits[booking.bookingId] || {
    bookingTitle: booking.bookingTitle || '', purpose: booking.purpose || '', numberOfAttendees: booking.numberOfAttendees || 1, response: '',
    schedules: (booking.schedules || []).map(schedule => ({ facilityId: schedule.facilityId, scheduleDate: String(schedule.scheduleDate).slice(0, 10), startTime: String(schedule.startTime).slice(0, 5), endTime: String(schedule.endTime).slice(0, 5), rangePurpose: schedule.rangePurpose || 'Event' })),
  }
  const updateCorrection = (booking, patch) => setCorrectionEdits(current => ({ ...current, [booking.bookingId]: { ...correctionEditFor(booking), ...patch } }))

  const shownBookings = preview ? sampleBookings.map(item => ({
    BookingTitle: item.title,
    BookingFor: item.organization,
    BookingStatus: item.status,
    schedule: { ScheduleDate: item.date, FacilityName: 'Kalampusan Gymnasium' },
  })) : bookings
  const filteredBookings = shownBookings.filter(booking => `${booking.bookingId || ''} BK-${String(booking.bookingId || '').padStart(5, '0')} ${booking.bookingTitle || booking.BookingTitle || ''} ${booking.organizationDepartment || booking.BookingFor || ''} ${booking.bookingStatus || booking.BookingStatus || ''} ${booking.purpose || ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))

  return <div className="my-bookings-page">
    <p className="my-bookings-description">Track your booking requests, decisions, and upcoming reservations.</p>
    {error && bookings.length > 0 && <p className="user-booking-notice" role="alert">{error}</p>}
    {loading ? <div className="user-home-empty" role="status"><span className="empty-state-icon"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /></span><strong>Loading your bookings…</strong></div>
      : error ? <section className="my-bookings-empty-card" role="alert"><span className="empty-state-icon"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /></span><div><strong>Could not load bookings</strong><p>{error}</p><button type="button" className="workspace-primary-button" onClick={() => setReloadKey(current => current + 1)}>Retry</button></div></section>
      : filteredBookings.length ? <div className="user-booking-list my-bookings-list">{filteredBookings.map((booking, index) => {
        const schedules = booking.schedules?.length ? booking.schedules : booking.schedule ? [booking.schedule] : []
        const depositUnderReview = isDepositUnderReview(booking)
        return <article id={booking.bookingId ? `my-booking-${booking.bookingId}` : undefined} tabIndex={booking.bookingId ? -1 : undefined} className="user-booking-item" key={booking.bookingId || `${booking.BookingTitle}-${index}`} onClick={event => { if (event.target.closest('button, a, input, textarea, select, label, summary')) return; setSelectedBooking(booking) }}>
          <div className="user-booking-main">
            <div className="user-booking-info"><button type="button" className="my-booking-title-button" onClick={() => setSelectedBooking(booking)} aria-haspopup="dialog" aria-label={`View booking details for ${booking.bookingTitle || booking.BookingTitle}`}>{booking.bookingTitle || booking.BookingTitle}</button><span><span>{dateLabel(schedules[0]?.scheduleDate || schedules[0]?.ScheduleDate)}</span><i /><b>{booking.organizationDepartment || booking.BookingFor || 'Personal booking'}</b></span>{schedules.map((schedule, scheduleIndex) => <small key={`${schedule.scheduleDate || schedule.ScheduleDate}-${scheduleIndex}`}>{timeLabel(schedule.startTime || schedule.StartTime)}{(schedule.startTime || schedule.StartTime) && (schedule.endTime || schedule.EndTime) ? `–${timeLabel(schedule.endTime || schedule.EndTime)}` : ''}{(schedule.facilityName || schedule.FacilityName) ? ` · ${schedule.facilityName || schedule.FacilityName}` : ''}{scheduleIndex > 0 ? ` · ${dateLabel(schedule.scheduleDate || schedule.ScheduleDate)}` : ''}</small>)}</div>
            <span className={`user-booking-status user-status-${statusTone(booking.bookingStatus || booking.BookingStatus)}`}>{bookingStatusLabel(booking)}</span>
          </div>
        <div className="user-booking-extra">
          {booking.bookingStatus === 'Cancelled' && booking.cancellationReason && <p className="user-booking-notice user-booking-cancellation-reason"><span>Cancellation reason: {booking.cancellationReason}</span></p>}
          {Number(booking.totalFeeAmount) > 0 && <div className="user-booking-notice user-booking-fee"><div className="user-booking-fee-amounts"><strong>Fee: ₱{Number(booking.totalFeeAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong><span>Deposit: ₱{Number(booking.depositRequiredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span></div>{depositUnderReview ? null : booking.bookingStatus === 'AwaitingDeposit' ? <p>Pay in person at the campus cashier or through the official campus GCash instructions. Submit your receipt or transaction proof below; Admin must verify it before the booking is confirmed.</p> : booking.depositPayment?.paymentStatus === 'Verified' ? <p>Deposit verified{booking.depositPayment.receiptNumber ? ` · receipt ${booking.depositPayment.receiptNumber}` : ''}. The remaining balance is due after the event.</p> : null}</div>}
          {booking.requiresAfterHoursApproval && <p className="user-booking-notice">This booking includes after-hours use. Please secure a letter approved by the Campus Director. You do not need to upload it here; staff will review the schedule.</p>}
          {booking.rejectionReason && <p className="user-booking-notice">Staff note: {booking.rejectionReason}</p>}
          {booking.bookingStatus === 'NeedsCorrection' && (() => { const edit = correctionEditFor(booking); return <div className="user-booking-notice user-booking-correction">
            <strong>Reply with the requested information</strong>{booking.correctionDeadlineAt && <p>Deadline: {new Date(booking.correctionDeadlineAt).toLocaleString()}</p>}
            <div className="user-booking-correction-fields">
              <label>Event name<input maxLength={150} value={edit.bookingTitle} onChange={event => updateCorrection(booking, { bookingTitle: event.target.value })} /></label>
              <label>Purpose<textarea maxLength={1000} value={edit.purpose} onChange={event => updateCorrection(booking, { purpose: event.target.value })} /></label>
              <label>Expected participants<input type="number" min="1" max="1000" value={edit.numberOfAttendees} onChange={event => updateCorrection(booking, { numberOfAttendees: event.target.value })} /></label>
              <strong className="user-booking-correction-schedule-heading">Schedule</strong>
              {edit.schedules.map((schedule, scheduleIndex) => <div className="user-booking-correction-schedule" key={`${booking.bookingId}-correction-${scheduleIndex}`}>
                <span>{schedule.rangePurpose === 'Setup' ? 'Setup' : 'Event'} time</span>
                <label>Date<input type="date" value={schedule.scheduleDate} onChange={event => updateCorrection(booking, { schedules: edit.schedules.map((item, index) => index === scheduleIndex ? { ...item, scheduleDate: event.target.value } : item) })} /></label>
                <label>Start<TimeInput12Hour value={schedule.startTime} onChange={value => updateCorrection(booking, { schedules: edit.schedules.map((item, index) => index === scheduleIndex ? { ...item, startTime: value } : item) })} /></label>
                <label>End<TimeInput12Hour value={schedule.endTime} onChange={value => updateCorrection(booking, { schedules: edit.schedules.map((item, index) => index === scheduleIndex ? { ...item, endTime: value } : item) })} /></label>
              </div>)}
            </div>
            <label className="user-booking-correction-reply-label">Reply to admin<textarea aria-label="Correction response" minLength={5} maxLength={1000} value={edit.response} onChange={event => updateCorrection(booking, { response: event.target.value })} placeholder="Provide the missing details requested by Admin." /></label>
            <button type="button" className="workspace-primary-button" disabled={savingCorrection || edit.response.trim().length < 5 || !edit.bookingTitle.trim() || !edit.purpose.trim() || edit.schedules.some(schedule => !schedule.scheduleDate || !schedule.startTime || !schedule.endTime)} onClick={() => submitCorrection(booking)}>{savingCorrection ? 'Sending…' : 'Send correction response'}</button>
          </div> })()}
          {booking.bookingStatus === 'AwaitingDeposit' && <div id={`my-booking-deposit-${booking.bookingId}`} tabIndex={-1} className={`user-booking-notice my-booking-deposit-submit ${depositUnderReview ? 'is-under-review' : ''}`}>
            {depositUnderReview ? <div className="my-booking-deposit-review" role="status"><span className="my-booking-deposit-review-icon"><i className="fa-solid fa-clock" aria-hidden="true" /></span><div><strong>Payment proof received</strong><p>{booking.depositPayment.paymentMethod === 'GCash' ? 'GCash' : 'Cashier'}{booking.depositPayment.receiptNumber ? ` · Reference ${booking.depositPayment.receiptNumber}` : ''}{booking.depositPayment.submittedAt ? ` · Submitted ${new Date(booking.depositPayment.submittedAt).toLocaleString()}` : ''}</p><small>Awaiting administrator verification{booking.depositDeadlineAt ? ` · deadline ${new Date(booking.depositDeadlineAt).toLocaleString()}` : ''}</small></div></div> : <><strong>Deposit due by {booking.depositDeadlineAt ? new Date(booking.depositDeadlineAt).toLocaleString() : 'the deadline shown in your booking'}.</strong><p>The slot stays held until that deadline while your payment is verified. If no deposit is verified in time, the request expires and the slot becomes available again.</p>
            <p>Choose how you paid, then upload a clear photo of the cashier receipt or GCash transaction confirmation. Admin will compare it with the payment record before confirming your booking.</p>
              {booking.depositPayment?.paymentStatus === 'Rejected' && <p role="alert">The last receipt could not be verified: {booking.depositPayment.remarks || 'Please submit a corrected receipt before the deadline.'}</p>}
              <label>Payment method<select value={depositDrafts[booking.bookingId]?.paymentMethod || booking.depositPayment?.paymentMethod || 'InPerson'} onChange={event => setDepositDrafts(current => ({ ...current, [booking.bookingId]: { ...current[booking.bookingId], paymentMethod: event.target.value } }))}><option value="InPerson">In person at campus cashier</option><option value="GCash">GCash</option></select></label>
              {(depositDrafts[booking.bookingId]?.paymentMethod || booking.depositPayment?.paymentMethod) === 'GCash' && <p>Send payment only to the official GCash account or QR code provided by the campus cashier. Do not use a personal account shared in chat.</p>}
              <label>{(depositDrafts[booking.bookingId]?.paymentMethod || booking.depositPayment?.paymentMethod) === 'GCash' ? 'GCash transaction reference (optional)' : 'Cashier receipt number *'}<input type="text" maxLength={100} autoComplete="off" placeholder={(depositDrafts[booking.bookingId]?.paymentMethod || booking.depositPayment?.paymentMethod) === 'GCash' ? 'Enter the reference shown in your GCash confirmation (optional)' : 'Enter the number printed on your cashier receipt'} value={depositDrafts[booking.bookingId]?.receiptNumber || ''} onChange={event => setDepositDrafts(current => ({ ...current, [booking.bookingId]: { ...current[booking.bookingId], receiptNumber: event.target.value } }))} /><small>{(depositDrafts[booking.bookingId]?.paymentMethod || booking.depositPayment?.paymentMethod) === 'GCash' ? 'If you leave this blank, Admin can read it from the screenshot or payment record.' : 'Admin will match this with your uploaded cashier receipt photo.'}</small></label>
              <label>{(depositDrafts[booking.bookingId]?.paymentMethod || booking.depositPayment?.paymentMethod) === 'GCash' ? 'GCash confirmation screenshot' : 'Cashier receipt photo'} (JPG or PNG, up to 5 MB)<input type="file" accept="image/jpeg,image/png" onChange={event => setDepositProofs(current => ({ ...current, [booking.bookingId]: event.target.files?.[0] || null }))} /></label>
              <button type="button" className="workspace-primary-button my-booking-deposit-submit-button" disabled={((depositDrafts[booking.bookingId]?.paymentMethod || booking.depositPayment?.paymentMethod || 'InPerson') === 'InPerson' && !depositDrafts[booking.bookingId]?.receiptNumber?.trim()) || !depositProofs[booking.bookingId] || depositSubmittingId != null} onClick={() => submitDepositProof(booking)}>{depositSubmittingId === booking.bookingId ? 'Submitting…' : 'Submit'}</button>
            </>}{depositMessages[booking.bookingId] && <p role="status">{depositMessages[booking.bookingId]}</p>}
          </div>}
        </div>
        <div className="user-booking-actions">
          {!preview && (cancellableStatuses.includes(booking.bookingStatus) || booking.completionReportAvailable || booking.completionReported || completionMessages[booking.bookingId]) && <div className="user-booking-action-group user-booking-management-actions">
            {cancellableStatuses.includes(booking.bookingStatus) && <button type="button" className="workspace-secondary-button my-booking-card-cancel" onClick={() => { setCancellationReason(''); setCancellationBooking(booking) }}>Cancel booking</button>}
            {booking.completionReportAvailable && <button type="button" className="workspace-secondary-button" disabled={completionSubmittingId != null} onClick={() => reportEventCompleted(booking)}>{completionSubmittingId === booking.bookingId ? 'Sending…' : 'Report event completed'}</button>}
            {booking.completionReported && <span className="my-booking-completion-status" role="status">Completion reported to admin</span>}
            {completionMessages[booking.bookingId] && <span className="my-booking-completion-status" role="status">{completionMessages[booking.bookingId]}</span>}
          </div>}
          {!preview && (isOrganizationBooking(booking) || ['Confirmed', 'Ready', 'Completed'].includes(booking.bookingStatus)) && <div className="user-booking-action-group user-booking-document-actions">
            {isOrganizationBooking(booking) && <button type="button" className="workspace-secondary-button user-booking-letter-button" disabled={requestLetterDownloadingId != null} onClick={async event => { event.stopPropagation(); setRequestLetterDownloadingId(booking.bookingId); setError(''); try { await downloadApiFile(`/bookings/${booking.bookingId}/request-letter-template`, `Organization-Department-Request-Letter-BK-${String(booking.bookingId).padStart(5, '0')}.docx`) } catch (problem) { setError(problem.message || 'Could not create the prefilled request letter.') } finally { setRequestLetterDownloadingId(null) } }}>{requestLetterDownloadingId === booking.bookingId ? 'Preparing…' : 'Download letter'}</button>}
            {['Confirmed', 'Ready', 'Completed'].includes(booking.bookingStatus) && <><button type="button" className="workspace-primary-button user-booking-preview-button" onClick={async () => { try { await previewApiFile(`/bookings/${booking.bookingId}/pdf`) } catch (problem) { setError(problem.message || 'Could not preview the approved booking confirmation.') } }}>Preview Booking</button><button type="button" className="workspace-secondary-button user-booking-pdf-button" onClick={async () => { try { await downloadApiFile(`/bookings/${booking.bookingId}/pdf`, `Kalampusan-Booking-${booking.bookingId}.pdf`) } catch (problem) { setError(problem.message || 'Could not download the approved booking document.') } }}>Download PDF</button>{booking.depositPayment?.paymentStatus === 'Verified' && <><button type="button" className="workspace-primary-button user-booking-preview-button" onClick={async () => { try { await previewApiFile(`/bookings/${booking.bookingId}/receipt.pdf`) } catch (problem) { setError(problem.message || 'Could not preview the verified payment receipt.') } }}>Preview Receipt</button><button type="button" className="workspace-secondary-button user-booking-pdf-button" onClick={async () => { try { await downloadApiFile(`/bookings/${booking.bookingId}/receipt.pdf`, `Kalampusan-Receipt-BK-${String(booking.bookingId).padStart(5, '0')}.pdf`) } catch (problem) { setError(problem.message || 'Could not download the verified payment receipt.') } }}>Download Receipt PDF</button></>}</>}
          </div>}
        </div>
      </article>})}</div>
      : <section className="my-bookings-empty-card is-empty-state"><span className="empty-state-icon"><i className={`fa-solid ${query ? 'fa-magnifying-glass' : 'fa-calendar-check'}`} aria-hidden="true" /></span><div><strong>{query ? 'No matching bookings' : 'No bookings yet'}</strong><p>{query ? 'Try another event name, booking code, or status.' : 'Your booking requests and their status will appear here after you submit one.'}</p>{!query && <button type="button" className="workspace-primary-button" onClick={() => onNavigate?.('book')}>Start a gym booking</button>}</div></section>}
    {selectedBooking && (() => {
      const title = selectedBooking.bookingTitle || selectedBooking.BookingTitle || 'Booking'
      const status = selectedBooking.bookingStatus || selectedBooking.BookingStatus || 'Submitted'
      const schedules = selectedBooking.schedules?.length ? selectedBooking.schedules : selectedBooking.schedule ? [selectedBooking.schedule] : []
      const paymentRows = [
        ['Deposit', selectedBooking.depositPayment],
        ['Balance', selectedBooking.balancePayment],
        ['Refund', selectedBooking.refundPayment],
      ].filter(([, payment]) => payment)
      return <div className="my-booking-detail-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedBooking(null) }}>
        <section className="my-booking-detail-modal" role="dialog" aria-modal="true" aria-labelledby="my-booking-detail-title">
          <header className="my-booking-detail-header"><div><p className="workspace-eyebrow">BOOKING DETAILS{selectedBooking.bookingId ? ` · BK-${String(selectedBooking.bookingId).padStart(5, '0')}` : ''}</p><h2 id="my-booking-detail-title">{title}</h2></div><button type="button" aria-label="Close booking details" onClick={() => setSelectedBooking(null)}><i className="fa-solid fa-xmark" aria-hidden="true" /></button></header>
          <div className="my-booking-detail-body">
            <div className="my-booking-detail-status"><span className={`user-booking-status user-status-${statusTone(status)}`}>{bookingStatusLabel(selectedBooking)}</span>{isDepositUnderReview(selectedBooking) && <span>Payment proof received · awaiting administrator verification.</span>}{selectedBooking.requiresAfterHoursApproval && <span>After-hours reminder: secure a letter approved by the Campus Director. No upload is required here.</span>}</div>
            <section className="my-booking-detail-section"><h3>Event and requester</h3><dl className="my-booking-detail-grid">
              <div><dt>Booking for</dt><dd>{selectedBooking.bookingFor || selectedBooking.BookingFor || 'Personal booking'}</dd></div>
              <div><dt>Organization / department</dt><dd>{selectedBooking.organizationDepartment || selectedBooking.organizationName || selectedBooking.BookingFor || '—'}</dd></div>
              <div><dt>Requester</dt><dd>{selectedBooking.requesterName || '—'}</dd></div>
              <div><dt>Contact number</dt><dd>{selectedBooking.requesterContactNumber || '—'}</dd></div>
              {selectedBooking.requesterAddress && <div className="is-wide"><dt>Address</dt><dd>{selectedBooking.requesterAddress}</dd></div>}
              <div><dt>Expected participants</dt><dd>{selectedBooking.numberOfAttendees ?? '—'}</dd></div>
              <div><dt>Submitted</dt><dd>{dateTimeLabel(selectedBooking.dateSubmitted) || '—'}</dd></div>
              {selectedBooking.purpose && <div className="is-wide"><dt>Purpose</dt><dd>{selectedBooking.purpose}</dd></div>}
            </dl></section>
            <section className="my-booking-detail-section"><h3>Schedule{schedules.length === 1 ? '' : 's'}</h3>{schedules.length ? <div className="my-booking-detail-schedules">{schedules.map((schedule, index) => <article key={`${schedule.scheduleId || schedule.scheduleDate || schedule.ScheduleDate}-${index}`}><strong>{schedule.rangePurpose === 'Setup' ? 'Setup access' : 'Event'} · {dateLabel(schedule.scheduleDate || schedule.ScheduleDate)}</strong><span>{timeLabel(schedule.startTime || schedule.StartTime) || 'Time unavailable'}{(schedule.startTime || schedule.StartTime) && (schedule.endTime || schedule.EndTime) ? `–${timeLabel(schedule.endTime || schedule.EndTime)}` : ''}</span><span>{schedule.facilityName || schedule.FacilityName || 'Facility unavailable'}</span></article>)}</div> : <p>No schedule details are available.</p>}</section>
            {(selectedBooking.requestedEquipment?.length > 0 || selectedBooking.equipmentAndSetupNotes) && <section className="my-booking-detail-section"><h3>Requested equipment</h3>{selectedBooking.requestedEquipment?.length > 0 && <ul className="my-booking-detail-equipment">{selectedBooking.requestedEquipment.map((item, index) => <li key={`${item.equipmentName}-${index}`}><span>{item.equipmentName}</span><strong>{item.quantityRequested}</strong></li>)}</ul>}{selectedBooking.equipmentAndSetupNotes && <p className="my-booking-detail-equipment-notes">{selectedBooking.equipmentAndSetupNotes}</p>}</section>}
            <section className="my-booking-detail-section"><h3>Fees and payments</h3><dl className="my-booking-detail-grid"><div><dt>Total fee</dt><dd>{moneyLabel(selectedBooking.totalFeeAmount)}</dd></div><div><dt>Required deposit</dt><dd>{moneyLabel(selectedBooking.depositRequiredAmount)}</dd></div>{selectedBooking.damageChargeTotal > 0 && <div><dt>Assessed damage charge</dt><dd>{moneyLabel(selectedBooking.damageChargeTotal)}</dd></div>}{selectedBooking.depositDeadlineAt && <div><dt>Deposit deadline</dt><dd>{dateTimeLabel(selectedBooking.depositDeadlineAt)}</dd></div>}{paymentRows.map(([label, payment]) => <div key={label}><dt>{label} payment</dt><dd>{payment.paymentStatus === 'PendingVerification' ? 'Under review' : statusLabel(payment.paymentStatus || 'Status unavailable')}{payment.paymentMethod ? ` · ${payment.paymentMethod === 'GCash' ? 'GCash' : 'Cashier'}` : ''}{payment.amountDue != null ? ` · Due ${moneyLabel(payment.amountDue)}` : ''}{payment.amountPaid != null ? ` · Paid ${moneyLabel(payment.amountPaid)}` : ''}{payment.receiptNumber ? ` · Reference ${payment.receiptNumber}` : ''}{payment.submittedAt ? ` · Submitted ${dateTimeLabel(payment.submittedAt)}` : ''}</dd></div>)}</dl></section>
            {(selectedBooking.rejectionReason || selectedBooking.cancellationReason || selectedBooking.decisionDate || selectedBooking.confirmedAt || selectedBooking.cancelledAt) && <section className="my-booking-detail-section"><h3>Decision and notes</h3><dl className="my-booking-detail-grid">{selectedBooking.decisionDate && <div><dt>Decision date</dt><dd>{dateTimeLabel(selectedBooking.decisionDate)}</dd></div>}{selectedBooking.confirmedAt && <div><dt>Confirmed</dt><dd>{dateTimeLabel(selectedBooking.confirmedAt)}</dd></div>}{selectedBooking.cancelledAt && <div><dt>Cancelled</dt><dd>{dateTimeLabel(selectedBooking.cancelledAt)}</dd></div>}{selectedBooking.rejectionReason && <div className="is-wide"><dt>Staff note</dt><dd>{selectedBooking.rejectionReason}</dd></div>}{selectedBooking.cancellationReason && <div className="is-wide"><dt>Cancellation reason</dt><dd>{selectedBooking.cancellationReason}</dd></div>}</dl></section>}
          </div>
          <footer className="my-booking-detail-footer"><button type="button" className="workspace-secondary-button" onClick={() => setSelectedBooking(null)}>Close</button></footer>
        </section>
      </div>
    })()}
    {cancellationBooking && (() => {
      const payment = cancellationBooking.depositPayment
      const depositIsVerified = payment?.paymentStatus === 'Verified'
      const depositIsPending = payment?.paymentStatus === 'PendingVerification'
      const paidDeposit = depositIsVerified ? Number(payment.amountPaid ?? payment.amountDue ?? cancellationBooking.depositRequiredAmount ?? 0) : 0
      const requiredDeposit = Number(cancellationBooking.depositRequiredAmount || 0)
      const cancellationFee = depositIsVerified ? Math.min(paidDeposit, Math.round((requiredDeposit / 2 + Number.EPSILON) * 100) / 100) : 0
      const refundAmount = depositIsVerified ? Math.max(0, Math.round((paidDeposit - cancellationFee + Number.EPSILON) * 100) / 100) : 0
      const title = cancellationBooking.bookingTitle || cancellationBooking.BookingTitle || 'this booking'
      return <div className="my-booking-cancel-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !savingCancellation) setCancellationBooking(null) }}>
        <section className="my-booking-cancel-dialog" role="alertdialog" aria-modal="true" aria-labelledby="my-booking-cancel-title" aria-describedby="my-booking-cancel-summary">
          <h2 id="my-booking-cancel-title">Confirm booking cancellation</h2>
          <p id="my-booking-cancel-summary">Are you sure you want to cancel “{title}”? This decision is final and the reserved time will become available again.</p>
          <dl className="my-booking-cancel-amounts">
            <div><dt>Required downpayment</dt><dd>{moneyLabel(requiredDeposit)}</dd></div>
            <div><dt>Cancellation fee retained</dt><dd>{moneyLabel(cancellationFee)}</dd></div>
            <div><dt>Cheque refund to be recorded</dt><dd>{moneyLabel(refundAmount)}</dd></div>
          </dl>
          {depositIsPending ? <p className="my-booking-cancel-warning" role="alert">Your receipt is still waiting for admin verification. To avoid losing track of a payment or refund, wait for the admin to verify or reject the receipt before cancelling.</p>
            : !depositIsVerified && <p className="my-booking-cancel-note">No verified deposit is recorded, so no cancellation fee or refund will be recorded.</p>}
          <label className="my-booking-cancel-reason">Reason for cancelling<textarea minLength="5" maxLength="1000" value={cancellationReason} onChange={event => setCancellationReason(event.target.value)} placeholder="Tell us why you need to cancel this booking." /></label>
          <footer><button type="button" className="workspace-secondary-button my-booking-cancel-action" disabled={savingCancellation} onClick={() => setCancellationBooking(null)}>Keep</button><button type="button" className="workspace-primary-button my-booking-cancel-action" disabled={savingCancellation || depositIsPending || cancellationReason.trim().length < 5} onClick={() => cancelBooking(cancellationBooking)}>{savingCancellation ? 'Cancelling…' : 'Confirm'}</button></footer>
        </section>
      </div>
    })()}
  </div>
}
