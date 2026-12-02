import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

export default function AdminMaintenancePage({ query = '' }) {
  const [tasks, setTasks] = useState([])
  const [feedback, setFeedback] = useState([])
  const [operators, setOperators] = useState([])
  const [categories, setCategories] = useState([])
  const [facilities, setFacilities] = useState([])
  const [bookings, setBookings] = useState([])
  const [form, setForm] = useState({ title: '', description: '', priority: 'Medium', categoryId: '', facilityId: '', assignedToUserId: '', scheduledStartAt: '', scheduledEndAt: '', remarks: '', bookingId: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [taskRows, userRows, categoryRows, facilityRows, feedbackRows, bookingRows] = await Promise.all([
        apiRequest('/admin/maintenance'), apiRequest('/admin/users'), apiRequest('/admin/maintenance-categories'), apiRequest('/operator/facilities'), apiRequest('/admin/feedback'), apiRequest('/operator/bookings'),
      ])
      setTasks(Array.isArray(taskRows) ? taskRows : [])
      setOperators((Array.isArray(userRows) ? userRows : []).filter(user => user.role === 'Operator' && user.accountStatus === 'Active'))
      setCategories(Array.isArray(categoryRows) ? categoryRows : [])
      setFacilities(Array.isArray(facilityRows) ? facilityRows : [])
      setFeedback(Array.isArray(feedbackRows) ? feedbackRows : [])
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
      } })
      setNotice('Task created and assigned to the selected operator.')
      setForm({ title: '', description: '', priority: 'Medium', categoryId: '', facilityId: '', assignedToUserId: '', scheduledStartAt: '', scheduledEndAt: '', remarks: '', bookingId: '' })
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
  const respondToFeedback = async (item, response) => {
    setError(''); setNotice('')
    try { await apiRequest(`/admin/feedback/${item.feedbackId}/response`, { method: 'PUT', body: { response, status: 'Reviewed' } }); setNotice('Feedback response saved.'); await load() }
    catch (problem) { setError(problem.message || 'Could not save feedback response.') }
  }

  const visible = tasks.filter(task => `${task.maintenanceTitle} ${task.description} ${task.category} ${task.reporter} ${task.assignedTo || ''} ${task.maintenanceStatus}`.toLowerCase().includes(query.toLowerCase()))
  const visibleFeedback = feedback.filter(item => `${item.userName} ${item.bookingTitle} ${item.feedbackType} ${item.message} ${item.feedbackStatus}`.toLowerCase().includes(query.toLowerCase()))
  return <div className="admin-maintenance-layout">
    <section className="admin-card admin-maintenance-table-card">
      <header className="admin-card-heading"><div><h2>Maintenance work</h2><p>Database records and assignments for the operator team.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading}>Refresh</button></header>
      {loading ? <p className="admin-empty-message">Loading maintenance tasks…</p> : visible.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table"><thead><tr><th>Task</th><th>Category / Facility</th><th>Priority</th><th>Assigned operator</th><th>Status</th><th>Update</th></tr></thead><tbody>{visible.map(task => <tr key={task.maintenanceId}><td><strong>{task.maintenanceTitle}</strong><small>{task.description}</small>{task.bookingTitle && <small>Booking: {task.bookingTitle}</small>}</td><td>{task.category}<small>{task.facilityName || 'All facilities'}</small></td><td>{task.priority}</td><td>{task.assignedTo || 'Unassigned'}</td><td>{task.maintenanceStatus}</td><td><select aria-label={`Update ${task.maintenanceTitle} status`} value={task.maintenanceStatus} onChange={event => updateStatus(task, event.target.value)} disabled={task.maintenanceStatus === 'Completed' || task.maintenanceStatus === 'Cancelled'}><option value="Assigned">Assigned</option><option value="InProgress">In progress</option><option value="Completed">Completed</option><option value="Cancelled">Cancelled</option></select></td></tr>)}</tbody></table></div> : <p className="admin-empty-message">{query ? 'No maintenance records match your search.' : 'No maintenance work has been recorded yet.'}</p>}
    </section>
    <section className="admin-card"><header className="admin-card-heading"><div><h2>Create and assign work</h2><p>Assignments are saved to KalampusanDB and appear in Operator maintenance work.</p></div></header>
      {!operators.length && !loading && <p className="admin-empty-message">Create an active Operator account first in Users.</p>}
      <form className="admin-maintenance-task-form" onSubmit={createTask}>
        <label>Task title<input required maxLength="200" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
        <label>Description<textarea required value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} rows="3" /></label>
        <div className="admin-form-row"><label>Category<select required value={form.categoryId} onChange={e => setForm({ ...form, categoryId: e.target.value })}><option value="">Choose category</option>{categories.map(x => <option key={x.categoryId} value={x.categoryId}>{x.categoryName}</option>)}</select></label><label>Priority<select value={form.priority} onChange={e => setForm({ ...form, priority: e.target.value })}><option>Low</option><option>Medium</option><option>High</option></select></label></div>
        <label>Related confirmed booking<select value={form.bookingId} onChange={e => setForm({ ...form, bookingId: e.target.value })}><option value="">General facility work</option>{bookings.map(item => <option key={item.bookingId} value={item.bookingId}>#{item.bookingId} · {item.bookingTitle}</option>)}</select></label>
        <label>Facility<select value={form.facilityId} onChange={e => setForm({ ...form, facilityId: e.target.value })}><option value="">All facilities / not specified</option>{facilities.map(x => <option key={x.facilityId} value={x.facilityId}>{x.facilityName}</option>)}</select></label>
        <label>Assign operator<select required value={form.assignedToUserId} onChange={e => setForm({ ...form, assignedToUserId: e.target.value })}><option value="">Choose active operator</option>{operators.map(x => <option key={x.userId} value={x.userId}>{x.fullName} · {x.programDepartment}</option>)}</select></label>
        <div className="admin-form-row"><label>Scheduled start<input type="datetime-local" value={form.scheduledStartAt} onChange={e => setForm({ ...form, scheduledStartAt: e.target.value })} /></label><label>Scheduled end<input type="datetime-local" value={form.scheduledEndAt} onChange={e => setForm({ ...form, scheduledEndAt: e.target.value })} /></label></div>
        <label>Assignment note<textarea value={form.remarks} onChange={e => setForm({ ...form, remarks: e.target.value })} rows="2" /></label>
        {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
        <button className="admin-primary-button" type="submit" disabled={saving || loading || !operators.length || !categories.length}>{saving ? 'Saving…' : 'Create and assign task'}</button>
      </form>
    </section>
    <section className="admin-card"><header className="admin-card-heading"><div><h2>User feedback</h2><p>Review feedback and save a response visible to the user.</p></div></header>
      {loading ? <p className="admin-empty-message">Loading feedback…</p> : visibleFeedback.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table"><thead><tr><th>From / Booking</th><th>Feedback</th><th>Rating</th><th>Status</th><th>Admin response</th></tr></thead><tbody>{visibleFeedback.map(item => <FeedbackRow key={item.feedbackId} item={item} onSave={respondToFeedback} />)}</tbody></table></div> : <p className="admin-empty-message">No user feedback has been submitted.</p>}
    </section>
  </div>
}

function FeedbackRow({ item, onSave }) {
  const [response, setResponse] = useState(item.adminResponse || '')
  return <tr><td>{item.userName || 'User'}<small>{item.bookingTitle || `Booking #${item.bookingId}`}</small></td><td><strong>{item.feedbackType}</strong><small>{item.message}</small></td><td>{item.rating}/5</td><td>{item.feedbackStatus}</td><td><div className="admin-feedback-response"><textarea aria-label={`Response to ${item.userName}'s feedback`} rows="2" value={response} onChange={event => setResponse(event.target.value)} placeholder="Write a response" /><button className="admin-review-button" type="button" onClick={() => onSave(item, response)}>Save</button></div></td></tr>
}
