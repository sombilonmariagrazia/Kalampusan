import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

export default function OperatorMaintenancePage() {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingId, setSavingId] = useState(null)
  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { const rows = await apiRequest('/operator/operations/maintenance'); setTasks(Array.isArray(rows) ? rows : []) }
    catch (problem) { setError(problem.message || 'Could not load your assigned work.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])
  const update = async (task, status) => {
    if (savingId !== null) return
    setError(''); setNotice('')
    setSavingId(task.maintenanceId)
    try { await apiRequest(`/operator/operations/maintenance/${task.maintenanceId}/status`, { method: 'PUT', body: { status } }); setNotice(`“${task.maintenanceTitle}” marked ${status === 'Completed' ? 'completed' : 'in progress'}.`); await load() }
    catch (problem) { setError(problem.message || 'Could not update this task.') }
    finally { setSavingId(null) }
  }
  return <>
    <header className="admin-card-heading"><div><h2>Assigned maintenance work</h2><p>Tasks assigned to your operator account by an administrator.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading || savingId !== null}>Refresh</button></header>
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    <section className="admin-card">{loading ? <p className="admin-empty-message">Loading assigned tasks…</p> : tasks.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table"><thead><tr><th>Task</th><th>Category / Facility</th><th>Priority</th><th>Schedule</th><th>Status</th><th>Action</th></tr></thead><tbody>{tasks.map(task => <tr key={task.maintenanceId}><td><strong>{task.maintenanceTitle}</strong><small>{task.description}{task.remarks ? ` · ${task.remarks}` : ''}</small>{task.bookingTitle && <small>Booking: {task.bookingTitle}</small>}</td><td>{task.category}<small>{task.facilityName || 'All facilities'}</small></td><td>{task.priority}</td><td>{task.scheduledStartAt ? new Date(task.scheduledStartAt).toLocaleString() : 'Not scheduled'}{task.scheduledEndAt && <small>Until {new Date(task.scheduledEndAt).toLocaleString()}</small>}</td><td>{task.maintenanceStatus}</td><td>{['Completed', 'Cancelled'].includes(task.maintenanceStatus) ? 'Closed' : <div className="admin-maintenance-actions"><button type="button" className="admin-review-button" onClick={() => update(task, 'InProgress')} disabled={savingId !== null || task.maintenanceStatus === 'InProgress'}>{savingId === task.maintenanceId ? 'Saving…' : task.maintenanceStatus === 'InProgress' ? 'In progress' : 'Start'}</button><button type="button" className="admin-primary-button" onClick={() => update(task, 'Completed')} disabled={savingId !== null}>{savingId === task.maintenanceId ? 'Saving…' : 'Complete'}</button></div>}</td></tr>)}</tbody></table></div> : <p className="admin-empty-message">No tasks are assigned to you yet.</p>}</section>
  </>
}
