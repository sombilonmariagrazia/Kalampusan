import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import RefreshIconButton from '../../components/RefreshIconButton'
import { formatTime12Hour } from '../../utils/timeFormat'
import '../../styles/OperatorBookingsPage.css'

function Icon({ name }) { return <i className={`fa-solid ${name}`} aria-hidden="true" /> }
function dateLabel(value) {
  if (!value) return 'Date unavailable'
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
function timeLabel(value) {
  return formatTime12Hour(value, '')
}
function localDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
function statusTone(status = '') {
  const value = status.toLowerCase()
  if (value.includes('approved') || value.includes('confirmed') || value.includes('ready') || value.includes('completed')) return 'success'
  if (value.includes('awaiting')) return 'warning'
  if (value.includes('rejected') || value.includes('cancelled')) return 'danger'
  return 'neutral'
}

const previewBookings = [
  { bookingId: 1, bookingTitle: 'College intramurals practice', bookingFor: 'Organization / Department', organizationDepartment: 'PARSERS', purpose: 'Practice before the campus intramurals.', numberOfAttendees: 32, bookingStatus: 'Confirmed', dateSubmitted: '2026-11-28T08:00:00Z', requestedEquipment: [{ equipmentName: 'Volleyball', quantityRequested: 2 }], schedule: { scheduleId: 1, scheduleDate: '2026-12-05', startTime: '14:00', endTime: '16:00', facilityName: 'Kalampusan Gymnasium', capacity: 500 } },
  { bookingId: 2, bookingTitle: 'Faculty sports activity', bookingFor: 'Organization / Department', organizationDepartment: 'Faculty', purpose: 'Faculty wellness activity.', numberOfAttendees: 24, bookingStatus: 'Ready', dateSubmitted: '2026-11-28T09:00:00Z', requestedEquipment: [], schedule: { scheduleId: 2, scheduleDate: '2026-12-06', startTime: '09:00', endTime: '11:00', facilityName: 'Kalampusan Gymnasium', capacity: 500 } },
  { bookingId: 3, bookingTitle: 'Community volleyball event', bookingFor: 'Outsider', purpose: 'Community recreation event.', numberOfAttendees: 40, bookingStatus: 'Confirmed', dateSubmitted: '2026-11-27T09:00:00Z', requestedEquipment: [], schedule: { scheduleId: 3, scheduleDate: '2026-12-07', startTime: '13:00', endTime: '15:00', facilityName: 'Kalampusan Gymnasium', capacity: 500 } },
]

export default function OperatorBookingsPage({ preview = false, searchQuery = '' }) {
  const [bookings, setBookings] = useState(() => preview ? previewBookings : [])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('Upcoming bookings')
  const [selectedId, setSelectedId] = useState(null)

  const loadBookings = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setError('')
    try {
      const result = await apiRequest('/operator/operations/bookings')
      setBookings(Array.isArray(result) ? result : [])
    } catch (problem) {
      setError(problem.message || 'Could not load approved bookings.')
    } finally {
      setLoading(false)
    }
  }, [preview])

  useEffect(() => { loadBookings() }, [loadBookings])

  const selectedBooking = bookings.find(booking => booking.bookingId === selectedId) || null

  useEffect(() => {
    if (!selectedBooking) return undefined
    const closeOnEscape = event => {
      if (event.key === 'Escape') setSelectedId(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedBooking])
  const upcomingCount = bookings.length
  const today = localDateKey()
  const visibleBookings = useMemo(() => bookings.filter(booking => {
    const dates = booking.schedules?.length ? booking.schedules.map(schedule => schedule.scheduleDate) : [booking.schedule?.scheduleDate]
    const matchesFilter = filter === 'All approved' || dates.some(date => date && date >= today)
    const matchesQuery = `${booking.bookingTitle} ${booking.bookingFor} ${booking.organizationDepartment || ''} ${booking.schedule?.facilityName || ''} ${booking.bookingStatus} BK-${String(booking.bookingId).padStart(5, '0')}`.toLowerCase().includes(`${query} ${searchQuery}`.toLowerCase())
    return matchesFilter && matchesQuery
  }), [bookings, filter, query, today])

  return <div className="operator-bookings-page">
    <header className="workspace-page-heading">
      <div><p className="workspace-eyebrow">OPERATIONS</p><h1>Approved bookings</h1><p>Review confirmed schedules. Admin assigns setup and operations work after approval.</p></div>
      <RefreshIconButton label="Refresh bookings" onClick={loadBookings} disabled={preview || loading} />
    </header>
    <div className="operator-booking-summary"><span><strong>{preview ? '3' : loading ? '…' : upcomingCount}</strong> approved bookings</span><span>Assigned tasks appear in Maintenance after Admin assigns them.</span></div>

    {preview && <div className="workspace-preview-notice"><Icon name="fa-flask" /><span><strong>Preview data</strong> — sign in to load live bookings.</span></div>}

    <div className={`operator-booking-layout ${selectedBooking ? 'has-selection' : ''}`}>
      <section className="workspace-panel operator-booking-list-panel">
        <div className="workspace-panel-heading"><div><h2>Approved schedule <span className="workspace-count">{preview ? 3 : loading ? '…' : visibleBookings.length}</span></h2><p>Requester contact details are not shown in this operations view.</p></div>
          <label className="workspace-search"><Icon name="fa-magnifying-glass" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search bookings" /></label>
        </div>
        <div className="operator-booking-filters" aria-label="Filter approved bookings">
          {['Upcoming bookings', 'All approved'].map(option => <button key={option} type="button" className={filter === option ? 'is-active' : ''} onClick={() => setFilter(option)}>{option}</button>)}
        </div>
        {error ? <div className="workspace-empty"><Icon name="fa-circle-exclamation" /><strong>Bookings unavailable</strong><span>{error}</span></div> : loading && !preview ? <div className="workspace-empty"><span className="workspace-spinner" />Loading approved bookings…</div> : visibleBookings.length ? <div className="operator-booking-table-scroll"><table className="workspace-table operator-booking-table"><thead><tr><th>BOOKING</th><th>DATE & FACILITY</th><th>ATTENDEES</th><th>STATUS</th></tr></thead><tbody>{visibleBookings.map(booking => <tr key={booking.bookingId} className={selectedId === booking.bookingId ? 'is-selected' : ''}>
          <td><button className="operator-booking-select" type="button" onClick={() => setSelectedId(booking.bookingId)}><strong title={booking.bookingTitle}>{booking.bookingTitle}</strong><small>{booking.organizationDepartment || booking.bookingFor}</small></button></td>
          <td><span className="operator-booking-date">{dateLabel(booking.schedule?.scheduleDate)}</span><small className="operator-booking-facility">{booking.schedule?.facilityName || 'Facility unavailable'}</small></td>
          <td>{booking.numberOfAttendees}</td>
          <td><span className={`workspace-status status-${statusTone(booking.bookingStatus)}`}><i />{booking.bookingStatus}</span></td>
        </tr>)}</tbody></table></div> : <div className="workspace-empty"><span className="empty-state-icon"><Icon name="fa-calendar-check" /></span><strong>{bookings.length ? 'No matching bookings' : 'No approved bookings yet'}</strong><span>{bookings.length ? 'Change the filter or search terms.' : 'Confirmed bookings will appear here. Check Maintenance for assigned work.'}</span></div>}
      </section>

      {selectedBooking && <div className="operator-booking-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedId(null) }}>
        <aside className="workspace-panel operator-booking-detail" role="dialog" aria-modal="true" aria-labelledby="operator-booking-modal-title">
        <header className="operator-booking-detail-header"><div><p className="workspace-eyebrow">BOOKING #{selectedBooking.bookingId}</p><h2 id="operator-booking-modal-title">{selectedBooking.bookingTitle}</h2></div><button className="workspace-icon-button" type="button" aria-label="Close booking details" onClick={() => setSelectedId(null)}><Icon name="fa-xmark" /></button></header>
        <div className="operator-booking-detail-body">
        <span className={`workspace-status status-${statusTone(selectedBooking.bookingStatus)}`}><i />{selectedBooking.bookingStatus}</span>
        <dl className="operator-booking-facts">
          <div><dt>Booking type</dt><dd>{selectedBooking.bookingFor}{selectedBooking.organizationDepartment ? ` · ${selectedBooking.organizationDepartment}` : ''}</dd></div>
          <div><dt>Purpose</dt><dd>{selectedBooking.purpose}</dd></div>
          <div><dt>Facility</dt><dd>{selectedBooking.schedule?.facilityName || 'Facility unavailable'}</dd></div>
          <div><dt>Schedule</dt><dd>{dateLabel(selectedBooking.schedule?.scheduleDate)} · {timeLabel(selectedBooking.schedule?.startTime)}–{timeLabel(selectedBooking.schedule?.endTime)}</dd></div>
          <div><dt>Attendance</dt><dd>{selectedBooking.numberOfAttendees} / {selectedBooking.schedule?.capacity ?? '—'} capacity</dd></div>
          <div><dt>Facility request notes</dt><dd>{selectedBooking.facilityAndEquipmentNotes || 'No additional facility notes.'}</dd></div>
          <div><dt>Equipment requested</dt><dd>{selectedBooking.requestedEquipment?.length ? selectedBooking.requestedEquipment.map(item => `${item.equipmentName} × ${item.quantityRequested}`).join(', ') : 'None listed'}</dd></div>
        </dl>
        </div>
        </aside>
      </div>}
    </div>
  </div>
}
