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
