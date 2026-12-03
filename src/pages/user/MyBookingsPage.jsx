import { useEffect, useState } from 'react'
import { apiRequest, downloadApiFile } from '../../services/authApi'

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
  if (!value) return ''
  const [hour = '0', minute = '00'] = String(value).slice(0, 5).split(':')
  return new Date(2000, 0, 1, Number(hour), Number(minute)).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export default function MyBookingsPage({ preview, sampleBookings, onNavigate }) {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [correction, setCorrection] = useState('')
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
    if (correction.trim().length < 5 || savingCorrection) return
    setSavingCorrection(true); setError('')
    try {
      await apiRequest(`/bookings/${booking.bookingId}/correction-response`, { method: 'POST', body: { response: correction.trim() } })
      setBookings(current => current.map(item => item.bookingId === booking.bookingId ? { ...item, bookingStatus: 'UnderReview', correctionDeadlineAt: null, rejectionReason: null } : item))
      setCorrection('')
    } catch (problem) { setError(problem.message || 'Could not submit the correction response.') }
    finally { setSavingCorrection(false) }
  }

  const shownBookings = preview ? sampleBookings.map(item => ({
    BookingTitle: item.title,
    BookingFor: item.organization,
    BookingStatus: item.status,
    schedule: { ScheduleDate: item.date, FacilityName: 'Kalampusan Gymnasium' },
  })) : bookings

  return <>
    <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>My bookings</h1><p>Track your booking requests, decisions, and upcoming reservations.</p></div></div>
    {error && bookings.length > 0 && <p className="user-booking-notice" role="alert">{error}</p>}
    {loading ? <div className="user-home-empty" role="status"><span className="empty-state-icon"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /></span><strong>Loading your bookings…</strong></div>
      : error ? <section className="my-bookings-empty-card" role="alert"><span className="empty-state-icon"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /></span><div><strong>Could not load bookings</strong><p>{error}</p><button type="button" className="workspace-primary-button" onClick={() => setReloadKey(current => current + 1)}>Retry</button></div></section>
      : shownBookings.length ? <div className="user-booking-list">{shownBookings.map((booking, index) => {
        const schedules = booking.schedules?.length ? booking.schedules : booking.schedule ? [booking.schedule] : []
        return <article className="user-booking-item" key={booking.bookingId || `${booking.BookingTitle}-${index}`}>
        <div className="user-booking-info"><strong>{booking.bookingTitle || booking.BookingTitle}</strong><span><span>{dateLabel(schedules[0]?.scheduleDate || schedules[0]?.ScheduleDate)}</span><i /><b>{booking.organizationDepartment || booking.BookingFor || 'Personal booking'}</b></span>{schedules.map((schedule, scheduleIndex) => <small key={`${schedule.scheduleDate || schedule.ScheduleDate}-${scheduleIndex}`}>{timeLabel(schedule.startTime || schedule.StartTime)}{(schedule.startTime || schedule.StartTime) && (schedule.endTime || schedule.EndTime) ? `–${timeLabel(schedule.endTime || schedule.EndTime)}` : ''}{(schedule.facilityName || schedule.FacilityName) ? ` · ${schedule.facilityName || schedule.FacilityName}` : ''}{scheduleIndex > 0 ? ` · ${dateLabel(schedule.scheduleDate || schedule.ScheduleDate)}` : ''}</small>)}</div>
        <span className={`user-booking-status user-status-${statusTone(booking.bookingStatus || booking.BookingStatus)}`}>{statusLabel(booking.bookingStatus || booking.BookingStatus)}</span>
        {booking.requiresAfterHoursApproval && <p className="user-booking-notice">This booking includes after-hours time and needs administrator approval.</p>}
        {booking.rejectionReason && <p className="user-booking-notice">Staff note: {booking.rejectionReason}</p>}
        {booking.bookingStatus === 'NeedsCorrection' && <div className="user-booking-notice"><strong>Reply with the requested information</strong>{booking.correctionDeadlineAt && <p>Deadline: {new Date(booking.correctionDeadlineAt).toLocaleString()}</p>}<textarea aria-label="Correction response" minLength={5} maxLength={1000} value={correction} onChange={event => setCorrection(event.target.value)} placeholder="Provide the missing details requested by Admin." /><button type="button" className="workspace-primary-button" disabled={savingCorrection || correction.trim().length < 5} onClick={() => submitCorrection(booking)}>{savingCorrection ? 'Sending…' : 'Send correction response'}</button></div>}
        {booking.bookingStatus === 'AwaitingDeposit' && booking.depositDeadlineAt && <p className="user-booking-notice">Deposit due by {new Date(booking.depositDeadlineAt).toLocaleString()}. The request expires at this deadline if payment is not recorded.</p>}
        {booking.bookingStatus === 'Cancelled' && booking.cancellationReason && <p className="user-booking-notice">Cancellation reason: {booking.cancellationReason}</p>}
        {Number(booking.totalFeeAmount) > 0 && <div className="user-booking-notice"><strong>Fee: ₱{Number(booking.totalFeeAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong><br />Deposit: ₱{Number(booking.depositRequiredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}{booking.bookingStatus === 'AwaitingDeposit' ? <><br />Pay the deposit at the campus cashier, then give the receipt number to the administrator for verification. The booking is confirmed after verification.</> : booking.depositPayment?.paymentStatus === 'Verified' ? <><br />Deposit verified{booking.depositPayment.receiptNumber ? ` · receipt ${booking.depositPayment.receiptNumber}` : ''}. The remaining balance is due after the event.</> : null}</div>}
        {!preview && ['Confirmed', 'Ready', 'Completed'].includes(booking.bookingStatus) && <button type="button" className="workspace-secondary-button" onClick={async () => { try { await downloadApiFile(`/bookings/${booking.bookingId}/pdf`, `Kalampusan-Booking-${booking.bookingId}.pdf`) } catch (problem) { setError(problem.message || 'Could not download the approved booking document.') } }}>Download approved booking PDF</button>}
      </article>})}</div>
      : <section className="my-bookings-empty-card"><span className="empty-state-icon"><i className="fa-solid fa-calendar-check" aria-hidden="true" /></span><div><strong>No bookings yet</strong><p>Your booking requests and their status will appear here after you submit one.</p><button type="button" className="workspace-primary-button" onClick={() => onNavigate?.('book')}>Start a gym booking</button></div></section>}
  </>
}
