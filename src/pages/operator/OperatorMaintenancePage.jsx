import { Fragment, useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import '../../styles/OperatorMaintenancePage.css'

export default function OperatorMaintenancePage({ query = '' }) {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [savingChecklistId, setSavingChecklistId] = useState(null)
  const [openChecklistId, setOpenChecklistId] = useState(null)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { const rows = await apiRequest('/operator/operations/maintenance'); setTasks(Array.isArray(rows) ? rows : []) }
    catch (problem) { setError(problem.message || 'Could not load your assigned work.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const update = async (task, status) => {
    if (savingId !== null || savingChecklistId !== null) return
    setError(''); setNotice(''); setSavingId(task.maintenanceId)
    try { await apiRequest(`/operator/operations/maintenance/${task.maintenanceId}/status`, { method: 'PUT', body: { status } }); setNotice(`“${task.maintenanceTitle}” marked ${status === 'Completed' ? 'completed' : 'in progress'}.`); await load() }
    catch (problem) { setError(problem.message || 'Could not update this task.') }
    finally { setSavingId(null) }
  }

  const updateChecklistItem = async (task, item, isCompleted) => {
    if (savingId !== null || savingChecklistId !== null) return
    setError(''); setNotice(''); setSavingChecklistId(item.maintenanceChecklistItemId)
    try {
      await apiRequest(`/operator/operations/maintenance/${task.maintenanceId}/checklist/${item.maintenanceChecklistItemId}`, { method: 'PUT', body: { isCompleted } })
      setNotice(isCompleted ? 'Checklist item marked complete.' : 'Checklist item reopened.')
      await load()
    } catch (problem) { setError(problem.message || 'Could not update this checklist item.') }
    finally { setSavingChecklistId(null) }
  }

  const visibleTasks = tasks.filter(task => `${task.maintenanceTitle} ${task.description} ${task.category} ${task.facilityName || ''} ${task.maintenanceStatus}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))

  return <div className="operator-maintenance-page">
    <header className="workspace-page-heading"><div><p className="workspace-eyebrow">OPERATIONS</p><h1>Assigned maintenance work</h1><p>Review each assignment and check off the steps set by Admin.</p></div><button className="workspace-secondary-button" type="button" onClick={load} disabled={loading || savingId !== null || savingChecklistId !== null}><i className="fa-solid fa-arrows-rotate" aria-hidden="true" /> Refresh</button></header>
    {error && <p className="operator-booking-notice is-error" role="alert">{error}</p>}{notice && <p className="operator-booking-notice is-success" role="status">{notice}</p>}
    <section className="workspace-panel">{loading ? <div className="workspace-empty"><span className="workspace-spinner" />Loading assigned tasks…</div> : visibleTasks.length ? <div className="operator-maintenance-table-scroll" role="region" aria-label="Assigned maintenance tasks" tabIndex={0}><table className="workspace-table operator-maintenance-table"><thead><tr><th>Task</th><th>Category / Facility</th><th>Priority</th><th>Schedule</th><th>Status</th><th>Action</th></tr></thead><tbody>{visibleTasks.map(task => {
      const checklist = task.checklistItems || []
      const completedCount = checklist.filter(item => item.isCompleted).length
      const checklistComplete = checklist.length === 0 || completedCount === checklist.length
      const isClosed = ['Completed', 'Cancelled'].includes(task.maintenanceStatus)
      const checklistOpen = openChecklistId === task.maintenanceId
      return <Fragment key={task.maintenanceId}>
        <tr key={task.maintenanceId}>
          <td><strong>{task.maintenanceTitle}</strong><small>{task.description}{task.remarks ? ` · ${task.remarks}` : ''}</small>{task.bookingTitle && <small>Booking: {task.bookingTitle}</small>}</td>
          <td>{task.category}<small>{task.facilityName || 'All facilities'}</small></td>
          <td>{task.priority}</td>
          <td>{task.scheduledStartAt ? new Date(task.scheduledStartAt).toLocaleString() : 'Not scheduled'}{task.scheduledEndAt && <small>Until {new Date(task.scheduledEndAt).toLocaleString()}</small>}</td>
          <td><span className={`workspace-status status-${task.maintenanceStatus === 'Completed' ? 'success' : task.maintenanceStatus === 'Cancelled' ? 'danger' : task.maintenanceStatus === 'InProgress' ? 'warning' : 'neutral'}`}><i />{task.maintenanceStatus}</span></td>
          <td><div className="operator-maintenance-actions"><button type="button" className="workspace-secondary-button" onClick={() => setOpenChecklistId(checklistOpen ? null : task.maintenanceId)} aria-expanded={checklistOpen} aria-controls={`maintenance-checklist-${task.maintenanceId}`}>{checklistOpen ? 'Hide checklist' : checklist.length ? `View checklist (${completedCount}/${checklist.length})` : 'View task details'}</button>{!isClosed && <><button type="button" className="workspace-secondary-button" onClick={() => update(task, 'InProgress')} disabled={savingId !== null || savingChecklistId !== null || task.maintenanceStatus === 'InProgress'}>{savingId === task.maintenanceId ? 'Saving…' : task.maintenanceStatus === 'InProgress' ? 'In progress' : 'Start'}</button><button type="button" className="workspace-primary-button" onClick={() => update(task, 'Completed')} disabled={savingId !== null || savingChecklistId !== null || !checklistComplete} title={!checklistComplete ? 'Complete every assigned checklist item first.' : undefined}>{savingId === task.maintenanceId ? 'Saving…' : 'Complete'}</button></>}</div></td>
        </tr>
        {checklistOpen && <tr key={`checklist-${task.maintenanceId}`} className="operator-maintenance-checklist-row"><td colSpan="6"><div id={`maintenance-checklist-${task.maintenanceId}`} className="operator-maintenance-checklist"><div className="operator-maintenance-checklist-heading"><strong>Admin checklist</strong>{checklist.length > 0 && <span>{completedCount} of {checklist.length} complete</span>}</div>{checklist.length ? <ul>{checklist.map(item => <li key={item.maintenanceChecklistItemId}><label className={item.isCompleted ? 'is-complete' : ''}><input type="checkbox" checked={item.isCompleted} disabled={isClosed || savingChecklistId !== null || savingId !== null} onChange={event => updateChecklistItem(task, item, event.target.checked)} /><span>{item.itemText}</span></label></li>)}</ul> : <p>Admin didn’t add checklist steps for this assignment. Review the task description above.</p>}{checklist.length > 0 && !isClosed && completedCount < checklist.length && <small>Finish all checklist steps before marking this task complete.</small>}</div></td></tr>}
      </Fragment>
    })}</tbody></table></div> : <div className="workspace-empty"><span className="empty-state-icon"><i className={`fa-solid ${query ? 'fa-magnifying-glass' : 'fa-screwdriver-wrench'}`} aria-hidden="true" /></span><strong>{tasks.length ? 'No matching maintenance tasks' : 'No tasks are assigned to you yet'}</strong><span>{tasks.length ? 'Try another task title or status.' : 'Maintenance work assigned by an administrator will appear here.'}</span></div>}</section>
  </div>
}
