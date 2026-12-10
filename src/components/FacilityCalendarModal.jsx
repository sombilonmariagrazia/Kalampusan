import { useEffect, useRef } from 'react'
import '../styles/FacilityCalendarModal.css'

function eventTone(event) {
  const normalized = String(event.type || event.color || event.status || '').toLowerCase()
  if (normalized.includes('completed') || normalized.includes('closed')) return 'completed'
  if (normalized.includes('block') || normalized.includes('maintenance') || normalized === 'red') return 'blocked'
  if (normalized.includes('pending') || normalized.includes('review') || normalized === 'amber') return 'pending'
  if (normalized.includes('ongoing') || normalized === 'blue') return 'ongoing'
  return 'booked'
}

function eventStatus(event) {
  const value = String(event.status || event.type || event.color || 'Booked')
  const normalized = value.toLowerCase()
  if (eventTone(event) === 'blocked') return 'Blocked / maintenance'
  if (eventTone(event) === 'completed') return 'Completed'
  if (eventTone(event) === 'pending') return 'Pending'
  if (eventTone(event) === 'ongoing') return 'Ongoing'
  if (normalized === 'approved' || normalized === 'confirmed' || normalized === 'ready') return 'Approved'
  if (normalized === 'green' || normalized === 'booked') return 'Booked'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export default function FacilityCalendarModal({ date, events = [], onClose, onBlockDate }) {
  const closeButtonRef = useRef(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const headingId = 'facility-calendar-modal-title'

  useEffect(() => {
    if (!date) return undefined
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeButtonRef.current?.focus()
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current?.()
        return
      }
      if (event.key !== 'Tab') return
      const dialog = closeButtonRef.current?.closest('[role="dialog"]')
      const focusable = dialog?.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
      previousFocus?.focus?.()
    }
  }, [date])

  if (!date) return null
  const hasBookingConflict = events.some(event => event.blocksDate)
  const hasExistingBlock = events.some(event => eventTone(event) === 'blocked')
  const dateLabel = new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

  return <div className="facility-calendar-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="facility-calendar-modal" role="dialog" aria-modal="true" aria-labelledby={headingId}>
      <header>
        <div><small>GYM SCHEDULE</small><h2 id={headingId}>{dateLabel}</h2><p>{events.length} scheduled item{events.length === 1 ? '' : 's'}</p></div>
        <button ref={closeButtonRef} type="button" aria-label="Close schedule details" onClick={onClose}>Close</button>
      </header>
      <div className="facility-calendar-modal-content">
        {!events.length && <div className="facility-calendar-modal-empty"><span className="empty-state-icon"><i className="fa-solid fa-calendar-xmark" aria-hidden="true" /></span><span>No bookings or blocks are scheduled for this date.</span></div>}
        {onBlockDate && hasBookingConflict && <p className="facility-calendar-modal-block-unavailable" role="status">Blocking is unavailable because a booking is already scheduled for this date.</p>}
        {events.map((event, index) => <article className="facility-calendar-modal-event" key={event.id || `${event.title || event.label || 'event'}-${index}`}>
          <span className={`facility-calendar-modal-mark is-${eventTone(event)}`} />
          <div className="facility-calendar-modal-event-copy">
            <div><strong>{event.title || event.label || 'Gym booking'}</strong><span className={`is-${eventTone(event)}`}>{eventStatus(event)}</span></div>
            {(event.time || event.startTime || event.endTime) && <small>{event.time || `${event.startTime || ''}${event.endTime ? `–${event.endTime}` : ''}`}</small>}
            {event.detail && <p>{event.detail}</p>}
          </div>
        </article>)}
      </div>
      {onBlockDate && !hasBookingConflict && <footer><button type="button" className="facility-calendar-modal-block-button" onClick={() => onBlockDate(date)}>{hasExistingBlock ? 'Add another block' : 'Block this date'}</button></footer>}
    </section>
  </div>
}
