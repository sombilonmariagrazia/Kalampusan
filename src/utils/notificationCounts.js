export function countUnreadNotifications(notificationItems = [], activeAnnouncements = []) {
  const activeAnnouncementIds = new Set(
    activeAnnouncements.map(item => item.announcementId),
  )

  return notificationItems.filter(item =>
    !item.isRead && !(item.notificationType === 'Announcement'
      && item.relatedEntityType === 'Announcement'
      && activeAnnouncementIds.has(item.relatedEntityId)),
  ).length
}
