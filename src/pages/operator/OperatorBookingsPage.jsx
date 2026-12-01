import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import '../../styles/OperatorBookingsPage.css'

function Icon({ name }) { return <i className={`fa-solid ${name}`} aria-hidden="true" /> }
function dateLabel(value) {
  if (!value) return 'Date unavailable'
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
function timeLabel(value) {
  if (!value) return ''
  const [hour, minute] = value.slice(0, 5).split(':').map(Number)
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}
function statusTone(status = '') {
  const value = status.toLowerCase()
  if (value.includes('approved') || value.includes('completed')) return 'success'
  if (value.includes('submitted') || value.includes('review') || value.includes('correction')) return 'warning'
  if (value.includes('rejected') || value.includes('cancelled')) return 'danger'
  return 'neutral'
}

const previewBookings = [
  { bookingId: 1, bookingTitle: 'College intramurals practice', bookingFor: 'Organization / Department', organizationDepartment: 'PARSERS', purpose: 'Practice before the campus intramurals.', numberOfAttendees: 32, bookingStatus: 'Submitted', dateSubmitted: '2026-11-28T08:00:00Z', facilityAndEquipmentNotes: 'Facility options: Scoreboard, sound system. Volleyball: 2', requestedEquipment: [{ equipmentName: 'Volleyball', quantityRequested: 2 }], schedule: { scheduleId: 1, scheduleDate: '2026-12-03', startTime: '14:00', endTime: '16:00', facilityName: 'Kalampusan Gymnasium', capacity: 500 } },
  { bookingId: 2, bookingTitle: 'Faculty sports activity', bookingFor: 'Organization / Department', organizationDepartment: 'Faculty', purpose: 'Faculty wellness activity.', numberOfAttendees: 24, bookingStatus: 'UnderReview', dateSubmitted: '2026-11-28T09:00:00Z', facilityAndEquipmentNotes: 'No inventory equipment requested.', requestedEquipment: [], schedule: { scheduleId: 2, scheduleDate: '2026-12-04', startTime: '09:00', endTime: '11:00', facilityName: 'Kalampusan Gymnasium', capacity: 500 } },
  { bookingId: 3, bookingTitle: 'Community volleyball event', bookingFor: 'Outsider', purpose: 'Community recreation event.', numberOfAttendees: 40, bookingStatus: 'NeedsCorrection', dateSubmitted: '2026-11-27T09:00:00Z', facilityAndEquipmentNotes: 'Facility options: Net and posts.', requestedEquipment: [], schedule: { scheduleId: 3, scheduleDate: '2026-12-05', startTime: '13:00', endTime: '15:00', facilityName: 'Kalampusan Gymnasium', capacity: 500 } },
]

export default function OperatorBookingsPage({ preview = false }) {
  const [bookings, setBookings] = useState(() => preview ? previewBookings : [])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('Open requests')
  const [selectedId, setSelectedId] = useState(null)
  const [notes, setNotes] = useState([])
  const [note, setNote] = useState('')
  const [notesLoading, setNotesLoading] = useState(false)
  const [savingNote, setSavingNote] = useState(false)
  const [notice, setNotice] = useState('')

  const loadBookings = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setError('')
    try {
      const result = await apiRequest('/operator/operations/bookings')
      setBookings(Array.isArray(result) ? result : [])
    } catch (problem) {
      setError(problem.message || 'Could not load booking requests.')
    } finally {
      setLoading(false)
    }
  }, [preview])

  useEffect(() => { loadBookings() }, [loadBookings])

  const selectedBooking = bookings.find(booking => booking.bookingId === selectedId) || null
  const openCount = bookings.filter(booking => ['Submitted', 'UnderReview', 'NeedsCorrection'].includes(booking.bookingStatus)).length
  const visibleBookings = useMemo(() => bookings.filter(booking => {
    const active = ['Submitted', 'UnderReview', 'NeedsCorrection'].includes(booking.bookingStatus)
    const matchesFilter = filter === 'All requests' || (filter === 'Open requests' ? active : booking.bookingStatus === filter)
    const matchesQuery = `${booking.bookingTitle} ${booking.bookingFor} ${booking.organizationDepartment || ''} ${booking.schedule?.facilityName || ''} ${booking.bookingStatus}`.toLowerCase().includes(query.toLowerCase())
    return matchesFilter && matchesQuery
  }), [bookings, filter, query])

  useEffect(() => {
    if (preview || selectedId == null) { setNotes([]); return }
    let current = true
    setNotesLoading(true)
    apiRequest(`/operator/operations/bookings/${selectedId}/notes`)
      .then(result => { if (current) setNotes(Array.isArray(result) ? result : []) })
      .catch(problem => { if (current) setNotice(problem.message || 'Could not load operations notes.') })
      .finally(() => { if (current) setNotesLoading(false) })
    return () => { current = false }
  }, [preview, selectedId])

  const addNote = async event => {
    event.preventDefault()
    if (!selectedBooking || note.trim().length < 5 || savingNote) return
    setSavingNote(true)
    setNotice('')
    try {
      await apiRequest(`/operator/operations/bookings/${selectedBooking.bookingId}/notes`, { method: 'POST', body: { note: note.trim() } })
      setNote('')
      setNotice('Feasibility note sent to the Admin review record.')
      const result = await apiRequest(`/operator/operations/bookings/${selectedBooking.bookingId}/notes`)
      setNotes(Array.isArray(result) ? result : [])
    } catch (problem) {
      setNotice(problem.message || 'Could not save this note.')
    } finally {
      setSavingNote(false)
    }
  }

  return <div className="operator-bookings-page">
    <header className="workspace-page-heading">
      <div><p className="workspace-eyebrow">OPERATIONS</p><h1>Booking requests</h1><p>Check facility readiness and send feasibility notes to the Admin for a final decision.</p></div>
      <button className="workspace-secondary-button" type="button" onClick={loadBookings} disabled={preview || loading}><Icon name="fa-arrows-rotate" /> Refresh</button>
    </header>
    <div className="operator-booking-summary"><span><strong>{preview ? '3' : loading ? '…' : openCount}</strong> open requests</span><span>Operators provide operational notes; Admins make the final booking decision.</span></div>

    {preview && <div className="workspace-preview-notice"><Icon name="fa-flask" /><span><strong>Preview data</strong> — sign in to load live booking requests.</span></div>}
    {notice && <p className="operator-booking-notice" role="status">{notice}</p>}

    <div className={`operator-booking-layout ${selectedBooking ? 'has-selection' : ''}`}>
      <section className="workspace-panel operator-booking-list-panel">
        <div className="workspace-panel-heading"><div><h2>Operations queue <span className="workspace-count">{preview ? 3 : loading ? '…' : visibleBookings.length}</span></h2><p>Requester contact details are not shown in this operations view.</p></div>
          <label className="workspace-search"><Icon name="fa-magnifying-glass" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search requests" /></label>
        </div>
        <div className="operator-booking-filters" aria-label="Filter booking requests">
          {['Open requests', 'All requests'].map(option => <button key={option} type="button" className={filter === option ? 'is-active' : ''} onClick={() => setFilter(option)}>{option}{option === 'Open requests' && !preview && !loading ? <span>{openCount}</span> : null}</button>)}
        </div>
        {error ? <div className="workspace-empty"><Icon name="fa-circle-exclamation" /><strong>Requests unavailable</strong><span>{error}</span></div> : loading && !preview ? <div className="workspace-empty"><span className="workspace-spinner" />Loading booking requests…</div> : visibleBookings.length ? <div className="operator-booking-table-scroll"><table className="workspace-table operator-booking-table"><thead><tr><th>REQUEST</th><th>DATE & FACILITY</th><th>ATTENDEES</th><th>STATUS</th></tr></thead><tbody>{visibleBookings.map(booking => <tr key={booking.bookingId} className={selectedId === booking.bookingId ? 'is-selected' : ''}>
          <td><button className="operator-booking-select" type="button" onClick={() => { setSelectedId(booking.bookingId); setNotice('') }}><strong title={booking.bookingTitle}>{booking.bookingTitle}</strong><small>{booking.organizationDepartment || booking.bookingFor}</small></button></td>
          <td><span className="operator-booking-date">{dateLabel(booking.schedule?.scheduleDate)}</span><small className="operator-booking-facility">{booking.schedule?.facilityName || 'Facility unavailable'}</small></td>
          <td>{booking.numberOfAttendees}</td>
          <td><span className={`workspace-status status-${statusTone(booking.bookingStatus)}`}><i />{booking.bookingStatus}</span></td>
        </tr>)}</tbody></table></div> : <div className="workspace-empty"><span className="empty-state-icon"><Icon name="fa-calendar-check" /></span><strong>{bookings.length ? 'No matching requests' : 'No booking requests yet'}</strong><span>{bookings.length ? 'Change the filter or search terms.' : 'New requests will appear here after they are submitted.'}</span></div>}
      </section>

      {selectedBooking && <aside className="workspace-panel operator-booking-detail" aria-label="Booking request details">
        <header className="operator-booking-detail-header"><div><p className="workspace-eyebrow">REQUEST #{selectedBooking.bookingId}</p><h2>{selectedBooking.bookingTitle}</h2></div><button className="workspace-icon-button" type="button" aria-label="Close request details" onClick={() => setSelectedId(null)}><Icon name="fa-xmark" /></button></header>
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

        <section className="operator-feasibility-notes"><div><h3>Feasibility notes</h3><p>These notes are for staff review and do not approve the request.</p></div>
          {notesLoading ? <p className="operator-notes-empty">Loading notes…</p> : notes.length ? <ul>{notes.map((item, index) => <li key={`${item.changedAt}-${index}`}><p>{item.note}</p><small>{item.author || 'Operations'} · {new Date(item.changedAt).toLocaleString()}</small></li>)}</ul> : <p className="operator-notes-empty">No operations notes yet.</p>}
          {!preview && ['Submitted', 'UnderReview'].includes(selectedBooking.bookingStatus) && <form onSubmit={addNote}><label htmlFor="operator-feasibility-note">Add a readiness or feasibility note</label><textarea id="operator-feasibility-note" value={note} onChange={event => setNote(event.target.value)} minLength={5} maxLength={450} placeholder="For example: facility is available; requested equipment is in stock." required /><div><small>{note.length}/450</small><button className="workspace-primary-button" type="submit" disabled={savingNote || note.trim().length < 5}>{savingNote ? 'Sending…' : 'Send note'}</button></div></form>}
        </section>
      </aside>}
    </div>
  </div>
}
