export function parseTime12Hour(value) {
  const match = String(value || '').trim().match(/^(0[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i)
  if (!match) return null
  let hour = Number(match[1]) % 12
  if (match[3].toUpperCase() === 'PM') hour += 12
  return `${String(hour).padStart(2, '0')}:${match[2]}`
}

export function formatTime12Hour(value, emptyValue = '—') {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return emptyValue
    return formatParts(value.getHours(), value.getMinutes())
  }

  const raw = String(value || '')
  const match = raw.match(/(\d{1,2}):([0-5]\d)(?:\s*(AM|PM))?/i)
  if (!match) return emptyValue

  let hour = Number(match[1])
  if (match[3]) {
    hour %= 12
    if (match[3].toUpperCase() === 'PM') hour += 12
  }
  if (hour > 23) return emptyValue
  return formatParts(hour, Number(match[2]))
}

function formatParts(hour, minute) {
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const hour12 = hour % 12 || 12
  return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${suffix}`
}
