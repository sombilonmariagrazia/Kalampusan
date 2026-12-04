export default function TimeInput12Hour({ value, onChange, ...props }) {
  return <input
    {...props}
    type="time"
    lang="en-US"
    step="60"
    value={value || ''}
    onChange={event => onChange(event.target.value)}
    title="Choose a time in 12-hour format"
  />
}
