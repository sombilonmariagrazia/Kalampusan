import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

const bookingChecklistSuggestions = booking => {
  if (!booking) return []
  const facility = booking.schedule?.facilityName || 'the gym'
  const title = booking.bookingTitle || 'the event'
  const suggestions = [`Review the event setup plan for ${title} at ${facility}.`]
  if (booking.numberOfAttendees) suggestions.push(`Prepare the facility layout for ${booking.numberOfAttendees} expected participants.`)
  suggestions.push('Inspect the event area, entrances, and walkways before setup is complete.')
  for (const item of booking.requestedEquipment || []) suggestions.push(`Prepare ${item.quantityRequested} ${item.equipmentName}${Number(item.quantityRequested) === 1 ? '' : 's'}.`)
  if (booking.facilityAndEquipmentNotes?.trim()) suggestions.push(`Review booking setup notes: ${booking.facilityAndEquipmentNotes.trim()}`)
  suggestions.push('Confirm the facility is clean, safe, and ready before the event begins.')
  return suggestions
}

export default function AdminMaintenancePage({ query = '' }) {
  const [tasks, setTasks] = useState([])
  const [operators, setOperators] = useState([])
  const [categories, setCategories] = useState([])
  const [facilities, setFacilities] = useState([])
  const [bookings, setBookings] = useState([])
  const [form, setForm] = useState({ title: '', description: '', priority: 'Medium', categoryId: '', facilityId: '', assignedToUserId: '', scheduledStartAt: '', scheduledEndAt: '', remarks: '', bookingId: '', checklistText: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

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
      setBookings((Array.isArray(bookingRows) ? bookingRows : []).filter(item => ['Confirmed', 'Ready'].includes(item.bookingStatus)))
    } catch (problem) { setError(problem.message || 'Could not load maintenance records.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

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
  const useBookingChecklist = () => {
    const suggestions = bookingChecklistSuggestions(selectedBooking)
    if (suggestions.length) setForm(current => ({ ...current, checklistText: suggestions.join('\n') }))
  }
  const visible = tasks.filter(task => `${task.maintenanceTitle} ${task.description} ${task.category} ${task.reporter} ${task.assignedTo || ''} ${task.maintenanceStatus}`.toLowerCase().includes(query.toLowerCase()))
  return <div className="admin-maintenance-layout">
    <section className="admin-card admin-maintenance-table-card admin-maintenance-work-card">
      <header className="admin-card-heading"><div><h2>Maintenance work</h2><p>Database records and assignments for the operator team.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading}>Refresh</button></header>
      {loading ? <p className="admin-empty-message">Loading maintenance tasks…</p> : visible.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table"><thead><tr><th>Task</th><th>Category / Facility</th><th>Priority</th><th>Assigned operator</th><th>Checklist</th><th>Status</th><th>Update</th></tr></thead><tbody>{visible.map(task => { const items = task.checklistItems || []; const done = items.filter(item => item.isCompleted).length; return <tr key={task.maintenanceId}><td><strong>{task.maintenanceTitle}</strong><small>{task.description}</small>{task.bookingTitle && <small>Booking: {task.bookingTitle}</small>}</td><td>{task.category}<small>{task.facilityName || 'All facilities'}</small></td><td>{task.priority}</td><td>{task.assignedTo || 'Unassigned'}</td><td>{items.length ? <details className="admin-maintenance-checklist"><summary>{done} / {items.length} complete</summary><ul>{items.map(item => <li key={item.maintenanceChecklistItemId} className={item.isCompleted ? 'is-complete' : ''}>{item.isCompleted ? '✓ ' : ''}{item.itemText}</li>)}</ul></details> : <small>No checklist</small>}</td><td>{task.maintenanceStatus}</td><td><select aria-label={`Update ${task.maintenanceTitle} status`} value={task.maintenanceStatus} onChange={event => updateStatus(task, event.target.value)} disabled={task.maintenanceStatus === 'Completed' || task.maintenanceStatus === 'Cancelled'}><option value="Assigned">Assigned</option><option value="InProgress">In progress</option><option value="Completed">Completed</option><option value="Cancelled">Cancelled</option></select></td></tr> })}</tbody></table></div> : <p className="admin-empty-message">{query ? 'No maintenance records match your search.' : 'No maintenance work has been recorded yet.'}</p>}
    </section>
    <section className="admin-card admin-maintenance-create-card"><header className="admin-card-heading"><div><h2>Create and assign work</h2><p>Assignments are saved to KalampusanDB and appear in Operator maintenance work.</p></div></header>
      {!operators.length && !loading && <p className="admin-empty-message">Create an active Operator account first in Users.</p>}
      <form className="admin-maintenance-task-form" onSubmit={createTask}>
        <label>Task title<input required maxLength="200" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label>Description<textarea required value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows="3" /></label>
        <div className="admin-form-row"><label>Category<select required value={form.categoryId} onChange={e => setForm({ ...form, categoryId: e.target.value })}><option value="">Choose category</option>{categories.map(x => <option key={x.categoryId} value={x.categoryId}>{x.categoryName}</option>)}</select></label><label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}><option>Low</option><option>Medium</option><option>High</option></select></label></div>
        <label>Related confirmed booking<select value={form.bookingId} onChange={e => setForm({ ...form, bookingId: e.target.value })}><option value="">General facility work</option>{bookings.map(item => <option key={item.bookingId} value={item.bookingId}>#{item.bookingId} · {item.bookingTitle}</option>)}</select></label>
        <label>Facility<select value={form.facilityId} onChange={e => setForm({ ...form, facilityId: e.target.value })}><option value="">All facilities / not specified</option>{facilities.map(x => <option key={x.facilityId} value={x.facilityId}>{x.facilityName}</option>)}</select></label>
        <label>Assign operator<select required value={form.assignedToUserId} onChange={e => setForm({ ...form, assignedToUserId: e.target.value })}><option value="">Choose active operator</option>{operators.map(x => <option key={x.userId} value={x.userId}>{x.fullName} · {x.programDepartment}</option>)}</select></label>
        <div className="admin-maintenance-checklist-field"><div className="admin-maintenance-checklist-field-heading"><div><label htmlFor="admin-maintenance-checklist">Operator checklist</label><small>Required · one task per line, up to 30 items. Review all steps before assigning.</small></div>{selectedBooking && <button type="button" className="admin-link-button admin-maintenance-checklist-template" onClick={useBookingChecklist}>Draft steps from this booking</button>}</div><textarea id="admin-maintenance-checklist" required value={form.checklistText} onChange={e => setForm({ ...form, checklistText: e.target.value })} rows="4" maxLength="15000" placeholder={'Example:\nArrange chairs and tables\nTest the sound system\nInspect the gym before opening'} /></div>
        <div className="admin-form-row"><label>Scheduled start<input type="datetime-local" value={form.scheduledStartAt} onChange={e => setForm({ ...form, scheduledStartAt: e.target.value })} /></label><label>Scheduled end<input type="datetime-local" value={form.scheduledEndAt} onChange={e => setForm({ ...form, scheduledEndAt: e.target.value })} /></label></div>
        <label>Assignment note<textarea value={form.remarks} onChange={e => setForm({ ...form, remarks: e.target.value })} rows="2" /></label>
        {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
        <button className="admin-primary-button" type="submit" disabled={saving || loading || !operators.length || !categories.length}>{saving ? 'Saving…' : 'Create and assign task'}</button>
      </form>
    </section>
  </div>
}
