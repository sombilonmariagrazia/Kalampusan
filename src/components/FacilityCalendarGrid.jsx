import '../styles/FacilityCalendarGrid.css'

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function dayKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function isPastDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return date < today
}

export function eventKind(event) {
  if (event.type) return event.type.toLowerCase()
  if (event.color) return event.color.toLowerCase()
  const status = String(event.status || '').toLowerCase()
  if (status.includes('block') || status.includes('maintenance')) return 'blocked'
  if (status.includes('pending') || status.includes('review')) return 'pending'
  return 'booked'
}

export default function FacilityCalendarGrid({ month, events = [], selectedDate = '', onSelectDate, eventFilter = 'all', label = 'Facility calendar' }) {
  const monthStart = new Date(month.getFullYear(), month.getMonth(), 1)
  const gridStart = new Date(monthStart)
  gridStart.setDate(gridStart.getDate() - gridStart.getDay())
  const dayCount = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cellCount = Math.ceil((monthStart.getDay() + dayCount) / 7) * 7
  const dates = Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(gridStart)
    date.setDate(gridStart.getDate() + index)
    return date
  })

  return <div className="facility-calendar-grid-wrap" aria-label={label}>
    <div className="facility-calendar-weekdays" role="row">{weekdays.map(day => <span role="columnheader" key={day}>{day}</span>)}</div>
    <div className="facility-calendar-grid" role="grid" aria-label={month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}>
      {dates.map(date => {
        const key = dayKey(date)
        const isPast = isPastDateKey(key)
        const dayEvents = events.filter(event => String(event.date || '').slice(0, 10) === key && (eventFilter === 'all' || eventKind(event) === eventFilter))
        const className = `facility-calendar-day ${date.getMonth() !== month.getMonth() ? 'is-outside-month' : ''} ${selectedDate === key && !isPast ? 'is-selected' : ''} ${dayEvents.length ? 'has-events' : ''} ${isPast ? 'is-past' : ''}`
        const contents = <><span className="facility-calendar-day-number">{date.getDate()}</span>{dayEvents.slice(0, 2).map((event, index) => <span className={`facility-calendar-event event-${eventKind(event)}`} key={`${event.id || event.title || event.label || 'event'}-${index}`} title={event.detail || event.title || event.label}>{event.title || event.label || 'Gym booking'}</span>)}{dayEvents.length > 2 && <span className="facility-calendar-more">+{dayEvents.length - 2} more</span>}</>
        return onSelectDate
          ? <button type="button" role="gridcell" key={key} className={className} disabled={isPast} onClick={() => onSelectDate(key)} aria-label={`${date.toLocaleDateString()}${isPast ? ', past date' : ''}, ${dayEvents.length} scheduled item${dayEvents.length === 1 ? '' : 's'}`}>{contents}</button>
          : <div role="gridcell" key={key} className={className}>{contents}</div>
      })}
    </div>
  </div>
}
