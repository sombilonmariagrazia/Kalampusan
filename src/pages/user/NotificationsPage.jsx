import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import '../../styles/NotificationDialogs.css'

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

export default function NotificationsPage({ preview, notifications: previewItems, onRead: onPreviewRead, onMarkAllRead: onPreviewMarkAllRead, onClear: onPreviewClear, onLiveUnreadChange, query = '' }) {
  const [liveItems, setLiveItems] = useState([])
  const [activeAnnouncements, setActiveAnnouncements] = useState([])
  const [loading, setLoading] = useState(!preview)
  const [announcementError, setAnnouncementError] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [selected, setSelected] = useState(null)
  const [archiveOpen, setArchiveOpen] = useState(false)
  const [archivedItems, setArchivedItems] = useState([])
  const [archiveLoading, setArchiveLoading] = useState(false)
  const notifications = preview ? previewItems : liveItems.map(item => ({ id: item.id, title: item.notificationTitle, detail: item.notificationMessage, time: new Date(item.dateCreated).toLocaleString(), unread: !item.isRead, type: item.notificationType, tone: item.notificationType === 'Announcement' ? 'info' : 'success', icon: item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-circle-check' }))
  const unreadCount = notifications.filter(item => item.unread).length
  const searchTerm = query.trim().toLocaleLowerCase()
  const visibleAnnouncements = activeAnnouncements.filter(item => `${item.announcementTitle} ${item.announcementMessage} ${item.announcementType}`.toLocaleLowerCase().includes(searchTerm))
  const visibleNotifications = notifications.filter(item => `${item.title} ${item.detail} ${item.type}`.toLocaleLowerCase().includes(searchTerm))
  const load = useCallback(async () => {
    if (preview) return
    setLoading(true); setError('')
    const [notificationsResult, announcementsResult] = await Promise.allSettled([
      apiRequest('/notifications/mine'),
      apiRequest('/notifications/announcements/active'),
    ])
    if (notificationsResult.status === 'fulfilled') {
      const items = Array.isArray(notificationsResult.value) ? notificationsResult.value : []
      setLiveItems(items)
      onLiveUnreadChange?.(items.filter(item => !item.isRead).length)
    } else {
      setError(notificationsResult.reason?.message || 'Could not load notifications.')
    }
    if (announcementsResult.status === 'fulfilled') {
      setActiveAnnouncements(Array.isArray(announcementsResult.value) ? announcementsResult.value : [])
      setAnnouncementError('')
    } else {
      setActiveAnnouncements([])
      setAnnouncementError(announcementsResult.reason?.message || 'Could not load current announcements.')
    }
    setLoading(false)
  }, [preview, onLiveUnreadChange])
  useEffect(() => { load() }, [load])
  useEffect(() => {
    if (!selected && !archiveOpen) return undefined
    const closeOnEscape = event => { if (event.key === 'Escape') setSelected(null) }
    const closeArchiveOnEscape = event => { if (event.key === 'Escape') setArchiveOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    window.addEventListener('keydown', closeArchiveOnEscape)
    return () => { window.removeEventListener('keydown', closeOnEscape); window.removeEventListener('keydown', closeArchiveOnEscape) }
  }, [selected, archiveOpen])
  const read = async item => {
    if (preview) return onPreviewRead(item.id)
    try { await apiRequest(`/notifications/${item.id}/read`, { method: 'PUT' }); await load() }
    catch (problem) { setError(problem.message || 'Could not mark the notification as read.') }
  }
  const markAll = async () => {
    if (preview) return onPreviewMarkAllRead()
    try { await apiRequest('/notifications/read-all', { method: 'PUT' }); await load() }
    catch (problem) { setError(problem.message || 'Could not mark notifications as read.') }
  }
  const archive = async item => {
    try { await apiRequest(`/notifications/${item.id}/archive`, { method: 'PUT' }); setNotice('Notification archived.'); await load() }
    catch (problem) { setError(problem.message || 'Could not archive the notification.') }
  }
  const openArchive = async () => {
    setArchiveOpen(true)
    if (preview) { setArchivedItems([]); return }
    setArchiveLoading(true)
    try { const rows = await apiRequest('/notifications/archived'); setArchivedItems(Array.isArray(rows) ? rows : []) }
    catch (problem) { setError(problem.message || 'Could not load archived notifications.') }
    finally { setArchiveLoading(false) }
  }
  const restore = async item => {
    try {
      await apiRequest(`/notifications/${item.id}/restore`, { method: 'PUT' })
      setArchivedItems(current => current.filter(row => row.id !== item.id))
      setNotice('Notification restored to your inbox.')
      await load()
    } catch (problem) { setError(problem.message || 'Could not restore the notification.') }
  }

  return <section className="user-notifications-page" aria-labelledby="user-notifications-title">
    <header className="user-notifications-heading">
      <div>
        <p className="workspace-eyebrow">MY ACCOUNT</p>
        <h2 id="user-notifications-title">Notifications</h2>
        <p>{preview ? 'Example updates only. Changes here are kept in this preview session.' : 'Current announcements for your audience and booking updates sent to your account.'}</p>
      </div>
      <div className="user-notifications-actions">
        <button type="button" onClick={openArchive}>Archived</button>
        <button type="button" onClick={markAll} disabled={!unreadCount}>Mark all as read</button>
        {preview && <button type="button" className="is-danger" onClick={onPreviewClear}>Clear preview</button>}
      </div>
    </header>

    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}

    {!preview && <section className="user-current-announcements" aria-labelledby="current-announcements-title">
      <div className="user-current-announcements-heading"><div><h3 id="current-announcements-title">Current announcements</h3><p>Published updates for your account type. New users can see announcements that are still active.</p></div></div>
      {visibleAnnouncements.length ? <div className="user-current-announcements-list">{visibleAnnouncements.map(item => <article key={item.announcementId}>
        <span className="user-notification-icon tone-info"><Icon name="fa-bullhorn" /></span>
        <button className="user-notification-copy" type="button" onClick={() => setSelected({ id: item.announcementId, title: item.announcementTitle, detail: item.announcementMessage, time: new Date(item.datePublished).toLocaleString(), unread: false, type: item.announcementType || 'Announcement', tone: 'info', icon: 'fa-bullhorn', currentAnnouncement: true })}>
          <span className="user-notification-title"><strong>{item.announcementTitle}</strong><span className="user-announcement-current-label">Current</span></span>
          <span>{item.announcementMessage}</span>
        </button>
        <time>{new Date(item.datePublished).toLocaleDateString()}</time>
      </article>)}</div> : <div className="user-current-announcements-empty">{loading ? 'Loading current announcements…' : searchTerm ? 'No announcements match your search.' : announcementError || 'There are no current announcements for your account.'}</div>}
    </section>}

    {visibleNotifications.length > 0 && <div className="user-notification-list">
      {visibleNotifications.map(item => <article className={`user-notification-row ${item.unread ? 'is-unread' : ''}`} key={item.id}>
        <span className={`user-notification-icon tone-${item.tone}`}><Icon name={item.icon} /></span>
        <button className="user-notification-copy" type="button" onClick={() => { setSelected(item); if (item.unread) read(item) }} aria-label={`Read notification: ${item.title}`}>
          <span className="user-notification-title"><strong>{item.title}</strong>{item.unread && <span className="user-notification-unread-label">New</span>}</span><span>{item.detail}</span>
        </button>
        <div className="user-notification-row-meta"><time>{item.time}</time>{!preview && <button type="button" className="user-notification-archive" onClick={() => archive(item)}><Icon name="fa-box-archive" /> Archive</button>}</div>
      </article>)}
    </div>}

    {!visibleNotifications.length && <div className="user-notifications-empty">
      <span><Icon name={searchTerm ? 'fa-magnifying-glass' : 'fa-bell-slash'} /></span><strong>{loading ? 'Loading notifications…' : searchTerm ? 'No matching notifications' : preview ? 'No preview notifications' : 'No new notifications'}</strong>
      <p>{searchTerm ? 'Try a different announcement title or notification detail.' : preview ? 'Sample booking and facility updates will appear here in preview mode.' : 'Booking and account updates sent to you will appear here. Current announcements are listed above.'}</p>
    </div>}
    {selected && <div className="user-notification-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null) }}>
      <section className="user-notification-modal" role="dialog" aria-modal="true" aria-labelledby="user-notification-modal-title">
        <header><span className={`user-notification-icon tone-${selected.tone}`}><Icon name={selected.icon} /></span><div><small>{selected.type || 'Notification'}</small><time>{selected.time}</time></div><button type="button" aria-label="Close notification" onClick={() => setSelected(null)}>×</button></header>
        <h2 id="user-notification-modal-title">{selected.title}</h2>
        <p>{selected.detail}</p>
        <footer><button type="button" onClick={() => setSelected(null)}>Close</button></footer>
      </section>
    </div>}
    {archiveOpen && <div className="user-notification-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setArchiveOpen(false) }}>
      <section className="user-notification-archive-modal" role="dialog" aria-modal="true" aria-labelledby="user-notification-archive-title">
        <header><div><h2 id="user-notification-archive-title">Archived notifications</h2><p>Messages you archived are kept here. Restore one to return it to your inbox.</p></div><button type="button" aria-label="Close archived notifications" onClick={() => setArchiveOpen(false)}>×</button></header>
        {archiveLoading ? <p className="user-notification-archive-empty">Loading archived messages…</p> : archivedItems.length ? <div className="user-notification-archive-list">{archivedItems.map(item => <article key={item.id}>
          <div><span className={`user-notification-icon ${item.notificationType === 'Announcement' ? 'tone-info' : 'tone-success'}`}><Icon name={item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-circle-check'} /></span><div><strong>{item.notificationTitle}</strong><small>{new Date(item.dateCreated).toLocaleString()} · {item.notificationType}</small><p>{item.notificationMessage}</p></div></div>
          {!preview && <button type="button" onClick={() => restore(item)}>Restore</button>}
        </article>)}</div> : <p className="user-notification-archive-empty">{preview ? 'Archived messages are available when you are signed in.' : 'No archived notifications yet.'}</p>}
      </section>
    </div>}
  </section>
}
