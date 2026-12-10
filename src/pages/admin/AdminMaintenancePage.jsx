import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import AdminSectionNav from '../../components/AdminSectionNav'
import RefreshIconButton from '../../components/RefreshIconButton'
import { formatTime12Hour } from '../../utils/timeFormat'

const bookingChecklistSuggestions = booking => {
  if (!booking) return []
  const facility = booking.schedule?.facilityName || 'the gym'
  const title = booking.bookingTitle || 'the event'
  const suggestions = [`Review the event setup plan for ${title} at ${facility}.`]
  if (booking.numberOfAttendees) suggestions.push(`Prepare the facility layout for ${booking.numberOfAttendees} expected participants.`)
  suggestions.push('Inspect the event area, entrances, and walkways before setup is complete.')
  for (const item of booking.requestedEquipment || booking.equipment || []) suggestions.push(`Prepare ${item.quantityRequested} ${item.equipmentName}${Number(item.quantityRequested) === 1 ? '' : 's'}.`)
  if (booking.facilityAndEquipmentNotes?.trim()) suggestions.push(`Review booking setup notes: ${booking.facilityAndEquipmentNotes.trim()}`)
  suggestions.push('Confirm the facility is clean, safe, and ready before the event begins.')
  return suggestions
}

function eventSchedulesFor(booking) {
  const schedules = booking?.schedules?.length ? booking.schedules : booking?.schedule ? [booking.schedule] : []
  return schedules.filter(schedule => schedule.rangePurpose !== 'Setup')
}

function localDateTimeValue(date, time) {
  if (!date || !time) return ''
  return `${String(date).slice(0, 10)}T${String(time).slice(0, 5)}`
}

