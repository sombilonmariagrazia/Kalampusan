import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

const statusTone = status => {
  const value = String(status || '').toLowerCase()
  if (['approved', 'completed', 'ready'].includes(value)) return 'success'
  if (['submitted', 'underreview'].includes(value)) return 'warning'
  if (['rejected', 'needscorrection', 'cancelled'].includes(value)) return 'danger'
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

export default function MyBookingsPage({ preview, sampleBookings }) {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')

  useEffect(() => {
    if (preview) return
    let active = true
    setLoading(true)
    apiRequest('/bookings/mine')
      .then(items => { if (active) setBookings(Array.isArray(items) ? items : []) })
      .catch(problem => { if (active) setError(problem.message || 'Could not load your bookings.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [preview])

  const shownBookings = preview ? sampleBookings.map(item => ({
    BookingTitle: item.title,
    BookingFor: item.organization,
    BookingStatus: item.status,
    schedule: { ScheduleDate: item.date, FacilityName: 'Kalampusan Gymnasium' },
  })) : bookings

  return <>
    <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>My bookings</h1><p>Track your booking requests, decisions, and upcoming reservations.</p></div></div>
    {error && <p className="user-booking-notice" role="alert">{error}</p>}
    {loading ? <div className="user-home-empty" role="status"><span className="empty-state-icon"><i className="fa-solid fa-spinner fa-spin" aria-hidden="true" /></span><strong>Loading your bookings…</strong></div>
      : shownBookings.length ? <div className="user-booking-list">{shownBookings.map((booking, index) => <article className="user-booking-item" key={booking.bookingId || `${booking.BookingTitle}-${index}`}>
        <div className="user-booking-info"><strong>{booking.bookingTitle || booking.BookingTitle}</strong><span><span>{dateLabel(booking.schedule?.scheduleDate || booking.schedule?.ScheduleDate)}</span><i /><b>{booking.organizationDepartment || booking.BookingFor || 'Personal booking'}</b></span><small>{timeLabel(booking.schedule?.startTime || booking.schedule?.StartTime)}{(booking.schedule?.startTime || booking.schedule?.StartTime) && (booking.schedule?.endTime || booking.schedule?.EndTime) ? `–${timeLabel(booking.schedule?.endTime || booking.schedule?.EndTime)}` : ''}{(booking.schedule?.facilityName || booking.schedule?.FacilityName) ? ` · ${booking.schedule?.facilityName || booking.schedule?.FacilityName}` : ''}</small></div>
        <span className={`user-booking-status user-status-${statusTone(booking.bookingStatus || booking.BookingStatus)}`}>{statusLabel(booking.bookingStatus || booking.BookingStatus)}</span>
        {booking.rejectionReason && <p className="user-booking-notice">Staff note: {booking.rejectionReason}</p>}
      </article>)}</div>
      : <div className="user-home-empty"><span className="empty-state-icon"><i className="fa-solid fa-calendar-check" aria-hidden="true" /></span><strong>No bookings yet</strong><span>Your submitted booking requests will appear here.</span></div>}
  </>
}
