import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import RefreshIconButton from '../../components/RefreshIconButton'
import { formatTime12Hour } from '../../utils/timeFormat'
import '../../styles/OperatorMaintenancePage.css'

function scheduleDateLabel(value) {
  if (!value) return 'Not scheduled'
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Not scheduled' : date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function OperatorMaintenancePage({ query = '' }) {
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [savingChecklistId, setSavingChecklistId] = useState(null)
  const [openChecklistId, setOpenChecklistId] = useState(null)
  const checklistCloseRef = useRef(null)
  const checklistTriggerRef = useRef(null)

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try { const rows = await apiRequest('/operator/operations/maintenance'); setTasks(Array.isArray(rows) ? rows : []) }
    catch (problem) { setError(problem.message || 'Could not load your assigned work.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (openChecklistId === null) return undefined
    const priorOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    checklistCloseRef.current?.focus()
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpenChecklistId(null)
        return
      }
      if (event.key !== 'Tab') return
      const dialog = checklistCloseRef.current?.closest('[role="dialog"]')
      const focusable = dialog?.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!dialog.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first).focus() }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = priorOverflow
      requestAnimationFrame(() => checklistTriggerRef.current?.focus())
    }
  }, [openChecklistId])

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
    <header className="workspace-page-heading"><div><p className="workspace-eyebrow">OPERATIONS</p><h1>Assigned maintenance work</h1><p>Review each assignment and check off the steps set by Admin.</p></div><RefreshIconButton label="Refresh maintenance work" onClick={load} disabled={loading || savingId !== null || savingChecklistId !== null} /></header>
    {error && <p className="operator-booking-notice is-error" role="alert">{error}</p>}{notice && <p className="operator-booking-notice is-success" role="status">{notice}</p>}
    <section className="workspace-panel">{loading ? <div className="workspace-empty"><span className="workspace-spinner" />Loading assigned tasks…</div> : visibleTasks.length ? <div className="operator-maintenance-table-scroll" role="region" aria-label="Assigned maintenance tasks" tabIndex={0}><table className="workspace-table operator-maintenance-table"><thead><tr><th>Task</th><th>Category / Facility</th><th>Priority</th><th>Schedule</th><th>Status</th><th>Action</th></tr></thead><tbody>{visibleTasks.map(task => {
      const checklist = task.checklistItems || []
      const completedCount = checklist.filter(item => item.isCompleted).length
      const checklistComplete = checklist.length === 0 || completedCount === checklist.length
      const isClosed = ['Completed', 'Cancelled'].includes(task.maintenanceStatus)
      return <tr key={task.maintenanceId}>
          <td className="operator-maintenance-task-cell"><strong>{task.maintenanceTitle}</strong>{task.bookingTitle && <small className="operator-maintenance-booking">Booking · {task.bookingTitle}</small>}</td>
          <td>{task.category}<small>{task.facilityName || 'All facilities'}</small></td>
          <td>{task.priority}</td>
          <td className="operator-maintenance-schedule"><strong>{scheduleDateLabel(task.scheduledStartAt)}</strong>{task.scheduledStartAt && <small>{formatTime12Hour(task.scheduledStartAt)}{task.scheduledEndAt ? `–${formatTime12Hour(task.scheduledEndAt)}` : ''}</small>}</td>
          <td><span className={`workspace-status status-${task.maintenanceStatus === 'Completed' ? 'success' : task.maintenanceStatus === 'Cancelled' ? 'danger' : task.maintenanceStatus === 'InProgress' ? 'warning' : 'neutral'}`}><i />{task.maintenanceStatus === 'InProgress' ? 'In progress' : task.maintenanceStatus}</span></td>
          <td><div className="operator-maintenance-actions"><button type="button" className="workspace-secondary-button operator-maintenance-view-button" data-maintenance-id={task.maintenanceId} onClick={event => { checklistTriggerRef.current = event.currentTarget; setOpenChecklistId(task.maintenanceId) }} aria-haspopup="dialog">View task{checklist.length ? ` · ${completedCount}/${checklist.length}` : ''}</button>{!isClosed && <><button type="button" className="workspace-secondary-button" onClick={() => update(task, 'InProgress')} disabled={savingId !== null || savingChecklistId !== null || task.maintenanceStatus === 'InProgress'}>{savingId === task.maintenanceId ? 'Saving…' : task.maintenanceStatus === 'InProgress' ? 'In progress' : 'Start'}</button><button type="button" className="workspace-primary-button" onClick={() => update(task, 'Completed')} disabled={savingId !== null || savingChecklistId !== null || !checklistComplete} title={!checklistComplete ? 'Complete every assigned checklist item first.' : undefined}>{savingId === task.maintenanceId ? 'Saving…' : 'Complete'}</button></>}</div></td>
      </tr>
    })}</tbody></table></div> : <div className="workspace-empty"><span className="empty-state-icon"><i className={`fa-solid ${query ? 'fa-magnifying-glass' : 'fa-screwdriver-wrench'}`} aria-hidden="true" /></span><strong>{tasks.length ? 'No matching maintenance tasks' : 'No tasks are assigned to you yet'}</strong><span>{tasks.length ? 'Try another task title or status.' : 'Maintenance work assigned by an administrator will appear here.'}</span></div>}</section>
    {openChecklistId !== null && (() => {
      const task = visibleTasks.find(item => item.maintenanceId === openChecklistId)
      if (!task) return null
      const checklist = task.checklistItems || []
      const completedCount = checklist.filter(item => item.isCompleted).length
      const isClosed = ['Completed', 'Cancelled'].includes(task.maintenanceStatus)
      return <div className="operator-maintenance-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) setOpenChecklistId(null) }}>
        <section className="operator-maintenance-checklist-modal" role="dialog" aria-modal="true" aria-labelledby="operator-maintenance-checklist-title">
          <header className="operator-maintenance-checklist-modal-header"><div><p>TASK DETAILS</p><h2 id="operator-maintenance-checklist-title">{task.maintenanceTitle}</h2><span>{task.category} · {task.facilityName || 'All facilities'}</span></div><button ref={checklistCloseRef} type="button" className="operator-maintenance-modal-close" aria-label="Close task details" onClick={() => setOpenChecklistId(null)}>×</button></header>
          <div className="operator-maintenance-checklist-modal-body">
            <section className="operator-maintenance-task-summary"><h3>Assignment</h3><p>{task.description?.trim() || 'No task description provided.'}</p>{task.remarks?.trim() && <p className="operator-maintenance-assignment-note">{task.remarks}</p>}<div><span><strong>Priority</strong>{task.priority}</span><span><strong>Schedule</strong>{task.scheduledStartAt ? `${scheduleDateLabel(task.scheduledStartAt)} · ${formatTime12Hour(task.scheduledStartAt)}${task.scheduledEndAt ? `–${formatTime12Hour(task.scheduledEndAt)}` : ''}` : 'Not scheduled'}</span>{task.bookingTitle && <span><strong>Booking</strong>{task.bookingTitle}</span>}</div></section>
            <div className="operator-maintenance-checklist-heading"><strong>Admin checklist</strong>{checklist.length > 0 && <span>{completedCount} of {checklist.length} complete</span>}</div>{checklist.length ? <ul>{checklist.map(item => <li key={item.maintenanceChecklistItemId}><label className={item.isCompleted ? 'is-complete' : ''}><input type="checkbox" checked={item.isCompleted} disabled={isClosed || savingChecklistId !== null || savingId !== null} onChange={event => updateChecklistItem(task, item, event.target.checked)} /><span>{item.itemText}</span></label></li>)}</ul> : <p>Admin didn’t add checklist steps for this assignment.</p>}{checklist.length > 0 && !isClosed && completedCount < checklist.length && <small>Finish all checklist steps before marking this task complete.</small>}
          </div>
          <footer className="operator-maintenance-checklist-modal-footer"><button type="button" className="workspace-secondary-button" onClick={() => setOpenChecklistId(null)}>Close</button></footer>
        </section>
      </div>
    })()}
  </div>
}