function bookingPreparationDetails(booking, schedules) {
  const equipment = booking.equipment || booking.requestedEquipment || []
  const scheduleLines = schedules.map(schedule => {
    const date = schedule.scheduleDate ? new Date(`${String(schedule.scheduleDate).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Date not set'
    return `${date}, ${formatTime12Hour(schedule.startTime, '')}–${formatTime12Hour(schedule.endTime, '')}${schedule.facilityName ? ` · ${schedule.facilityName}` : ''}`
  })
  return [
    `Event: ${booking.bookingTitle || 'Booking'}`,
    booking.purpose ? `Purpose: ${booking.purpose}` : '',
    booking.numberOfAttendees ? `Expected participants: ${booking.numberOfAttendees}` : '',
    scheduleLines.length ? `Schedule: ${scheduleLines.join('; ')}` : '',
    equipment.length ? `Requested equipment: ${equipment.map(item => `${item.equipmentName} (${item.quantityRequested})`).join(', ')}` : '',
  ].filter(Boolean).join('\n')
}

export default function AdminMaintenancePage({ query = '', bookingId = null }) {
  const [tasks, setTasks] = useState([])
  const [operators, setOperators] = useState([])
  const [categories, setCategories] = useState([])
  const [facilities, setFacilities] = useState([])
  const [bookings, setBookings] = useState([])
  const [allBookings, setAllBookings] = useState([])
  const prefilledBookingId = useRef(null)
  const [form, setForm] = useState({ title: '', description: '', priority: 'Medium', categoryId: '', facilityId: '', assignedToUserId: '', scheduledStartAt: '', scheduledEndAt: '', remarks: '', bookingId: '', checklistText: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedTask, setSelectedTask] = useState(null)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [taskRows, userRows, categoryRows, facilityRows, bookingRows] = await Promise.all([
        apiRequest('/admin/maintenance'), apiRequest('/admin/users'), apiRequest('/admin/maintenance-categories'), apiRequest('/operator/facilities'), apiRequest('/operator/bookings'),
      ])
      setTasks(Array.isArray(taskRows) ? taskRows : [])
      setOperators((Array.isArray(userRows) ? userRows : []).filter(user => user.role === 'Operator' && user.accountStatus === 'Active'))
      setCategories(Array.isArray(categoryRows) ? categoryRows : [])
      setFacilities(Array.isArray(facilityRows) ? facilityRows : [])
      const loadedBookings = Array.isArray(bookingRows) ? bookingRows : []
      setAllBookings(loadedBookings)
      setBookings(loadedBookings.filter(item => ['Confirmed', 'Ready'].includes(item.bookingStatus)))
    } catch (problem) { setError(problem.message || 'Could not load maintenance records.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!selectedTask) return undefined
    const closeOnEscape = event => { if (event.key === 'Escape') setSelectedTask(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedTask])
  useEffect(() => {
    if (!bookingId) return
    const matchingBooking = allBookings.find(item => String(item.bookingId) === String(bookingId))
    if (!matchingBooking || prefilledBookingId.current === String(bookingId)) return
    prefilledBookingId.current = String(bookingId)
    const eligibleBooking = bookings.find(item => String(item.bookingId) === String(bookingId))
    const schedules = eventSchedulesFor(matchingBooking)
    const firstSchedule = schedules[0]
    setForm(current => ({
      ...current,
      title: `Prepare ${matchingBooking.bookingTitle || 'approved booking'}`.slice(0, 200),
      description: bookingPreparationDetails(matchingBooking, schedules),
      bookingId: eligibleBooking ? String(eligibleBooking.bookingId) : '',
      facilityId: firstSchedule?.facilityId && facilities.some(facility => String(facility.facilityId) === String(firstSchedule.facilityId)) ? String(firstSchedule.facilityId) : '',
      scheduledStartAt: localDateTimeValue(firstSchedule?.scheduleDate, firstSchedule?.startTime),
      scheduledEndAt: localDateTimeValue(firstSchedule?.scheduleDate, firstSchedule?.endTime),
      checklistText: bookingChecklistSuggestions(matchingBooking).join('\n'),
      remarks: `Event preparation for booking #${matchingBooking.bookingId}.`,
    }))
  }, [bookingId, allBookings, bookings, facilities])
  useEffect(() => {
    if (!bookingId) return
    const eligibleBooking = bookings.find(item => String(item.bookingId) === String(bookingId))
    if (eligibleBooking) setForm(current => current.bookingId === String(eligibleBooking.bookingId) ? current : { ...current, bookingId: String(eligibleBooking.bookingId) })
  }, [bookingId, bookings])

  const createTask = async event => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest('/admin/maintenance', { method: 'POST', body: {
        ...form, categoryId: Number(form.categoryId), facilityId: form.facilityId ? Number(form.facilityId) : null,
        assignedToUserId: Number(form.assignedToUserId), scheduledStartAt: form.scheduledStartAt || null, scheduledEndAt: form.scheduledEndAt || null, bookingId: form.bookingId ? Number(form.bookingId) : null,
        checklistItems: form.checklistText.split(/\r?\n/).map(item => item.trim()).filter(Boolean),
      } })
      setNotice('Task created and assigned to the selected operator.')
      setForm({ title: '', description: '', priority: 'Medium', categoryId: '', facilityId: '', assignedToUserId: '', scheduledStartAt: '', scheduledEndAt: '', remarks: '', bookingId: '', checklistText: '' })
      await load()
    } catch (problem) { setError(problem.message || 'Could not create the maintenance task.') }
    finally { setSaving(false) }
  }

  const updateStatus = async (task, status) => {
    setError(''); setNotice('')
    try {
      await apiRequest(`/admin/maintenance/${task.maintenanceId}/status`, { method: 'PUT', body: { status } })
      setNotice(`“${task.maintenanceTitle}” updated to ${status}.`); await load()
    } catch (problem) { setError(problem.message || 'Could not update the task status.') }
  }
  const selectedBooking = bookings.find(item => String(item.bookingId) === form.bookingId)
  const linkedBookingContext = bookingId ? allBookings.find(item => String(item.bookingId) === String(bookingId)) : null
  const linkedBookingReady = !bookingId || bookings.some(item => String(item.bookingId) === String(bookingId))
  const useBookingChecklist = () => {
    const suggestions = bookingChecklistSuggestions(selectedBooking)
    if (suggestions.length) setForm(current => ({ ...current, checklistText: suggestions.join('\n') }))
  }
  const visible = tasks.filter(task => `${task.maintenanceTitle} ${task.description} ${task.category} ${task.reporter} ${task.assignedTo || ''} ${task.maintenanceStatus}`.toLowerCase().includes(query.toLowerCase()))
  return <div className="admin-maintenance-page">
    <AdminSectionNav label="Maintenance reports sections" items={[{ id: 'admin-maintenance-create', label: 'Create and assign' }, { id: 'admin-maintenance-work', label: 'Maintenance work' }]} />
    <div className="admin-maintenance-layout">
    <section className="admin-card admin-maintenance-table-card admin-maintenance-work-card" id="admin-maintenance-work">
      <header className="admin-card-heading"><div><h2>Maintenance work</h2><p>Database records and assignments for the operator team.</p></div><RefreshIconButton label="Refresh maintenance work" onClick={load} disabled={loading} /></header>
      {loading ? <p className="admin-empty-message">Loading maintenance tasks…</p> : visible.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table"><thead><tr><th>Task</th><th>Category / facility</th><th>Priority</th><th>Assigned operator</th><th>Update status</th><th>View task</th></tr></thead><tbody>{visible.map(task => {
        return <tr key={task.maintenanceId}>
          <td className="admin-maintenance-task-cell">
            <strong>{task.maintenanceTitle}</strong>
            {task.bookingTitle && <small className="admin-maintenance-booking-link">Booking · {task.bookingTitle}</small>}
          </td>
          <td>{task.category}<small>{task.facilityName || 'All facilities'}</small></td>
          <td>{['High', 'Medium'].includes(task.priority) ? <span className={`priority-badge priority-${task.priority.toLowerCase()}`}>{task.priority}</span> : task.priority}</td>
          <td>{task.assignedTo || 'Unassigned'}</td>
          <td><select aria-label={`Update ${task.maintenanceTitle} status`} value={task.maintenanceStatus} onChange={event => updateStatus(task, event.target.value)} disabled={task.maintenanceStatus === 'Completed' || task.maintenanceStatus === 'Cancelled'}><option value="Assigned">Assigned</option><option value="InProgress">In progress</option><option value="Completed">Completed</option><option value="Cancelled">Cancelled</option></select></td>
          <td><button type="button" className="admin-maintenance-view-task" onClick={() => setSelectedTask(task)}>View task</button></td>
        </tr>
      })}</tbody></table></div> : <p className="admin-empty-message is-empty-state">{query ? 'No maintenance records match your search.' : 'No maintenance work has been recorded yet.'}</p>}
    </section>
    <section className="admin-card admin-maintenance-create-card" id="admin-maintenance-create"><header className="admin-card-heading"><div><h2>Create and assign work</h2><p>Assignments are saved to KalampusanDB and appear in Operator maintenance work.</p></div></header>
      {!operators.length && !loading && <p className="admin-empty-message is-empty-state">Create an active Operator account first in Users.</p>}
      <form className="admin-maintenance-task-form" onSubmit={createTask}>
        <label className="admin-maintenance-full-row">Task title<input required maxLength="200" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label className="admin-maintenance-full-row admin-maintenance-description">Description<textarea required value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows="3" /></label>
        <div className="admin-form-row"><label>Category<select required value={form.categoryId} onChange={e => setForm({ ...form, categoryId: e.target.value })}><option value="">Choose category</option>{categories.map(x => <option key={x.categoryId} value={x.categoryId}>{x.categoryName}</option>)}</select></label><label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}><option>Low</option><option>Medium</option><option>High</option></select></label></div>
        <label className="admin-maintenance-full-row">Related confirmed booking<select value={form.bookingId} onChange={e => setForm({ ...form, bookingId: e.target.value })}><option value="">General facility work</option>{bookings.map(item => <option key={item.bookingId} value={item.bookingId}>#{item.bookingId} · {item.bookingTitle}</option>)}</select></label>
        {linkedBookingContext && !loading && !linkedBookingReady && <p className="admin-empty-message" role="status">Booking #{linkedBookingContext.bookingId} is {linkedBookingContext.bookingStatus}. Event details are filled in, but operator assignment is enabled after the booking is confirmed.</p>}
        <label>Facility<select value={form.facilityId} onChange={e => setForm({ ...form, facilityId: e.target.value })}><option value="">All facilities / not specified</option>{facilities.map(x => <option key={x.facilityId} value={x.facilityId}>{x.facilityName}</option>)}</select></label>
        <label>Assign operator<select required value={form.assignedToUserId} onChange={e => setForm({ ...form, assignedToUserId: e.target.value })}><option value="">Choose active operator</option>{operators.map(x => <option key={x.userId} value={x.userId}>{x.fullName} · {x.programDepartment}</option>)}</select></label>
        <div className="admin-maintenance-checklist-field"><div className="admin-maintenance-checklist-field-heading"><div><label htmlFor="admin-maintenance-checklist">Operator checklist</label><small>Required · one task per line, up to 30 items. Review all steps before assigning.</small></div>{selectedBooking && <button type="button" className="admin-link-button admin-maintenance-checklist-template" onClick={useBookingChecklist}>Draft steps from this booking</button>}</div><textarea id="admin-maintenance-checklist" required value={form.checklistText} onChange={e => setForm({ ...form, checklistText: e.target.value })} rows="4" maxLength="15000" placeholder={'Example:\nArrange chairs and tables\nTest the sound system\nInspect the gym before opening'} /></div>
        <div className="admin-form-row"><label>Scheduled start<input type="datetime-local" value={form.scheduledStartAt} onChange={e => setForm({ ...form, scheduledStartAt: e.target.value })} /></label><label>Scheduled end<input type="datetime-local" value={form.scheduledEndAt} onChange={e => setForm({ ...form, scheduledEndAt: e.target.value })} /></label></div>
        <label className="admin-maintenance-full-row admin-maintenance-assignment-note">Assignment note<textarea value={form.remarks} onChange={e => setForm({ ...form, remarks: e.target.value })} rows="2" /></label>
        {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
        <button className="admin-primary-button" type="submit" disabled={saving || loading || !operators.length || !categories.length || !linkedBookingReady}>{saving ? 'Saving…' : 'Assign Task'}</button>
      </form>
    </section>
    </div>
    {selectedTask && <div className="admin-maintenance-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedTask(null) }}>
      <section className="admin-maintenance-task-modal" role="dialog" aria-modal="true" aria-labelledby="admin-maintenance-modal-title">
        <header className="admin-maintenance-task-modal-header"><div><span className="admin-maintenance-modal-eyebrow">Maintenance task</span><h2 id="admin-maintenance-modal-title">{selectedTask.maintenanceTitle}</h2></div><button type="button" aria-label="Close task details" onClick={() => setSelectedTask(null)}>×</button></header>
        <div className="admin-maintenance-task-modal-body">
          <div className="admin-maintenance-task-modal-meta">
            <div><span>Category</span><strong>{selectedTask.category || '—'}</strong></div>
            <div><span>Facility</span><strong>{selectedTask.facilityName || 'All facilities'}</strong></div>
            <div><span>Priority</span><strong>{selectedTask.priority || '—'}</strong></div>
            <div><span>Assigned operator</span><strong>{selectedTask.assignedTo || 'Unassigned'}</strong></div>
            {selectedTask.bookingTitle && <div><span>Related booking</span><strong>{selectedTask.bookingTitle}</strong></div>}
            {(selectedTask.scheduledStartAt || selectedTask.scheduledEndAt) && <div><span>Scheduled</span><strong>{selectedTask.scheduledStartAt ? new Date(selectedTask.scheduledStartAt).toLocaleString() : '—'}{selectedTask.scheduledEndAt ? ` – ${new Date(selectedTask.scheduledEndAt).toLocaleString()}` : ''}</strong></div>}
          </div>
          <section className="admin-maintenance-modal-section"><h3>Task details</h3><p className="admin-maintenance-modal-description">{selectedTask.description?.trim() || 'No task description provided.'}</p></section>
          <section className="admin-maintenance-modal-section"><div className="admin-maintenance-modal-checklist-heading"><h3>Operator checklist</h3><span>{(selectedTask.checklistItems || []).filter(item => item.isCompleted).length} of {(selectedTask.checklistItems || []).length} complete</span></div>
            {(selectedTask.checklistItems || []).length ? <ul className="admin-maintenance-modal-checklist">{selectedTask.checklistItems.map(item => <li key={item.maintenanceChecklistItemId} className={item.isCompleted ? 'is-complete' : ''}><span aria-hidden="true">{item.isCompleted ? '✓' : '○'}</span>{item.itemText}</li>)}</ul> : <p className="admin-maintenance-modal-description">No checklist was added to this task.</p>}
          </section>
          {selectedTask.remarks && <section className="admin-maintenance-modal-section"><h3>Assignment note</h3><p className="admin-maintenance-modal-description">{selectedTask.remarks}</p></section>}
        </div>
        <footer className="admin-maintenance-task-modal-footer"><button type="button" className="admin-primary-button" onClick={() => setSelectedTask(null)}>Close</button></footer>
      </section>
    </div>}
  </div>
}
