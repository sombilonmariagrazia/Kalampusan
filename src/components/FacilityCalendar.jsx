import { useState } from 'react'
import FacilityCalendarGrid, { eventKind, isPastDateKey } from './FacilityCalendarGrid'
import FacilityCalendarModal from './FacilityCalendarModal'
import '../styles/FacilityCalendar.css'

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export default function FacilityCalendar({ month, onShiftMonth, onToday, events = [], selectedDate = '', onSelectDate, eventFilter = 'all', label = 'Facility calendar', subtitle = '', actions, legend, children, openOnDateSelect = false, onBlockDate }) {
  const [modalDate, setModalDate] = useState('')
  const visibleEventsForModal = events.filter(event => String(event.date || '').slice(0, 10) === modalDate && (eventFilter === 'all' || eventKind(event) === eventFilter))
  const selectDate = date => {
    if (isPastDateKey(date)) return
    onSelectDate?.(date)
    const dateEvents = events.filter(event => String(event.date || '').slice(0, 10) === date && (eventFilter === 'all' || eventKind(event) === eventFilter))
    setModalDate(dateEvents.length || openOnDateSelect ? date : '')
  }
  const beginBlockDate = date => {
    if (isPastDateKey(date)) return
    const dateHasBooking = events.some(event => String(event.date || '').slice(0, 10) === date && event.blocksDate)
    if (dateHasBooking) return
    setModalDate('')
    onBlockDate?.(date)
  }

  return <section className="facility-calendar-panel" aria-label={label}>
    <header className="facility-calendar-toolbar">
      <div className="facility-calendar-heading">
        <div className="facility-calendar-month-controls">
          <button type="button" aria-label="Previous month" onClick={() => { setModalDate(''); onShiftMonth(-1) }}><i className="fa-solid fa-chevron-left" aria-hidden="true" /></button>
          <h2>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</h2>
          <button type="button" className="facility-calendar-today" onClick={() => { setModalDate(''); onToday() }}>Today</button>
          <button type="button" aria-label="Next month" onClick={() => { setModalDate(''); onShiftMonth(1) }}><i className="fa-solid fa-chevron-right" aria-hidden="true" /></button>
        </div>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="facility-calendar-actions">{actions}</div>}
    </header>
    <FacilityCalendarGrid month={month} events={events} selectedDate={selectedDate} onSelectDate={selectDate} eventFilter={eventFilter} label={label} />
    {legend && <div className="facility-calendar-legend">{legend}</div>}
    {children && <div className="facility-calendar-footer">{children}</div>}
    <FacilityCalendarModal date={modalDate} events={visibleEventsForModal} onClose={() => setModalDate('')} onBlockDate={onBlockDate ? beginBlockDate : undefined} />
  </section>
}

export { dateKey }
