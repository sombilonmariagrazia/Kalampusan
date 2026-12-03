import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

export default function AdminCommunicationsPage({ query = '', onUnreadChange }) {
  const [announcements, setAnnouncements] = useState([])
  const [logs, setLogs] = useState([])
  const [inbox, setInbox] = useState([])
  const [archivedItems, setArchivedItems] = useState([])
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [archiveLoading, setArchiveLoading] = useState(false)
  const [archiveActionId, setArchiveActionId] = useState(null)
  const [tab, setTab] = useState('My inbox')
  const [form, setForm] = useState({ title: '', message: '', type: 'General', targetAudience: 'All', expirationDate: '' })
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
  useEffect(() => {
    if (!archiveOpen) return undefined
    const closeOnEscape = event => { if (event.key === 'Escape') setArchiveOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [archiveOpen])

  const publish = async event => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('')
    try {
      const result = await apiRequest('/admin/announcements', { method: 'POST', body: { ...form, expirationDate: form.expirationDate ? new Date(form.expirationDate).toISOString() : null } })
      setNotice(`Announcement published to ${result.recipientCount} active account(s).`)
      setForm({ title: '', message: '', type: 'General', targetAudience: 'All', expirationDate: '' })
      await load()
    } catch (problem) { setError(problem.message || 'Could not publish the announcement.') }
    finally { setSaving(false) }
  }
  const archive = async item => {
    setError(''); setNotice('')
    try { await apiRequest(`/admin/announcements/${item.announcementId}/archive`, { method: 'PUT' }); setNotice('Announcement archived.'); await load() }
    catch (problem) { setError(problem.message || 'Could not archive announcement.') }
  }
  const archiveNotification = async item => {
    setError(''); setNotice('')
    try { await apiRequest(`/notifications/${item.id}/archive`, { method: 'PUT' }); setNotice('Notification archived.'); await load() }
    catch (problem) { setError(problem.message || 'Could not archive the notification.') }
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
  const visibleInbox = inbox.filter(item => `${item.notificationTitle} ${item.notificationMessage}`.toLowerCase().includes(query.toLowerCase()))
  const visibleArchived = archivedItems.filter(item => `${item.notificationTitle} ${item.notificationMessage}`.toLowerCase().includes(query.toLowerCase()))
  const visibleAnnouncements = announcements.filter(item => `${item.announcementTitle} ${item.announcementMessage} ${item.targetAudience} ${item.announcementStatus}`.toLowerCase().includes(query.toLowerCase()))
  const visibleLogs = logs.filter(item => `${item.userName || ''} ${item.actionType} ${item.entityName} ${item.actionDescription}`.toLowerCase().includes(query.toLowerCase()))

  return <div className="admin-communications-page">
    <div className="admin-live-booking-tabs"><button type="button" className={tab === 'My inbox' ? 'is-active' : ''} onClick={() => setTab('My inbox')}>My inbox{inbox.some(item => !item.isRead) ? ` (${inbox.filter(item => !item.isRead).length})` : ''}</button><button type="button" onClick={openArchive}>Archived</button><button type="button" className={tab === 'Announcements' ? 'is-active' : ''} onClick={() => setTab('Announcements')}>Announcements</button><button type="button" className={tab === 'Audit log' ? 'is-active' : ''} onClick={() => setTab('Audit log')}>Audit log</button></div>
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    {tab === 'My inbox' ? <section className="admin-card"><header className="admin-card-heading"><div><h2>Admin notifications</h2><p>Announcements and booking or schedule updates sent to your account.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading}>Refresh</button></header>
      {loading ? <p className="admin-empty-message">Loading notifications…</p> : visibleInbox.length ? <div className="admin-notification-list">{visibleInbox.map(item => <article className={`admin-notification-row ${item.isRead ? '' : 'is-unread'}`} key={item.id}><span className="admin-notification-icon tone-info"><i className={`fa-solid ${item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-bell'}`} aria-hidden="true" /></span><button className="admin-notification-copy" type="button" onClick={async () => { if (item.isRead) return; try { await apiRequest(`/notifications/${item.id}/read`, { method: 'PUT' }); await load() } catch (problem) { setError(problem.message || 'Could not mark the notification as read.') } }}><strong>{item.notificationTitle}</strong><small>{item.notificationMessage}</small></button><time>{new Date(item.dateCreated).toLocaleString()}</time><button className="user-notification-archive" type="button" onClick={() => archiveNotification(item)}>Archive</button></article>)}</div> : <p className="admin-empty-message">{inbox.length ? 'No inbox notifications match your search.' : 'No notifications have been sent to your account.'}</p>}
    </section> : tab === 'Announcements' ? <>
      <section className="admin-card"><header className="admin-card-heading"><div><h2>Publish an announcement</h2><p>Published messages are saved and sent as in-app notifications to active accounts in the selected audience.</p></div></header>
        <form className="admin-announcement-form" onSubmit={publish}>
          <label>Title<input required maxLength="200" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label>Message<textarea required rows="4" value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} /></label>
          <div className="admin-form-row"><label>Audience<select value={form.targetAudience} onChange={e => setForm({ ...form, targetAudience: e.target.value })}><option value="All">All active users</option><option value="Student">Students</option><option value="FacultyStaff">Faculty / Staff</option><option value="Outsider">Outsiders</option><option value="Operator">Operators</option></select></label><label>Expires (optional)<input type="datetime-local" value={form.expirationDate} onChange={e => setForm({ ...form, expirationDate: e.target.value })} /></label></div>
          <button className="admin-primary-button" type="submit" disabled={saving}>{saving ? 'Publishing…' : 'Publish announcement'}</button>
        </form>
      </section>
      <section className="admin-card"><header className="admin-card-heading"><div><h2>Announcement history</h2><p>Saved announcements and their current publication status.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading}>Refresh</button></header>
        {loading ? <p className="admin-empty-message">Loading announcements…</p> : visibleAnnouncements.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table"><thead><tr><th>Announcement</th><th>Audience</th><th>Published</th><th>Status</th><th /></tr></thead><tbody>{visibleAnnouncements.map(item => <tr key={item.announcementId}><td><strong>{item.announcementTitle}</strong><small>{item.announcementMessage}</small></td><td>{item.targetAudience}</td><td>{new Date(item.datePublished).toLocaleString()}</td><td>{item.announcementStatus}</td><td>{item.announcementStatus !== 'Archived' && <button className="admin-review-button" type="button" onClick={() => archive(item)}>Archive</button>}</td></tr>)}</tbody></table></div> : <p className="admin-empty-message">No announcements have been published.</p>}
      </section>
    </> : <section className="admin-card"><header className="admin-card-heading"><div><h2>Administrator activity</h2><p>Recent account, booking, announcement, and maintenance actions recorded in the database.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading}>Refresh</button></header>
      {loading ? <p className="admin-empty-message">Loading audit records…</p> : visibleLogs.length ? <div className="admin-table-scroll"><table className="admin-maintenance-table"><thead><tr><th>Date</th><th>Account</th><th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>{visibleLogs.map(item => <tr key={item.logId}><td>{new Date(item.actionDate).toLocaleString()}</td><td>{item.userName || 'System'}</td><td>{item.actionType}</td><td>{item.entityName}{item.recordId ? ` #${item.recordId}` : ''}</td><td>{item.actionDescription}</td></tr>)}</tbody></table></div> : <p className="admin-empty-message">No audit records match your search.</p>}
    </section>}
    {archiveOpen && <div className="admin-notification-archive-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setArchiveOpen(false) }}>
      <section className="admin-notification-archive-modal" role="dialog" aria-modal="true" aria-labelledby="admin-notification-archive-title">
        <header><div><h2 id="admin-notification-archive-title">Archived notifications</h2><p>Archived messages stay here until you restore them to your inbox.</p></div><button type="button" aria-label="Close archived notifications" onClick={() => setArchiveOpen(false)}>×</button></header>
        {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
        {archiveLoading ? <p className="admin-notification-archive-empty">Loading archived messages…</p> : visibleArchived.length ? <div className="admin-notification-archive-list">{visibleArchived.map(item => <article key={item.id}>
          <div><span className="admin-notification-icon tone-info"><i className={`fa-solid ${item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-bell'}`} aria-hidden="true" /></span><div><strong>{item.notificationTitle}</strong><small>{new Date(item.dateCreated).toLocaleString()} · {item.notificationType}</small><p>{item.notificationMessage}</p></div></div>
          <button type="button" disabled={archiveActionId === item.id} onClick={() => restoreNotification(item)}>{archiveActionId === item.id ? 'Restoring…' : 'Restore'}</button>
        </article>)}</div> : <p className="admin-notification-archive-empty">{archivedItems.length ? 'No archived notifications match your search.' : 'No archived notifications yet.'}</p>}
      </section>
    </div>}
  </div>
}
