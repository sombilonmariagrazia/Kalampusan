import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

export const previewNotifications = [
  {
    id: 'preview-booking-approved',
    tone: 'success',
    icon: 'fa-circle-check',
    title: 'Booking request approved',
    detail: 'Your organization booking for Kalampusan Gym is approved. Check My Bookings for the schedule.',
    time: 'Today · 9:15 AM',
    unread: true,
  },
  {
    id: 'preview-adviser-review',
    tone: 'info',
    icon: 'fa-user-check',
    title: 'Organization role verified',
    detail: 'Your adviser reviewed an organization membership request.',
    time: 'Yesterday',
    unread: true,
  },
  {
    id: 'preview-maintenance',
    tone: 'warning',
    icon: 'fa-triangle-exclamation',
    title: 'Gym availability advisory',
    detail: 'A scheduled facility check may affect upcoming booking slots. Review the calendar before submitting.',
    time: 'This week',
    unread: false,
  },
]

export default function NotificationsPage({ preview, notifications: previewItems, onRead: onPreviewRead, onMarkAllRead: onPreviewMarkAllRead, onClear: onPreviewClear, onLiveUnreadChange }) {
  const [liveItems, setLiveItems] = useState([])
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const notifications = preview ? previewItems : liveItems.map(item => ({ id: item.id, title: item.notificationTitle, detail: item.notificationMessage, time: new Date(item.dateCreated).toLocaleString(), unread: !item.isRead, tone: item.notificationType === 'Announcement' ? 'info' : 'success', icon: item.notificationType === 'Announcement' ? 'fa-bullhorn' : 'fa-circle-check' }))
  const unreadCount = notifications.filter(item => item.unread).length
  const load = useCallback(async () => {
    if (preview) return
    setLoading(true); setError('')
    try { const rows = await apiRequest('/notifications/mine'); const items = Array.isArray(rows) ? rows : []; setLiveItems(items); onLiveUnreadChange?.(items.filter(item => !item.isRead).length) }
    catch (problem) { setError(problem.message || 'Could not load notifications.') }
    finally { setLoading(false) }
  }, [preview, onLiveUnreadChange])
  useEffect(() => { load() }, [load])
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

  return <section className="user-notifications-page" aria-labelledby="user-notifications-title">
    <header className="user-notifications-heading">
      <div>
        <p className="workspace-eyebrow">MY ACCOUNT</p>
        <h2 id="user-notifications-title">Notifications</h2>
        <p>{preview ? 'Example updates only. Changes here are kept in this preview session.' : 'Announcements and booking updates sent to your account.'}</p>
      </div>
      {notifications.length > 0 && <div className="user-notifications-actions">
        <button type="button" onClick={markAll} disabled={!unreadCount}>Mark all as read</button>
        {preview && <button type="button" className="is-danger" onClick={onPreviewClear}>Clear preview</button>}
      </div>}
    </header>

    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}

    {notifications.length > 0 && <div className="user-notification-list">
      {notifications.map(item => <article className={`user-notification-row ${item.unread ? 'is-unread' : ''}`} key={item.id}>
        <span className={`user-notification-icon tone-${item.tone}`}><Icon name={item.icon} /></span>
        <button type="button" onClick={() => read(item)} aria-label={`${item.unread ? 'Mark as read: ' : ''}${item.title}`}>
          <strong>{item.title}</strong><span>{item.detail}</span>
        </button>
        <time>{item.time}</time>
        {item.unread && <span className="user-notification-unread-label">New</span>}
        {!preview && <button type="button" className="user-notification-archive" onClick={() => archive(item)}>Archive</button>}
      </article>)}
    </div>}

    {!notifications.length && <div className="user-notifications-empty">
      <span><Icon name="fa-bell-slash" /></span><strong>{loading ? 'Loading notifications…' : preview ? 'No preview notifications' : 'No new notifications'}</strong>
      <p>{preview ? 'Sample booking and facility updates will appear here in preview mode.' : 'When an announcement or booking update is sent to you, it will appear here.'}</p>
    </div>}
  </section>
}
