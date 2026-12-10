import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import { countUnreadNotifications } from '../../utils/notificationCounts'
import '../../styles/NotificationDialogs.css'

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

export default function NotificationsPage({ preview, notifications: previewItems, onRead: onPreviewRead, onMarkAllRead: onPreviewMarkAllRead, onClear: onPreviewClear, onLiveUnreadChange, onNavigate, query = '' }) {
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
  const [archiveActionId, setArchiveActionId] = useState(null)
  const notifications = preview
    ? [...previewItems].sort((left, right) => (Date.parse(right.time) || 0) - (Date.parse(left.time) || 0))
    : [...liveItems]
      .filter(item => !(item.notificationType === 'Announcement' && item.relatedEntityType === 'Announcement' && activeAnnouncements.some(announcement => announcement.announcementId === item.relatedEntityId)))
      .sort((left, right) => (Date.parse(right.dateCreated) || 0) - (Date.parse(left.dateCreated) || 0))
      .map(item => ({ id: item.id, title: item.notificationTitle, detail: item.notificationMessage, time: new Date(item.dateCreated).toLocaleString(), unread: !item.isRead, type: item.notificationType, tone: item.notificationType === 'Announcement' ? 'info' : 'success', icon: item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-circle-check', relatedEntityType: item.relatedEntityType, relatedEntityId: item.relatedEntityId }))
  const unreadCount = notifications.filter(item => item.unread).length
  const searchTerm = query.trim().toLocaleLowerCase()
  const visibleAnnouncements = [...activeAnnouncements].sort((left, right) => (Date.parse(right.datePublished) || 0) - (Date.parse(left.datePublished) || 0)).filter(item => `${item.announcementTitle} ${item.announcementMessage} ${item.announcementType}`.toLocaleLowerCase().includes(searchTerm))
  const visibleNotifications = notifications.filter(item => `${item.title} ${item.detail} ${item.type}`.toLocaleLowerCase().includes(searchTerm))
  const requiresDepositAction = item => item.relatedEntityType === 'Booking'
    && Number.isInteger(Number(item.relatedEntityId)) && Number(item.relatedEntityId) > 0
    && ['Booking approved · deposit required', 'Deposit receipt needs correction'].includes(item.title)
  const load = useCallback(async () => {
    if (preview) return
    setLoading(true); setError('')
    const [notificationsResult, announcementsResult] = await Promise.allSettled([
      apiRequest('/notifications/mine'),
      apiRequest('/notifications/announcements/active'),
    ])
    const notificationItems = notificationsResult.status === 'fulfilled' && Array.isArray(notificationsResult.value) ? notificationsResult.value : []
    const announcementItems = announcementsResult.status === 'fulfilled' && Array.isArray(announcementsResult.value) ? announcementsResult.value : []
    if (notificationsResult.status === 'fulfilled') {
      setLiveItems(notificationItems)
    } else {
      setError(notificationsResult.reason?.message || 'Could not load notifications.')
    }
    if (announcementsResult.status === 'fulfilled') {
      setActiveAnnouncements(announcementItems)
      setAnnouncementError('')
    } else {
      setActiveAnnouncements([])
      setAnnouncementError(announcementsResult.reason?.message || 'Could not load current announcements.')
    }
    onLiveUnreadChange?.(countUnreadNotifications(notificationItems, announcementItems))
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
    setArchiveActionId(item.id)
    try { await apiRequest(`/notifications/${item.id}/archive`, { method: 'PUT' }); setNotice('Notification archived.'); await load() }
    catch (problem) { setError(problem.message || 'Could not archive the notification.') }
    finally { setArchiveActionId(null) }
  }
  const archiveAnnouncement = async item => {
    setArchiveActionId(`announcement-${item.announcementId}`)
    try { await apiRequest(`/notifications/announcements/${item.announcementId}/archive`, { method: 'PUT' }); setNotice('Announcement archived from your notifications.'); await load() }
    catch (problem) { setError(problem.message || 'Could not archive the announcement.') }
    finally { setArchiveActionId(null) }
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

  const notificationActions = <div className="user-notifications-actions">
    <button type="button" onClick={openArchive}>Archived</button>
    <button type="button" onClick={markAll} disabled={!unreadCount}>Mark all as read</button>
    {preview && <button type="button" className="is-danger" onClick={onPreviewClear}>Clear preview</button>}
  </div>

  return <section className="user-notifications-page" aria-label="User notifications">
    {preview && <header className="user-notifications-heading is-preview">
      <div><p>Example updates only. Changes here are kept in this preview session.</p></div>
      {notificationActions}
    </header>}

    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}

    <section className="user-notification-list" aria-label="Notifications and announcements">
      {!preview && <div className="user-current-announcements-heading"><div><h3 id="current-announcements-title">Notifications</h3><p>Announcements and updates for your account.</p></div>{notificationActions}</div>}
      {!preview && visibleAnnouncements.map(item => <article className="user-notification-row" key={`announcement-${item.announcementId}`}>
        <span className="user-notification-icon tone-info"><Icon name="fa-bullhorn" /></span>
        <button className="user-notification-copy" type="button" onClick={() => setSelected({ id: item.announcementId, title: item.announcementTitle, detail: item.announcementMessage, time: new Date(item.datePublished).toLocaleString(), unread: false, type: item.announcementType || 'Announcement', tone: 'info', icon: 'fa-bullhorn', currentAnnouncement: true })}>
          <span className="user-notification-title"><strong>{item.announcementTitle}</strong><span className="user-announcement-current-label">Current</span></span>
          <span>{item.announcementMessage}</span>
        </button>
        <div className="user-notification-row-meta"><time>{new Date(item.datePublished).toLocaleDateString()}</time><button type="button" className="user-notification-archive is-icon-only" onClick={() => archiveAnnouncement(item)} disabled={archiveActionId === `announcement-${item.announcementId}`} aria-label={`Archive announcement: ${item.announcementTitle}`} title="Archive announcement"><Icon name="fa-box-archive" /></button></div>
      </article>)}
      {visibleNotifications.map(item => <article className={`user-notification-row ${item.unread ? 'is-unread' : ''}`} key={item.id}>
        <span className={`user-notification-icon tone-${item.tone}`}><Icon name={item.icon} /></span>
        <button className="user-notification-copy" type="button" onClick={() => { setSelected(item); if (item.unread) read(item) }} aria-label={`Read notification: ${item.title}`}>
          <span className="user-notification-title"><strong>{item.title}</strong>{requiresDepositAction(item) && <span className="user-notification-action-label">Receipt needed</span>}{item.unread && <span className="user-notification-unread-label">New</span>}</span><span>{item.detail}</span>
        </button>
        <div className="user-notification-row-meta"><time>{item.time}</time>{!preview && <button type="button" className="user-notification-archive is-icon-only" onClick={() => archive(item)} disabled={archiveActionId === item.id} aria-label={`Archive notification: ${item.title}`} title="Archive notification"><Icon name="fa-box-archive" /></button>}</div>
      </article>)}
      {!visibleAnnouncements.length && !visibleNotifications.length && <div className={`user-notifications-empty ${!loading ? 'is-empty-state' : 'is-loading-state'}`}>
        <span><Icon name={loading ? 'fa-spinner fa-spin' : searchTerm ? 'fa-magnifying-glass' : 'fa-bell-slash'} /></span><strong>{loading ? 'Loading notifications…' : searchTerm ? 'No matching notifications or announcements' : preview ? 'No preview notifications' : announcementError ? 'Announcements could not be loaded' : 'You’re all caught up'}</strong>
        <p>{searchTerm ? 'Try a different title or notification detail.' : preview ? 'Sample booking and facility updates will appear here in preview mode.' : announcementError ? announcementError : 'Booking updates and active announcements will appear here.'}</p>
      </div>}
    </section>
    {selected && <div className="user-notification-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelected(null) }}>
      <section className="user-notification-modal" role="dialog" aria-modal="true" aria-labelledby="user-notification-modal-title">
        <header><span className={`user-notification-icon tone-${selected.tone}`}><Icon name={selected.icon} /></span><div><small>{selected.type || 'Notification'}</small><time>{selected.time}</time></div><button type="button" aria-label="Close notification" onClick={() => setSelected(null)}>×</button></header>
        <h2 id="user-notification-modal-title">{selected.title}</h2>
        <p>{selected.detail}</p>
        <footer>{requiresDepositAction(selected) && <button type="button" className="user-notification-deposit-action" onClick={() => { const bookingId = Number(selected.relatedEntityId); setSelected(null); onNavigate?.('my-bookings', { bookingId }) }}>Upload receipt</button>}<button type="button" onClick={() => setSelected(null)}>Close</button></footer>
      </section>
    </div>}
    {archiveOpen && <div className="user-notification-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setArchiveOpen(false) }}>
      <section className="user-notification-archive-modal" role="dialog" aria-modal="true" aria-labelledby="user-notification-archive-title">
        <header><div><h2 id="user-notification-archive-title">Archived notifications</h2><p>Messages you archived are kept here. Restore one to return it to your inbox.</p></div><button type="button" aria-label="Close archived notifications" onClick={() => setArchiveOpen(false)}>×</button></header>
        {archiveLoading ? <p className="user-notification-archive-empty">Loading archived messages…</p> : archivedItems.length ? <div className="user-notification-archive-list">{archivedItems.map(item => <article key={item.id}>
          <div><span className={`user-notification-icon ${item.notificationType === 'Announcement' ? 'tone-info' : 'tone-success'}`}><Icon name={item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-circle-check'} /></span><div><strong>{item.notificationTitle}</strong><small>{new Date(item.dateCreated).toLocaleString()} · {item.notificationType}</small><p>{item.notificationMessage}</p></div></div>
          {!preview && <button type="button" onClick={() => restore(item)}>Restore</button>}
        </article>)}</div> : <div className="user-notification-archive-empty is-empty-state"><span className="empty-state-icon"><Icon name="fa-box-open" /></span><span>{preview ? 'Archived messages are available when you are signed in.' : 'No archived notifications yet.'}</span></div>}
      </section>
    </div>}
  </section>
}
