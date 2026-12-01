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

export default function NotificationsPage({ preview, notifications, onRead, onMarkAllRead, onClear }) {
  const unreadCount = notifications.filter(item => item.unread).length

  return <section className="user-notifications-page" aria-labelledby="user-notifications-title">
    <header className="user-notifications-heading">
      <div>
        <p className="workspace-eyebrow">MY ACCOUNT</p>
        <h2 id="user-notifications-title">Notifications</h2>
        <p>{preview
          ? 'Example updates only. Changes here are kept in this preview session.'
          : 'Booking and account updates will appear here when notifications are connected.'}</p>
      </div>
      {preview && notifications.length > 0 && <div className="user-notifications-actions">
        <button type="button" onClick={onMarkAllRead} disabled={!unreadCount}>Mark all as read</button>
        <button type="button" className="is-danger" onClick={onClear}>Clear preview</button>
      </div>}
    </header>

    {!preview && <div className="user-notifications-unavailable" role="status">
      <span><Icon name="fa-circle-info" /></span>
      <div><strong>Notifications aren’t connected yet</strong><p>The API does not currently provide a notification feed, so no live updates are shown here.</p></div>
    </div>}

    {preview && notifications.length > 0 && <div className="user-notification-list">
      {notifications.map(item => <article className={`user-notification-row ${item.unread ? 'is-unread' : ''}`} key={item.id}>
        <span className={`user-notification-icon tone-${item.tone}`}><Icon name={item.icon} /></span>
        <button type="button" onClick={() => onRead(item.id)} aria-label={`${item.unread ? 'Mark as read: ' : ''}${item.title}`}>
          <strong>{item.title}</strong><span>{item.detail}</span>
        </button>
        <time>{item.time}</time>
        {item.unread && <span className="user-notification-unread-label">New</span>}
      </article>)}
    </div>}

    {preview && notifications.length === 0 && <div className="user-notifications-empty">
      <span><Icon name="fa-bell-slash" /></span><strong>No preview notifications</strong>
      <p>Sample booking and facility updates will appear here in preview mode.</p>
    </div>}
  </section>
}
