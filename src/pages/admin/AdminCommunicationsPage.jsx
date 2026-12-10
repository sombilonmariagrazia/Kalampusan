import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import RefreshIconButton from '../../components/RefreshIconButton'
import '../../styles/NotificationDialogs.css'

function defaultExpirationDate() {
  const date = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function emptyAnnouncementForm() {
  return { title: '', message: '', type: 'General', targetAudience: 'All', expirationDate: defaultExpirationDate() }
}

function formatAuditDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true,
    timeZone: 'Asia/Manila',
  }).format(date)
}

export default function AdminCommunicationsPage({ query = '', initialTab = 'My inbox', onUnreadChange, onAssignBooking }) {
  const [announcements, setAnnouncements] = useState([])
  const [logs, setLogs] = useState([])
  const [inbox, setInbox] = useState([])
  const [archivedItems, setArchivedItems] = useState([])
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [selectedNotification, setSelectedNotification] = useState(null)
  const [archiveLoading, setArchiveLoading] = useState(false)
  const [archiveActionId, setArchiveActionId] = useState(null)
  const [tab, setTab] = useState(initialTab)
  const [inboxTypeFilter, setInboxTypeFilter] = useState('all')
  const [auditActionFilter, setAuditActionFilter] = useState('all')
  const [auditPeriodFilter, setAuditPeriodFilter] = useState('all')
  const [auditPage, setAuditPage] = useState(1)
  const auditTableRef = useRef(null)
  const previousAuditPage = useRef(1)
  const [form, setForm] = useState(emptyAnnouncementForm)
  const [editingId, setEditingId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    try {
      const [notices, audit, messages] = await Promise.all([apiRequest('/admin/announcements'), apiRequest('/admin/audit-logs'), apiRequest('/notifications/mine')])
      setAnnouncements(Array.isArray(notices) ? notices : [])
      setLogs(Array.isArray(audit) ? audit : [])
      const rows = Array.isArray(messages) ? messages : []
      setInbox(rows)
      onUnreadChange?.(rows.filter(item => !item.isRead).length)
    } catch (problem) { setError(problem.message || 'Could not load announcements and audit records.') }
    finally { setLoading(false) }
  }, [onUnreadChange])
  useEffect(() => { load() }, [load])
  useEffect(() => { setAuditPage(1) }, [query, auditActionFilter, auditPeriodFilter, tab])
  useEffect(() => {
    if (tab === 'Audit log' && previousAuditPage.current !== auditPage) {
      auditTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
    previousAuditPage.current = auditPage
  }, [auditPage, tab])
  useEffect(() => {
    if (!archiveOpen) return undefined
    const closeOnEscape = event => { if (event.key === 'Escape') setArchiveOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [archiveOpen])
  useEffect(() => {
    if (!selectedNotification) return undefined
    const closeOnEscape = event => { if (event.key === 'Escape') setSelectedNotification(null) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedNotification])

  const saveAnnouncement = async event => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    try {
      const payload = { ...form, expirationDate: form.expirationDate ? new Date(form.expirationDate).toISOString() : null }
      const result = editingId
        ? await apiRequest(`/admin/announcements/${editingId}`, { method: 'PUT', body: payload })
        : await apiRequest('/admin/announcements', { method: 'POST', body: payload })
      setNotice(editingId ? `Announcement updated. ${result.updatedNotifications} linked notification(s) were updated.` : `Announcement published to ${result.recipientCount} active account(s).`)
      setForm(emptyAnnouncementForm())
      setEditingId(null)
      await load()
    } catch (problem) { setError(problem.message || (editingId ? 'Could not update the announcement.' : 'Could not publish the announcement.')) }
    finally { setSaving(false) }
  }
  const beginEdit = item => {
    const expiry = item.expirationDate ? new Date(item.expirationDate) : null
    const localExpiry = expiry ? new Date(expiry.getTime() - expiry.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''
    setForm({ title: item.announcementTitle, message: item.announcementMessage, type: item.announcementType || 'General', targetAudience: item.targetAudience, expirationDate: localExpiry })
    setEditingId(item.announcementId)
    setNotice('Editing this published announcement will update its linked inbox notifications.')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const cancelEdit = () => { setEditingId(null); setForm(emptyAnnouncementForm()); setNotice('') }
  const archive = async item => {
    setError(''); setNotice('')
    try { await apiRequest(`/admin/announcements/${item.announcementId}/archive`, { method: 'PUT' }); setNotice('Announcement archived.'); await load() }
    catch (problem) { setError(problem.message || 'Could not archive announcement.') }
  }
  const restoreAnnouncement = async item => {
    const actionId = `announcement-${item.announcementId}`
    setArchiveActionId(actionId); setError(''); setNotice('')
    try {
      await apiRequest(`/admin/announcements/${item.announcementId}/restore`, { method: 'PUT' })
      setNotice('Announcement restored to Published.')
      await load()
    } catch (problem) { setError(problem.message || 'Could not restore announcement.') }
    finally { setArchiveActionId(null) }
  }
  const archiveNotification = async item => {
    setArchiveActionId(item.id); setError(''); setNotice('')
    try { await apiRequest(`/notifications/${item.id}/archive`, { method: 'PUT' }); setNotice('Notification archived.'); await load() }
    catch (problem) { setError(problem.message || 'Could not archive the notification.') }
    finally { setArchiveActionId(null) }
  }
  const openNotification = async item => {
    setSelectedNotification(item)
    if (item.isRead) return
    try { await apiRequest(`/notifications/${item.id}/read`, { method: 'PUT' }); await load() }
    catch (problem) { setError(problem.message || 'Could not mark the notification as read.') }
  }
  const openArchive = async () => {
    setArchiveOpen(true); setArchiveLoading(true); setError(''); setNotice('')
    try {
      const rows = await apiRequest('/notifications/archived')
      setArchivedItems(Array.isArray(rows) ? rows : [])
    } catch (problem) { setError(problem.message || 'Could not load archived notifications.') }
    finally { setArchiveLoading(false) }
  }
  const restoreNotification = async item => {
    setArchiveActionId(item.id); setError(''); setNotice('')
    try {
      await apiRequest(`/notifications/${item.id}/restore`, { method: 'PUT' })
      setArchivedItems(current => current.filter(row => row.id !== item.id))
      setNotice('Notification restored to your inbox.')
      await load()
    } catch (problem) { setError(problem.message || 'Could not restore the notification.') }
    finally { setArchiveActionId(null) }
  }
  const inboxTypes = [...new Set(inbox.map(item => item.notificationType).filter(Boolean))].sort((left, right) => left.localeCompare(right))
  const visibleInbox = inbox.filter(item => (inboxTypeFilter === 'all' || item.notificationType === inboxTypeFilter) && `${item.notificationTitle} ${item.notificationMessage} ${item.notificationType || ''}`.toLowerCase().includes(query.toLowerCase()))
  const visibleArchived = archivedItems.filter(item => `${item.notificationTitle} ${item.notificationMessage}`.toLowerCase().includes(query.toLowerCase()))
  const visibleAnnouncements = announcements.filter(item => `${item.announcementTitle} ${item.announcementMessage} ${item.targetAudience} ${item.announcementStatus}`.toLowerCase().includes(query.toLowerCase()))
  const archivedAnnouncements = visibleAnnouncements.filter(item => item.announcementStatus === 'Archived')
  const visibleLogs = logs.filter(item => {
    const searchable = `${item.userName || ''} ${item.actionType || ''} ${item.entityName || ''} ${item.recordId || ''} ${item.actionDescription || ''}`
    const matchesSearch = searchable.toLowerCase().includes(query.trim().toLowerCase())
    const matchesAction = auditActionFilter === 'all' || item.actionType === auditActionFilter
    const actionTime = new Date(item.actionDate).getTime()
    const periodDays = auditPeriodFilter === 'today' ? 1 : auditPeriodFilter === '7days' ? 7 : auditPeriodFilter === '30days' ? 30 : 0
    const matchesPeriod = !periodDays || (Number.isFinite(actionTime) && actionTime >= Date.now() - periodDays * 24 * 60 * 60 * 1000)
    return matchesSearch && matchesAction && matchesPeriod
  })
  const auditPageSize = 20
  const orderedLogs = [...visibleLogs].sort((left, right) => {
    const dateDifference = new Date(right.actionDate).getTime() - new Date(left.actionDate).getTime()
    return dateDifference || Number(right.logId) - Number(left.logId)
  })
  const auditPageCount = Math.max(1, Math.ceil(orderedLogs.length / auditPageSize))
  const currentAuditPage = Math.min(auditPage, auditPageCount)
  const pagedLogs = orderedLogs.slice((currentAuditPage - 1) * auditPageSize, currentAuditPage * auditPageSize)
  const firstAuditRow = orderedLogs.length ? (currentAuditPage - 1) * auditPageSize + 1 : 0
  const lastAuditRow = Math.min(currentAuditPage * auditPageSize, orderedLogs.length)
  const auditActions = [...new Set(logs.map(item => item.actionType).filter(Boolean))].sort((a, b) => a.localeCompare(b))

  return <div className="admin-communications-page">
    <div className="admin-live-booking-tabs"><button type="button" className={tab === 'My inbox' ? 'is-active' : ''} onClick={() => setTab('My inbox')}>My inbox{inbox.some(item => !item.isRead) ? ` (${inbox.filter(item => !item.isRead).length})` : ''}</button><button type="button" onClick={openArchive}>Archived</button><button type="button" className={tab === 'Announcements' ? 'is-active' : ''} onClick={() => setTab('Announcements')}>Announcements</button><button type="button" className={tab === 'Audit log' ? 'is-active' : ''} onClick={() => setTab('Audit log')}>Audit log</button></div>
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    {tab === 'My inbox' ? <section className="admin-card admin-inbox-card" aria-label="Admin notifications">
      <div className="admin-inbox-filters">
        <label>Notification type<select value={inboxTypeFilter} onChange={event => setInboxTypeFilter(event.target.value)}><option value="all">All types</option>{inboxTypes.map(type => <option key={type} value={type}>{type.replace(/([a-z])([A-Z])/g, '$1 $2')}</option>)}</select></label>
        <span aria-live="polite">Showing {visibleInbox.length} of {inbox.length}</span>
        <RefreshIconButton label="Refresh notifications" onClick={load} disabled={loading} />
      </div>
      {loading ? <p className="admin-empty-message">Loading notifications…</p> : visibleInbox.length ? <div className="admin-notification-list">{visibleInbox.map(item => <article className={`admin-notification-row ${item.isRead ? '' : 'is-unread'}`} key={item.id}><span className="admin-notification-icon tone-info"><i className={`fa-solid ${item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-bell'}`} aria-hidden="true" /></span><button className="admin-notification-copy" type="button" onClick={() => openNotification(item)} aria-label={`Read notification: ${item.notificationTitle}`}><strong>{item.notificationTitle}</strong><small>{item.notificationMessage}</small></button><div className="admin-notification-meta"><time>{new Date(item.dateCreated).toLocaleString()}</time><button className="user-notification-archive is-icon-only" type="button" disabled={archiveActionId === item.id} onClick={() => archiveNotification(item)} aria-label={`Archive notification: ${item.notificationTitle}`} title="Archive notification"><i className="fa-solid fa-box-archive" aria-hidden="true" /></button></div></article>)}</div> : <p className="admin-empty-message is-empty-state">{inbox.length ? 'No inbox notifications match your search or selected type.' : 'No notifications have been sent to your account.'}</p>}
    </section> : tab === 'Announcements' ? <>
      <section className="admin-card"><header className="admin-card-heading"><div><h2>Publish an announcement</h2><p>Published messages are saved and sent as in-app notifications to active accounts in the selected audience.</p></div></header>
        <form className="admin-announcement-form" onSubmit={saveAnnouncement}>
          <label>Title<input required maxLength="200" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label>Message<textarea required rows="4" value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} /></label>
          <div className="admin-form-row"><label>Audience<select value={form.targetAudience} disabled={Boolean(editingId)} onChange={e => setForm({ ...form, targetAudience: e.target.value })}><option value="All">All active users</option><option value="Student">Students</option><option value="FacultyStaff">Faculty / Staff</option><option value="Outsider">Outsiders</option><option value="Operator">Operators</option></select></label><label>Expires (default: 7 days)<input type="datetime-local" value={form.expirationDate} onChange={e => setForm({ ...form, expirationDate: e.target.value })} /></label></div>
          <div className="admin-announcement-form-actions"><button className="admin-primary-button" type="submit" disabled={saving}>{saving ? (editingId ? 'Saving…' : 'Publishing…') : (editingId ? 'Save changes' : 'Publish announcement')}</button>{editingId && <button className="admin-review-button" type="button" onClick={cancelEdit} disabled={saving}>Cancel edit</button>}</div>
        </form>
      </section>
      <section className="admin-card"><header className="admin-card-heading"><div><h2>Announcement history</h2><p>Saved announcements and their current publication status.</p></div><RefreshIconButton label="Refresh announcement history" onClick={load} disabled={loading} /></header>
        {loading ? <p className="admin-empty-message">Loading announcements…</p> : visibleAnnouncements.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table admin-announcement-history-table"><thead><tr><th>Announcement</th><th>Audience</th><th>Published</th><th>Status</th><th>Actions</th></tr></thead><tbody>{visibleAnnouncements.map(item => <tr key={item.announcementId}><td><strong>{item.announcementTitle}</strong><small>{item.announcementMessage}</small></td><td>{item.targetAudience}</td><td><time>{new Date(item.datePublished).toLocaleString()}</time></td><td><span className={`admin-announcement-status ${item.announcementStatus === 'Archived' ? 'is-archived' : ''}`}>{item.announcementStatus}</span></td><td className="admin-announcement-actions">{item.announcementStatus === 'Archived' ? <span className="admin-announcement-archived-note">Archived · restore from Archived</span> : <>{item.canEdit && <button className="admin-review-button" type="button" onClick={() => beginEdit(item)}>Edit</button>}<button className="admin-review-button" type="button" onClick={() => archive(item)}>Archive</button></>}</td></tr>)}</tbody></table></div> : <p className="admin-empty-message is-empty-state">No announcements have been published.</p>}
      </section>
    </> : <section className="admin-card"><header className="admin-card-heading"><div><h2>Administrator activity</h2><p>Recent account security, profile, booking, notification, and maintenance actions recorded in the audit log.</p></div><RefreshIconButton label="Refresh audit log" onClick={load} disabled={loading} /></header>
      <div className="admin-audit-filters" aria-label="Filter audit records">
        <label>Action type<select value={auditActionFilter} onChange={event => setAuditActionFilter(event.target.value)}><option value="all">All actions</option>{auditActions.map(action => <option key={action} value={action}>{action}</option>)}</select></label>
        <label>Date range<select value={auditPeriodFilter} onChange={event => setAuditPeriodFilter(event.target.value)}><option value="all">Any time</option><option value="today">Last 24 hours</option><option value="7days">Last 7 days</option><option value="30days">Last 30 days</option></select></label>
        <span aria-live="polite">Latest first · showing {firstAuditRow}–{lastAuditRow} of {orderedLogs.length} matching records</span>
      </div>
      {loading ? <p className="admin-empty-message">Loading audit records…</p> : orderedLogs.length ? <>
        <div className="admin-table-scroll admin-audit-table-scroll" ref={auditTableRef}><table className="admin-maintenance-table"><thead><tr><th>Date</th><th>Account</th><th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>{pagedLogs.map(item => <tr key={item.logId}><td><time dateTime={item.actionDate}>{formatAuditDate(item.actionDate)}</time></td><td>{item.userName || 'System'}</td><td>{item.actionType}</td><td>{item.entityName}{item.recordId ? ` #${item.recordId}` : ''}</td><td>{item.actionDescription}</td></tr>)}</tbody></table></div>
        <nav className="admin-audit-pagination" aria-label="Audit log pages">
          <span>Page {currentAuditPage} of {auditPageCount}</span>
          <div><button type="button" onClick={() => setAuditPage(page => Math.max(1, page - 1))} disabled={currentAuditPage <= 1}>Newer</button><button type="button" onClick={() => setAuditPage(page => Math.min(auditPageCount, page + 1))} disabled={currentAuditPage >= auditPageCount}>Older</button></div>
        </nav>
      </> : <p className="admin-empty-message is-empty-state">No audit records match your search and filters.</p>}
    </section>}
    {archiveOpen && <div className="admin-notification-archive-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setArchiveOpen(false) }}>
      <section className="admin-notification-archive-modal" role="dialog" aria-modal="true" aria-labelledby="admin-notification-archive-title">
        <header><div><h2 id="admin-notification-archive-title">Archived items</h2><p>Restore inbox notifications to your inbox, or announcements to Published.</p></div><button type="button" aria-label="Close archived items" onClick={() => setArchiveOpen(false)}>×</button></header>
        {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
        {archiveLoading ? <p className="admin-notification-archive-empty">Loading archived items…</p> : visibleArchived.length || archivedAnnouncements.length ? <div className="admin-notification-archive-list">
          {visibleArchived.length > 0 && <section className="admin-archive-group"><h3>Inbox notifications</h3>{visibleArchived.map(item => <article key={`notification-${item.id}`}>
            <div><span className="admin-notification-icon tone-info"><i className={`fa-solid ${item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-bell'}`} aria-hidden="true" /></span><div><strong>{item.notificationTitle}</strong><small>{new Date(item.dateCreated).toLocaleString()} · {item.notificationType}</small><p>{item.notificationMessage}</p></div></div>
            <button type="button" disabled={archiveActionId === item.id} onClick={() => restoreNotification(item)}>{archiveActionId === item.id ? 'Restoring…' : 'Restore'}</button>
          </article>)}</section>}
          {archivedAnnouncements.length > 0 && <section className="admin-archive-group"><h3>Announcements</h3>{archivedAnnouncements.map(item => <article key={`announcement-${item.announcementId}`}>
            <div><span className="admin-notification-icon tone-info"><i className="fa-solid fa-bullhorn" aria-hidden="true" /></span><div><strong>{item.announcementTitle}</strong><small>{new Date(item.datePublished).toLocaleString()} · {item.targetAudience}</small><p>{item.announcementMessage}</p></div></div>
            <button type="button" disabled={archiveActionId === `announcement-${item.announcementId}`} onClick={() => restoreAnnouncement(item)}>{archiveActionId === `announcement-${item.announcementId}` ? 'Restoring…' : 'Restore'}</button>
          </article>)}</section>}
        </div> : <div className="admin-notification-archive-empty is-empty-state"><span className="empty-state-icon"><i className="fa-solid fa-box-open" aria-hidden="true" /></span><span>{archivedItems.length || announcements.some(item => item.announcementStatus === 'Archived') ? 'No archived items match your search.' : 'No archived items yet.'}</span></div>}
      </section>
    </div>}
    {selectedNotification && <div className="admin-notification-detail-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedNotification(null) }}>
      <section className="admin-notification-detail-modal" role="dialog" aria-modal="true" aria-labelledby="admin-notification-detail-title">
        <header><span className="admin-notification-icon tone-info"><i className={`fa-solid ${selectedNotification.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-bell'}`} aria-hidden="true" /></span><div><small>{selectedNotification.notificationType || 'Notification'}</small><time>{new Date(selectedNotification.dateCreated).toLocaleString()}</time></div><button type="button" aria-label="Close notification" onClick={() => setSelectedNotification(null)}>×</button></header>
        <h2 id="admin-notification-detail-title">{selectedNotification.notificationTitle}</h2>
        <p>{selectedNotification.notificationMessage}</p>
        <footer>{selectedNotification.notificationTitle === 'Booking approved · operator assignment' && selectedNotification.relatedEntityType === 'Booking' && selectedNotification.relatedEntityId && <button type="button" onClick={() => { onAssignBooking?.(selectedNotification.relatedEntityId); setSelectedNotification(null) }}><i className="fa-solid fa-screwdriver-wrench" aria-hidden="true" /> Assign an operator</button>}<button type="button" onClick={() => setSelectedNotification(null)}>Close</button></footer>
      </section>
    </div>}
  </div>
}
