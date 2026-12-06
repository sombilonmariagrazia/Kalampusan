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
const dateLabel = value => {
  if (!value) return 'Date unavailable'
  const raw = String(value)
  const parsed = new Date(`${raw.slice(0, 10)}T12:00:00`)
  return Number.isNaN(parsed.getTime()) ? raw : parsed.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
const timeLabel = value => {
  return formatTime12Hour(value, '')
}

export default function MyBookingsPage({ preview, sampleBookings, onNavigate, query = '' }) {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [correctionEdits, setCorrectionEdits] = useState({})
  const [savingCorrection, setSavingCorrection] = useState(false)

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
    <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>My bookings</h1><p>Track your booking requests, decisions, and upcoming reservations.</p></div></div>
    {error && bookings.length > 0 && <p className="user-booking-notice" role="alert">{error}</p>}
    {loading ? <div className="user-home-empty" role="status"><span className="empty-state-icon"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /></span><strong>Loading your bookings…</strong></div>
      : error ? <section className="my-bookings-empty-card" role="alert"><span className="empty-state-icon"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /></span><div><strong>Could not load bookings</strong><p>{error}</p><button type="button" className="workspace-primary-button" onClick={() => setReloadKey(current => current + 1)}>Retry</button></div></section>
      : filteredBookings.length ? <div className="user-booking-list my-bookings-list">{filteredBookings.map((booking, index) => {
        const schedules = booking.schedules?.length ? booking.schedules : booking.schedule ? [booking.schedule] : []
        return <article className="user-booking-item" key={booking.bookingId || `${booking.BookingTitle}-${index}`}>
        <div className="user-booking-primary">
          <div className="user-booking-main">
            <div className="user-booking-info"><strong>{booking.bookingTitle || booking.BookingTitle}</strong><span><span>{dateLabel(schedules[0]?.scheduleDate || schedules[0]?.ScheduleDate)}</span><i /><b>{booking.organizationDepartment || booking.BookingFor || 'Personal booking'}</b></span>{schedules.map((schedule, scheduleIndex) => <small key={`${schedule.scheduleDate || schedule.ScheduleDate}-${scheduleIndex}`}>{timeLabel(schedule.startTime || schedule.StartTime)}{(schedule.startTime || schedule.StartTime) && (schedule.endTime || schedule.EndTime) ? `–${timeLabel(schedule.endTime || schedule.EndTime)}` : ''}{(schedule.facilityName || schedule.FacilityName) ? ` · ${schedule.facilityName || schedule.FacilityName}` : ''}{scheduleIndex > 0 ? ` · ${dateLabel(schedule.scheduleDate || schedule.ScheduleDate)}` : ''}</small>)}</div>
            <span className={`user-booking-status user-status-${statusTone(booking.bookingStatus || booking.BookingStatus)}`}>{statusLabel(booking.bookingStatus || booking.BookingStatus)}</span>
          </div>
          {Number(booking.totalFeeAmount) > 0 && <div className="user-booking-notice user-booking-fee"><strong>Fee: ₱{Number(booking.totalFeeAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong><br />Deposit: ₱{Number(booking.depositRequiredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}{booking.bookingStatus === 'AwaitingDeposit' ? <><br />Pay the deposit at the campus cashier, then give the receipt number to the administrator for verification. The booking is confirmed after verification.</> : booking.depositPayment?.paymentStatus === 'Verified' ? <><br />Deposit verified{booking.depositPayment.receiptNumber ? ` · receipt ${booking.depositPayment.receiptNumber}` : ''}. The remaining balance is due after the event.</> : null}</div>}
        </div>
        <div className="user-booking-extra">
          {booking.requiresAfterHoursApproval && <p className="user-booking-notice">This booking includes after-hours time and needs administrator approval.</p>}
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
          {booking.bookingStatus === 'AwaitingDeposit' && booking.depositDeadlineAt && <p className="user-booking-notice">Deposit due by {new Date(booking.depositDeadlineAt).toLocaleString()}. The request expires at this deadline if payment is not recorded.</p>}
          {booking.bookingStatus === 'Cancelled' && booking.cancellationReason && <p className="user-booking-notice">Cancellation reason: {booking.cancellationReason}</p>}
          {!preview && ['Confirmed', 'Ready', 'Completed'].includes(booking.bookingStatus) && <div className="user-booking-document-actions"><button type="button" className="workspace-primary-button" onClick={async () => { try { await previewApiFile(`/bookings/${booking.bookingId}/pdf`) } catch (problem) { setError(problem.message || 'Could not preview the approved booking confirmation.') } }}>Preview booking confirmation</button><button type="button" className="workspace-secondary-button" onClick={async () => { try { await downloadApiFile(`/bookings/${booking.bookingId}/pdf`, `Kalampusan-Booking-${booking.bookingId}.pdf`) } catch (problem) { setError(problem.message || 'Could not download the approved booking document.') } }}>Download PDF</button></div>}
        </div>
      </article>})}</div>
      : <section className="my-bookings-empty-card"><span className="empty-state-icon"><i className={`fa-solid ${query ? 'fa-magnifying-glass' : 'fa-calendar-check'}`} aria-hidden="true" /></span><div><strong>{query ? 'No matching bookings' : 'No bookings yet'}</strong><p>{query ? 'Try another event name, booking code, or status.' : 'Your booking requests and their status will appear here after you submit one.'}</p>{!query && <button type="button" className="workspace-primary-button" onClick={() => onNavigate?.('book')}>Start a gym booking</button>}</div></section>}
  </div>
}
