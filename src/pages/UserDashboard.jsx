import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import RefreshIconButton from '../components/RefreshIconButton'
import ProfilePhotoViewer from '../components/ProfilePhotoViewer'
import FacilityCalendar from '../components/FacilityCalendar'
import { previewNotifications } from './user/previewNotifications'
import { fetchApiAsset, apiRequest } from '../services/authApi'
import { countUnreadNotifications } from '../utils/notificationCounts'
import '../styles/Dashboard.css'
import '../styles/UserDashboard.css'
import '../styles/DashboardTypography.css'

const Profile = lazy(() => import('../components/Profile'))
const NotificationsPage = lazy(() => import('./user/NotificationsPage'))
const BookingDetailsPage = lazy(() => import('./user/BookingDetailsPage'))
const MyBookingsPage = lazy(() => import('./user/MyBookingsPage'))

const userSections = [
  { id: 'overview', label: 'Home', icon: 'fa-house' },
  { id: 'calendar', label: 'Calendar', icon: 'fa-calendar-days' },
  { id: 'book', label: 'Book', icon: 'fa-circle-plus' },
  { id: 'my-bookings', label: 'My Bookings', icon: 'fa-clipboard-list' },
  { id: 'feedback', label: 'Review & Feedback', icon: 'fa-toolbox' },
  { id: 'notifications', label: 'Notifications', icon: 'fa-bell' },
  { id: 'about', label: 'About', icon: 'fa-circle-info' },
  { id: 'profile', label: 'Profile', icon: 'fa-user' },
]

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

function displayOrganizationRole(role = '') {
  const normalized = role.toLowerCase()
  if (normalized === 'leader' || normalized === 'president') return 'President'
  if (normalized === 'assistant' || normalized === 'vice president') return 'Vice President'
  return role
}

function statusClass(status = '') {
  const value = status.toLowerCase()
  if (['active', 'verified', 'available', 'published', 'completed', 'approved'].some(word => value.includes(word))) return 'success'
  if (['progress', 'review', 'unread', 'new', 'reported', 'submitted', 'pending', 'deposit'].some(word => value.includes(word))) return 'warning'
  if (['correction', 'rejected', 'inactive', 'cancelled'].some(word => value.includes(word))) return 'danger'
  return 'neutral'
}

function bookingStatusLabel(status = '') {
  if (status === 'AwaitingDeposit') return 'Awaiting'
  return status.replace(/([a-z])([A-Z])/g, '$1 $2')
}

const sampleBookings = [
  { title: 'Stress and Anxiety Management Seminar', date: 'Nov 12, 2026 · Completed event', organization: 'CTUAC Peer Facilitator', status: 'Completed' },
  { title: 'COTE Academic Convocation 2026', date: 'Dec 2, 2026 · 8:00 AM – 12:00 PM', organization: 'COTE Department', status: 'Approved' },
  { title: 'Badminton Tryouts', date: 'Dec 8, 2026 · 3:00 PM – 6:00 PM', organization: 'Athletics Office', status: 'Pending' },
]

const initialFeedbackRecords = [
  { id: 'FB-104', status: 'Pending Review', title: 'Request: Extend evening operating hours', detail: 'We are reviewing the feasibility of extending gym hours until 10 PM.', date: 'Just now' },
  { id: 'FB-103', status: 'Reviewed', title: 'Great session, but water fountain was empty', detail: 'Thank you for your feedback. We will assess the water coolers and refill before peak hours.', date: 'Oct 23, 2026' },
  { id: 'FB-102', status: 'Implemented', title: 'Suggestion: Add more yoga mats', detail: 'We have ordered 20 additional premium yoga mats based on your request.', date: 'Oct 15, 2026' },
]

const previewCalendarEvents = [
  { date: '2026-09-29', title: 'Court Maintenance', type: 'blocked', detail: 'Court maintenance · Facility unavailable' },
  { date: '2026-10-05', title: 'Intramurals Prep', type: 'approved', detail: 'Approved booking · Campus Recreation' },
  { date: '2026-10-12', title: 'Stress & Anxiety Management Seminar', type: 'approved', detail: 'Approved booking · CTUAC Peer Facilitator' },
  { date: '2026-10-14', title: 'CTU Basketball Practice', type: 'ongoing', detail: 'Ongoing activity · Athletics Office' },
  { date: '2026-10-16', title: 'Basketball General Practice', type: 'pending', detail: 'Pending request · Athletics Office' },
  { date: '2026-10-27', title: 'COTE Academic Convocation', type: 'approved', detail: 'Approved booking · COTE Department' },
  { date: '2026-12-02', title: 'COTE Academic Convocation 2026', type: 'approved', detail: 'Approved booking · COTE Department' },
  { date: '2026-12-08', title: 'Badminton Tryouts', type: 'pending', detail: 'Pending request · Athletics Office' },
]

const campusPhotos = [
  { src: '/images/dashboard-thumbs/gym-entrance.jpg', fullSrc: '/images/gym-entrance.jpg', alt: 'Entrance to the CTU Argao gym', title: 'Gym entrance', detail: 'CTU Argao Campus' },
  { src: '/images/dashboard-thumbs/gym-interior.jpg', fullSrc: '/images/gym-interior.jpg', alt: 'The gym set up with chairs for a campus event', title: 'Inside the gym', detail: 'Ready for campus events' },
  { src: '/images/dashboard-thumbs/cyber-days-2026.jpg', fullSrc: '/images/cyber-days-2026.jpg', alt: 'Students and faculty at Cyber Days 2026', title: 'Cyber Days 2026', detail: 'November 24–25' },
]


function UserOverview({ user, preview, onNavigate, announcements = [] }) {
  const [monthName] = useState(() => new Date().toLocaleDateString('en-US', { month: 'long' }))
  const [liveBookings, setLiveBookings] = useState([])
  const [bookingsLoading, setBookingsLoading] = useState(!preview)
  const [bookingsError, setBookingsError] = useState('')
  const [liveCampusPhotos, setLiveCampusPhotos] = useState([])
  const [campusPhotosLoaded, setCampusPhotosLoaded] = useState(false)
  const [shouldLoadGallery, setShouldLoadGallery] = useState(false)
  const galleryPhotos = preview ? campusPhotos : campusPhotosLoaded ? liveCampusPhotos : []
  const campusGalleryRef = useRef(null)
  const campusGallerySectionRef = useRef(null)
  const campusPhotoDialogRef = useRef(null)
  const campusPhotoOpenerRef = useRef(null)
  const campusPhotoWasOpenRef = useRef(false)
  const focusDialogOnOpenRef = useRef(false)
  const [openCampusPhotoIndex, setOpenCampusPhotoIndex] = useState(null)
  useEffect(() => {
    if (preview || shouldLoadGallery) return undefined
    const section = campusGallerySectionRef.current
    if (!section || !('IntersectionObserver' in window)) {
      setShouldLoadGallery(true)
      return undefined
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setShouldLoadGallery(true)
        observer.disconnect()
      }
    }, { rootMargin: '300px 0px' })
    observer.observe(section)
    return () => observer.disconnect()
  }, [preview, shouldLoadGallery])
  useEffect(() => {
    if (preview || !shouldLoadGallery) return undefined
    let active = true
    let objectUrls = []
    const loadHighlights = async () => {
      try {
        const records = await apiRequest('/dashboard/highlights')
        const loaded = await Promise.all((Array.isArray(records) ? records : []).map(async item => {
          const imageUrl = await fetchApiAsset(`/dashboard/highlights/${item.dashboardHighlightId}/image`)
          objectUrls.push(imageUrl)
          return { src: imageUrl, fullSrc: imageUrl, alt: item.altText, title: item.title, detail: item.description || 'Argao Campus' }
        }))
        if (!active) { objectUrls.forEach(url => URL.revokeObjectURL(url)); return }
        setLiveCampusPhotos(loaded); setCampusPhotosLoaded(true)
      } catch {
        objectUrls.forEach(url => URL.revokeObjectURL(url))
        if (active) { setLiveCampusPhotos(campusPhotos); setCampusPhotosLoaded(true) }
      }
    }
    loadHighlights()
    return () => { active = false; objectUrls.forEach(url => URL.revokeObjectURL(url)) }
  }, [preview, shouldLoadGallery])
  useEffect(() => {
    if (preview) return
    let active = true
    apiRequest('/bookings/mine')
      .then(items => { if (active) setLiveBookings(Array.isArray(items) ? items : []) })
      .catch(error => { if (active) setBookingsError(error.message || 'Could not load booking information.') })
      .finally(() => { if (active) setBookingsLoading(false) })
    return () => { active = false }
  }, [preview])

  useEffect(() => {
    if (openCampusPhotoIndex === null) {
      if (campusPhotoWasOpenRef.current) {
        campusPhotoWasOpenRef.current = false
        campusPhotoOpenerRef.current?.focus()
      }
      return undefined
    }

    campusPhotoWasOpenRef.current = true
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    let focusFrame
    if (focusDialogOnOpenRef.current) {
      focusDialogOnOpenRef.current = false
      focusFrame = window.requestAnimationFrame(() => campusPhotoDialogRef.current?.focus())
    }
    const handlePhotoKeys = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        setOpenCampusPhotoIndex(null)
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault()
        setOpenCampusPhotoIndex(index => (index + galleryPhotos.length - 1) % galleryPhotos.length)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setOpenCampusPhotoIndex(index => (index + 1) % galleryPhotos.length)
      }
    }
    window.addEventListener('keydown', handlePhotoKeys)
    return () => {
      window.removeEventListener('keydown', handlePhotoKeys)
      document.body.style.overflow = previousOverflow
      if (focusFrame) window.cancelAnimationFrame(focusFrame)
    }
  }, [openCampusPhotoIndex, galleryPhotos.length])
  const pendingCount = liveBookings.filter(booking => ['Submitted', 'UnderReview', 'NeedsCorrection'].includes(booking.bookingStatus)).length
  const now = new Date()
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  const currentMonth = today.slice(0, 7)
  const getSchedules = booking => booking.schedules?.length ? booking.schedules : booking.schedule ? [booking.schedule] : []
  const upcomingCount = liveBookings.filter(booking => {
    if (!['Approved', 'Confirmed', 'Ready'].includes(booking.bookingStatus)) return false
    return getSchedules(booking).some(schedule => (schedule.scheduleDate || schedule.ScheduleDate || '').slice(0, 10) >= today)
  }).length
  const monthlyCount = liveBookings.filter(booking => getSchedules(booking).some(schedule => (schedule.scheduleDate || schedule.ScheduleDate || '').slice(0, 7) === currentMonth)).length
  const scrollCampusGallery = direction => campusGalleryRef.current?.scrollBy({ left: direction * 420, behavior: 'smooth' })
  const showCampusPhoto = (index, event) => {
    campusPhotoOpenerRef.current = event.currentTarget
    focusDialogOnOpenRef.current = true
    setOpenCampusPhotoIndex(index)
  }
  const trapCampusPhotoFocus = event => {
    if (event.key !== 'Tab' || !campusPhotoDialogRef.current) return
    const focusable = [...campusPhotoDialogRef.current.querySelectorAll('button:not(:disabled)')]
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === campusPhotoDialogRef.current)) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }
  return <div className="user-home-content">
    <section className="user-welcome-card">
      <div><h2>Welcome back, {user.fullName.split(' ')[0]}!</h2><p>Check CTU Argao Gym availability and track your requests.</p></div>
      <button onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Book Now</button>
    </section>

    <section className="user-campus-gallery" aria-labelledby="user-campus-gallery-title" ref={campusGallerySectionRef}>
      <div className="user-campus-gallery-heading">
        <div><h2 id="user-campus-gallery-title">Around the Kalampusan Gym</h2><p>A look at the gym and campus events at CTU Argao.</p></div>
        <div className="user-campus-gallery-controls">
          <span><Icon name="fa-location-dot" /> Argao Campus</span>
          <button type="button" aria-label="Scroll photos left" onClick={() => scrollCampusGallery(-1)}><Icon name="fa-chevron-left" /></button>
          <button type="button" aria-label="Scroll photos right" onClick={() => scrollCampusGallery(1)}><Icon name="fa-chevron-right" /></button>
        </div>
      </div>
      <div className="user-campus-gallery-grid" ref={campusGalleryRef}>
        {galleryPhotos.map((photo, index) => <article className={`user-campus-photo${index === 0 ? ' user-campus-photo-entrance' : ''}`} key={photo.src}>
          <button type="button" className="user-campus-photo-open" onClick={event => showCampusPhoto(index, event)} aria-label={`Enlarge photo: ${photo.title}, ${photo.detail}`}>
            <img src={photo.src} alt={photo.alt} width="800" height="600" loading="lazy" decoding="async" />
          </button>
          <div><strong>{photo.title}</strong><span>{photo.detail}</span></div>
        </article>)}
      </div>
      {openCampusPhotoIndex !== null && galleryPhotos[openCampusPhotoIndex] && <div className="user-campus-lightbox-backdrop" onClick={event => { if (event.target === event.currentTarget) setOpenCampusPhotoIndex(null) }}>
        <section className="user-campus-lightbox" role="dialog" aria-modal="true" aria-label={`${galleryPhotos[openCampusPhotoIndex].title} photo`} tabIndex={-1} ref={campusPhotoDialogRef} onKeyDown={trapCampusPhotoFocus}>
          <button type="button" className="user-campus-lightbox-close" onClick={() => setOpenCampusPhotoIndex(null)} aria-label="Close photo">×</button>
          <div className="user-campus-lightbox-media">
            <button type="button" className="user-campus-lightbox-arrow is-previous" onClick={() => setOpenCampusPhotoIndex(index => (index + galleryPhotos.length - 1) % galleryPhotos.length)} aria-label="Previous photo"><Icon name="fa-chevron-left" /></button>
            <img src={galleryPhotos[openCampusPhotoIndex].fullSrc} alt={galleryPhotos[openCampusPhotoIndex].alt} width="2048" height="1536" decoding="async" />
            <button type="button" className="user-campus-lightbox-arrow is-next" onClick={() => setOpenCampusPhotoIndex(index => (index + 1) % galleryPhotos.length)} aria-label="Next photo"><Icon name="fa-chevron-right" /></button>
          </div>
          <div className="user-campus-lightbox-caption"><strong>{galleryPhotos[openCampusPhotoIndex].title}</strong><span>{galleryPhotos[openCampusPhotoIndex].detail}</span></div>
        </section>
      </div>}
    </section>

    <section className="user-stat-grid" aria-label="Booking summary">
      <article className="user-stat-card"><p>Upcoming Bookings</p><strong className="user-stat-green">{preview ? '1 Active' : bookingsLoading ? '…' : `${upcomingCount} Active`}</strong><small>{preview ? 'Next event: Dec 2' : bookingsError || 'Confirmed future reservations'}</small></article>
      <article className="user-stat-card"><p>Pending Requests</p><strong className="user-stat-gold">{preview ? '2 Requests' : bookingsLoading ? '…' : `${pendingCount} Requests`}</strong><small>{preview ? 'Awaiting staff review' : 'Awaiting staff review'}</small></article>
      <article className="user-stat-card"><p>Your Bookings This Month</p><strong className="user-stat-blue">{preview ? '2 Bookings' : bookingsLoading ? '…' : `${monthlyCount} Bookings`}</strong><small>{preview ? `Your events scheduled in ${monthName}` : `Your events scheduled in ${monthName}`}</small></article>
      <article className="user-stat-card"><p>All Booking Requests</p><strong className="user-stat-green">{preview ? `${sampleBookings.length} Requests` : bookingsLoading ? '…' : `${liveBookings.length} Requests`}</strong><small>Every request you have submitted</small></article>
    </section>

    <section className="user-home-lower-grid">
      <article className="workspace-panel user-bookings-panel">
        <div className="user-panel-heading"><h2>My Recent Bookings</h2><button onClick={() => onNavigate('my-bookings')}>View All</button></div>
        {preview ? <div className="user-booking-list">{sampleBookings.map(booking => <div className="user-booking-item" key={booking.title}>
          <div className="user-booking-info"><strong>{booking.title}</strong><span><span>{booking.date}</span><i /> <b>{booking.organization}</b></span></div>
          <span className={`user-booking-status user-status-${statusClass(booking.status)}`}>{bookingStatusLabel(booking.status)}</span>
        </div>)}</div> : bookingsLoading ? <div className="user-home-empty is-loading-state" role="status"><Icon name="fa-spinner fa-spin" /><strong>Loading bookings…</strong></div> : liveBookings.length ? <div className="user-booking-list">{liveBookings.slice(0, 3).map(booking => <div className="user-booking-item" key={booking.bookingId}><div className="user-booking-info"><strong>{booking.bookingTitle}</strong><span><span>{booking.schedule?.scheduleDate}</span><i /> <b>{booking.organizationDepartment || booking.bookingFor}</b></span></div><span className={`user-booking-status user-status-${statusClass(booking.bookingStatus)}`}>{bookingStatusLabel(booking.bookingStatus)}</span></div>)}</div> : <div className="user-home-empty"><Icon name="fa-calendar-check" /><strong>{bookingsError ? 'Bookings unavailable' : 'No bookings yet'}</strong><span>{bookingsError || 'Your submitted booking requests will show here.'}</span></div>}
      </article>

      <article className="workspace-panel user-announcements-panel">
        <h2>Announcements & Advisories</h2>
        {preview ? <div className="user-announcement-list">
          <div className="user-announcement-card"><div><span className="announcement-tag tag-maintenance">Maintenance</span><small>Today</small></div><strong>Gym Floor Repainting Schedule</strong><p>The facility will undergo maintenance and repainting. Bookings may be suspended during the work.</p></div>
          <div className="user-announcement-card"><div><span className="announcement-tag tag-advisory">Advisory</span><small>Today</small></div><strong>Equipment Security Protocol</strong><p>Please sign the equipment log before and after using school gear.</p></div>
        </div> : announcements.length ? <div className="user-announcement-list">{announcements.slice(0, 3).map(item => <button type="button" className="user-announcement-card" key={item.announcementId} onClick={() => onNavigate('notifications')}><div><span className="announcement-tag tag-advisory">Announcement</span><small>{new Date(item.datePublished).toLocaleDateString()}</small></div><strong>{item.announcementTitle}</strong><p>{item.announcementMessage}</p></button>)}</div> : <div className="user-home-empty"><Icon name="fa-bullhorn" /><strong>No announcements yet</strong><span>Campus advisories will appear here.</span></div>}
      </article>
    </section>
  </div>
}


function UserOrganizations({ user, preview, embedded = false }) {
  const [memberships, setMemberships] = useState([])
  const [organizations, setOrganizations] = useState([])
  const [adviserRequests, setAdviserRequests] = useState([])
  const [organizationId, setOrganizationId] = useState('')
  const [adviserOrganizationId, setAdviserOrganizationId] = useState('')
  const [requestedRole, setRequestedRole] = useState('Vice President')
  const [loading, setLoading] = useState(!preview)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const isFaculty = ['FacultyStaff', 'Faculty / Staff'].includes(user.accountType)
  const hasPendingAdviserApplication = memberships.some(item => item.requestedRole === 'Adviser' && item.status === 'Pending')

  const fetchOrganizationData = useCallback(async () => {
    const [myMemberships, catalog] = await Promise.all([apiRequest('/organizations/mine'), apiRequest('/organizations')])
    let requests = []
    let adviserError = ''
    if (isFaculty) {
      try {
        const response = await apiRequest('/organizations/adviser/requests')
        requests = Array.isArray(response) ? response : []
      } catch (requestError) {
        if (!/forbid|authorized|403/i.test(requestError.message)) adviserError = requestError.message
      }
    }
    return {
      memberships: Array.isArray(myMemberships) ? myMemberships : [],
      organizations: Array.isArray(catalog) ? catalog : [],
      adviserRequests: requests,
      adviserError,
    }
  }, [isFaculty])

  const applyOrganizationData = data => {
    setMemberships(data.memberships)
    setOrganizations(data.organizations)
    setAdviserRequests(data.adviserRequests)
    if (data.adviserError) setError(data.adviserError)
  }

  const load = useCallback(async (showLoading = false) => {
    if (showLoading) { setLoading(true); setError('') }
    try { applyOrganizationData(await fetchOrganizationData()) }
    catch (loadError) { setError(loadError.message || 'Could not load organization information.') }
    finally { setLoading(false) }
  }, [fetchOrganizationData])

  useEffect(() => {
    if (preview) return
    let active = true
    fetchOrganizationData()
      .then(data => { if (active) applyOrganizationData(data) })
      .catch(loadError => { if (active) setError(loadError.message || 'Could not load organization information.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [fetchOrganizationData, preview])

  const submitMembership = async event => {
    event.preventDefault(); setSaving(true); setNotice(''); setError('')
    try {
      await apiRequest(`/organizations/${organizationId}/membership-requests`, { method: 'POST', body: { requestedRole } })
      setNotice('Request sent. It will remain pending until a faculty adviser reviews it.')
      await load(true)
    } catch (requestError) { setError(requestError.message || 'Could not submit membership request.') }
    finally { setSaving(false) }
  }

  const reviewMembership = async (requestId, decision) => {
    setSaving(true); setNotice(''); setError('')
    try {
      await apiRequest(`/organizations/adviser/requests/${requestId}/decision`, { method: 'POST', body: { decision } })
      setNotice(`Membership request ${decision === 'approve' ? 'approved' : 'rejected'}.`)
      await load()
    } catch (reviewError) { setError(reviewError.message || 'Could not update this request.') }
    finally { setSaving(false) }
  }

  const submitAdviserApplication = async event => {
    event.preventDefault(); setSaving(true); setNotice(''); setError('')
    try {
      await apiRequest('/organizations/adviser-requests', { method: 'POST', body: { organizationId: Number(adviserOrganizationId) } })
      setAdviserOrganizationId('')
      setNotice('Adviser application sent to the administrator for review.')
      await load()
    } catch (requestError) { setError(requestError.message || 'Could not submit the adviser application.') }
    finally { setSaving(false) }
  }

  return <>
    {!embedded && <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>My Organization</h1><p>Students may belong to one listed organization and request one role: President or Vice President.</p></div><RefreshIconButton label="Refresh organization access" onClick={() => load(true)} disabled={loading} /></div>}
    {embedded && <div className="user-profile-organization-heading"><div><h3>Organization Access</h3><p>{isFaculty ? 'Faculty adviser applications and assignments' : 'Student membership and gym booking eligibility'}</p></div><RefreshIconButton label="Refresh organization access" onClick={() => load(true)} disabled={loading} /></div>}
    {preview ? <div className="user-home-empty"><strong>One organization at a time</strong><span>Students may request President or Vice President for a listed organization. Its faculty adviser approves the role before organization booking is enabled.</span></div> : <>
      {notice && <p className="user-membership-notice success" role="status">{notice}</p>}{error && <p className="user-membership-notice error" role="alert">{error}</p>}
      {loading ? <div className="user-home-empty"><span>Loading membership information…</span></div> : <>
        {!isFaculty && !memberships.some(item => ['pending', 'active'].includes(String(item.status || '').toLowerCase())) && <section className="workspace-panel user-membership-panel"><header><h2>Request an organization role</h2><p>Choose a listed organization and apply as its President or Vice President. Its active faculty adviser must approve your request before you can book the gym for it.</p></header>
          <form className="user-membership-request-form" onSubmit={submitMembership}>
            <label className="user-form-field"><span>Organization</span><select value={organizationId} onChange={event => setOrganizationId(event.target.value)} required><option value="">Choose an organization</option>{organizations.filter(item => item.hasAdviser).map(item => <option key={item.organizationId} value={item.organizationId}>{item.organizationName}{item.organizationScope === 'CampusWide' ? ' · Campus-wide' : item.collegeName ? ` · ${item.collegeName}` : ''}</option>)}</select>{!organizations.some(item => item.hasAdviser) && <small className="user-field-help">No organization with an active adviser is available yet. Ask an admin to add your organization and assign its adviser.</small>}</label>
            <label className="user-form-field"><span>Applying as</span><select value={requestedRole} onChange={event => setRequestedRole(event.target.value)}><option>President</option><option>Vice President</option></select></label>
            <button className="workspace-primary-button" type="submit" disabled={saving || !organizationId || !organizations.some(item => String(item.organizationId) === String(organizationId) && item.hasAdviser)}><Icon name="fa-paper-plane" /> Send request</button>
          </form>
          <small className="user-field-help">Students may have one pending request or one active organization membership at a time. Each organization can have one active President and one active Vice President.</small>
        </section>}

        {isFaculty && <section className="workspace-panel user-membership-panel"><header><h2>Apply to be an organization adviser</h2><p>Send your request to an administrator. If approved, they can assign you as the active adviser for that organization.</p></header>
          <form className="user-membership-request-form user-adviser-request-form" onSubmit={submitAdviserApplication}>
            <label className="user-form-field"><span>Organization</span><select value={adviserOrganizationId} onChange={event => setAdviserOrganizationId(event.target.value)} required disabled={hasPendingAdviserApplication}><option value="">Choose an organization</option>{organizations.filter(item => !memberships.some(application => application.requestedRole === 'Adviser' && application.organizationId === item.organizationId && application.status === 'Approved')).map(item => <option key={item.organizationId} value={item.organizationId}>{item.organizationName}{item.organizationScope === 'CampusWide' ? ' · Campus-wide' : item.collegeName ? ` · ${item.collegeName}` : ''}</option>)}</select></label>
            <button className="workspace-primary-button" type="submit" disabled={saving || hasPendingAdviserApplication || !adviserOrganizationId}>{saving ? 'Sending…' : hasPendingAdviserApplication ? 'Application pending' : 'Request adviser role'}</button>
          </form>
          <small className="user-field-help">Administrator approval makes you eligible for assignment; it does not assign you automatically.</small>
        </section>}

        <section className="workspace-panel user-membership-panel"><header><h2>{isFaculty ? 'My adviser applications' : 'My organization membership'}</h2><p>{isFaculty ? 'Track administrator decisions on your faculty adviser applications.' : 'Only one organization membership is allowed. Active, adviser-approved President or Vice President status enables gym booking for that organization.'}</p></header>
          {memberships.length ? <div className="user-membership-list">{memberships.map(item => <article key={item.membershipRequestId}><div><strong>{item.organizationName}</strong><span>Applied as {displayOrganizationRole(item.requestedRole)} · {new Date(item.requestedAtUtc).toLocaleDateString()}</span>{item.adviserNote && <small>{isFaculty && item.requestedRole === 'Adviser' ? 'Admin note: ' : 'Adviser note: '}{item.adviserNote}</small>}</div><span className={`user-booking-status user-status-${statusClass(item.status)}`}>{item.status}</span></article>)}</div> : <div className="user-home-empty"><span className="empty-state-icon"><Icon name="fa-users" /></span><strong>{isFaculty ? 'No adviser applications yet' : 'No organization request yet'}</strong><span>{isFaculty ? 'Your adviser applications and administrator decisions will appear here.' : 'Your one organization request and adviser’s decision will appear here.'}</span></div>}
        </section>

        {isFaculty && <section className="workspace-panel user-membership-panel"><header><h2>Pending membership approvals</h2><p>Review the student’s requested role for an organization assigned to you.</p></header>
          {adviserRequests.length ? <div className="user-membership-list">{adviserRequests.map(item => <article key={item.membershipRequestId}><div><strong>{item.studentName} · {displayOrganizationRole(item.requestedRole)}</strong><span>{item.organizationName} · {item.programDepartment || 'Program not listed'} · {item.email}</span><small>Requested {new Date(item.requestedAtUtc).toLocaleDateString()}</small></div><div className="user-membership-actions"><button type="button" onClick={() => reviewMembership(item.membershipRequestId, 'approve')} disabled={saving}>Approve</button><button type="button" onClick={() => reviewMembership(item.membershipRequestId, 'reject')} disabled={saving}>Reject</button></div></article>)}</div> : <div className="user-home-empty"><span className="empty-state-icon"><Icon name="fa-user-group" /></span><strong>No pending requests</strong><span>New membership requests for your organizations will appear here.</span></div>}
        </section>}
      </>}
    </>}
  </>
}

function UserAbout({ onNavigate }) {
  return <div className="user-about-page">
    <section className="user-about-hero">
      <span className="user-about-hero-icon"><Icon name="fa-building-columns" /></span>
      <div><p className="workspace-eyebrow">CTU ARGAO CAMPUS</p><h2>About KALAMPUSAN</h2><p>A gym booking and facility management portal for the Kalampusan Gym.</p></div>
      <button type="button" onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Start a booking</button>
    </section>

    <section className="user-about-purpose">
      <h2>What you can do here</h2>
      <p>Check the booking process, send a request to use the gym, and follow its review status from one place. Every request needs staff approval before it is confirmed.</p>
    </section>

    <section className="user-about-cards" aria-label="Who can book">
      <article><span><Icon name="fa-people-group" /></span><h3>School organizations</h3><p>Organization bookings are free and prioritized. Student Presidents or Vice Presidents may request a booking for their organization after their faculty adviser approves their role.</p></article>
      <article><span><Icon name="fa-chalkboard-user" /></span><h3>Faculty &amp; Staff</h3><p>Faculty and staff can submit requests for department use or personal use. Personal-use requests follow the applicable outsider fee.</p></article>
      <article><span><Icon name="fa-user" /></span><h3>Outsiders</h3><p>Outsider requests are reviewed by staff. If approved, the fee is ₱15,000 per 4-hour period and can be paid in person at the campus cashier or through the official campus GCash instructions.</p></article>
    </section>

    <section className="user-about-steps">
      <h2>Booking at a glance</h2>
      <ol>
        <li><span>1</span><div><strong>Prepare your request</strong><p>Submit event details at least two days before the event.</p></div></li>
        <li><span>2</span><div><strong>Wait for review</strong><p>Admin or staff review the request. It is not confirmed until it is approved.</p></div></li>
        <li><span>3</span><div><strong>Follow payment instructions</strong><p>If a fee applies, pay at the campus cashier or through the official campus GCash instructions after approval. Submit the receipt or transaction proof; Admin verifies it before confirming the booking.</p></div></li>
      </ol>
    </section>
  </div>
}

function UserCalendar({ onNavigate, preview }) {
  const [month, setMonth] = useState(() => preview ? new Date(2026, 9, 1) : new Date(new Date().getFullYear(), new Date().getMonth(), 1))
  const [filter, setFilter] = useState('all')
  const [selectedDate, setSelectedDate] = useState('')
  const [liveEvents, setLiveEvents] = useState([])
  const [calendarLoading, setCalendarLoading] = useState(!preview)
  const [calendarError, setCalendarError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const events = preview ? previewCalendarEvents : liveEvents.map(event => ({ ...event, title: `${event.isSetup ? 'Setup · ' : ''}${event.title}`, detail: `${event.status} · ${event.detail}` }))
  const eventTypes = [
    { id: 'approved', label: 'Approved Bookings' },
    { id: 'pending', label: 'Pending Requests' },
    { id: 'ongoing', label: 'Ongoing Activity' },
    { id: 'blocked', label: 'Blocked/Maintenance' },
  ]
  const toDateKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const shiftMonth = amount => { setSelectedDate(''); setMonth(current => new Date(current.getFullYear(), current.getMonth() + amount, 1)) }
  const goToToday = () => { const now = new Date(); setMonth(new Date(now.getFullYear(), now.getMonth(), 1)); setSelectedDate(toDateKey(now)) }

  useEffect(() => {
    if (preview) return undefined
    let active = true
    const first = new Date(month.getFullYear(), month.getMonth(), 1)
    first.setDate(first.getDate() - first.getDay())
    const last = new Date(month.getFullYear(), month.getMonth() + 1, 0)
    last.setDate(last.getDate() + (6 - last.getDay()))
    const from = toDateKey(first)
    const to = toDateKey(last)
    setCalendarLoading(true)
    setCalendarError('')
    apiRequest(`/bookings/calendar?startDate=${from}&endDate=${to}`)
      .then(items => { if (active) setLiveEvents(Array.isArray(items) ? items : []) })
      .catch(problem => { if (active) setCalendarError(problem.message || 'Could not load live booking schedules.') })
      .finally(() => { if (active) setCalendarLoading(false) })
    return () => { active = false }
  }, [preview, month, reloadKey])

  return <section className="user-calendar-page" aria-label="Gym scheduling calendar">
    <FacilityCalendar month={month} onShiftMonth={shiftMonth} onToday={goToToday} events={events} selectedDate={selectedDate} onSelectDate={setSelectedDate} eventFilter={filter} label="Gym scheduling calendar" actions={<><label className="user-calendar-filter"><select aria-label="Filter calendar events" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Filter: All Bookings</option>{eventTypes.map(type => <option key={type.id} value={type.id}>{type.label}</option>)}</select><Icon name="fa-chevron-down" /></label><button type="button" className="workspace-primary-button" onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Reserve Slot</button></>} legend={eventTypes.map(type => <span key={type.id}><i className={`legend-${type.id}`} />{type.label}</span>)}>
      <p className="user-calendar-reminder"><Icon name="fa-circle-info" /><span><strong>Booking reminder:</strong> Please reserve your slot at least 2 days (48 hours) before your event.</span></p>
      {!preview && <p className="user-calendar-tip" role={calendarError ? 'alert' : 'status'}><Icon name={calendarError ? 'fa-triangle-exclamation' : 'fa-circle-info'} /><span>{calendarError || (calendarLoading ? 'Loading live booking schedules…' : 'Live gym reservations and active maintenance blocks for this calendar range.')}{calendarError && <> <button type="button" className="workspace-secondary-button" onClick={() => setReloadKey(key => key + 1)}>Retry</button></>}</span></p>}
      <p className="user-calendar-tip"><Icon name="fa-circle-info" /><span><strong>Scheduling tip:</strong> Select a date with an event or maintenance block to view its details.</span></p>
    </FacilityCalendar>
  </section>
}

function UserFeedback({ onNavigate, preview }) {
  const [feedbacks, setFeedbacks] = useState(() => preview ? initialFeedbackRecords : [])
  const [loadingFeedback, setLoadingFeedback] = useState(!preview)
  const [bookingHistory, setBookingHistory] = useState({ loading: !preview, hasBookings: preview, error: '' })
  const [submittingFeedback, setSubmittingFeedback] = useState(false)
  const [replyDrafts, setReplyDrafts] = useState({})
  const [replyingTo, setReplyingTo] = useState(null)
  const [form, setForm] = useState({
    type: '',
    experience: 'Excellent',
    cleanliness: 'Very Clean',
    details: preview ? 'The gym was well-ventilated today. The basketball hoops were perfectly aligned, and the floor was clean. However, the water fountain near the entrance was out of order.' : '',
  })
  const [photos, setPhotos] = useState([])
  const photoUrlsRef = useRef([])
  const [isReadingPhotos, setIsReadingPhotos] = useState(false)
  const [notice, setNotice] = useState('')
  const [submittedFeedback, setSubmittedFeedback] = useState(null)

  useEffect(() => {
    if (preview) return
    let active = true
    const objectUrls = []
    setLoadingFeedback(true)
    apiRequest('/feedback/mine')
      .then(async items => {
        if (!active) return
        const mappedItems = await Promise.all((Array.isArray(items) ? items : []).map(async item => ({
          id: item.feedbackId,
          title: item.feedbackType,
          detail: item.message,
          date: new Date(item.dateSubmitted).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
          adminResponse: item.adminResponse,
          feedbackId: item.feedbackId,
          status: userFeedbackStatus(item.feedbackStatus),
          messages: item.messages || [],
          photos: (await Promise.all((item.photoIds || []).map(async photoId => {
            try {
              const url = await fetchApiAsset(`/feedback/photos/${photoId}`)
              objectUrls.push(url)
              return url
            } catch { return '' }
          }))).filter(Boolean),
        })))
        if (!active) { objectUrls.forEach(URL.revokeObjectURL); return }
        photoUrlsRef.current.forEach(URL.revokeObjectURL)
        photoUrlsRef.current = objectUrls
        setFeedbacks(mappedItems)
        setNotice('')
      })
      .catch(error => { if (active) setNotice(error.message || 'Could not load your submitted feedback.') })
      .finally(() => { if (active) setLoadingFeedback(false) })
    return () => { active = false; objectUrls.forEach(URL.revokeObjectURL) }
  }, [preview])

  useEffect(() => {
    if (preview) return
    let active = true
    apiRequest('/bookings/mine')
      .then(items => {
        if (active) setBookingHistory({ loading: false, hasBookings: Array.isArray(items) && items.length > 0, error: '' })
      })
      .catch(error => {
        if (active) setBookingHistory({ loading: false, hasBookings: false, error: error.message || 'Could not check your booking history.' })
      })
    return () => { active = false }
  }, [preview])

  const retryBookingHistory = async () => {
    setBookingHistory({ loading: true, hasBookings: false, error: '' })
    try {
      const items = await apiRequest('/bookings/mine')
      setBookingHistory({ loading: false, hasBookings: Array.isArray(items) && items.length > 0, error: '' })
    } catch (error) {
      setBookingHistory({ loading: false, hasBookings: false, error: error.message || 'Could not check your booking history.' })
    }
  }

  const sendFeedbackReply = async item => {
    const message = (replyDrafts[item.id] || '').trim()
    if (!message || preview || !item.feedbackId) return
    setReplyingTo(item.id)
    setNotice('')
    try {
      const result = await apiRequest(`/feedback/${item.feedbackId}/messages`, { method: 'POST', body: { message } })
      setFeedbacks(current => current.map(row => row.id === item.id ? {
        ...row,
        status: userFeedbackStatus(result.feedbackStatus),
        messages: [...(row.messages || legacyUserThread(row)), result.message],
      } : row))
      setReplyDrafts(current => ({ ...current, [item.id]: '' }))
    } catch (error) {
      setNotice(error.message || 'Could not send your reply. Please try again.')
    } finally { setReplyingTo(null) }
  }

  const handlePhotoSelection = async event => {
    const selected = Array.from(event.target.files || [])
    event.target.value = ''
    const remaining = Math.max(0, 3 - photos.length)
    if (!remaining) {
      setNotice('You can attach up to 3 photos.')
      return
    }
    const accepted = []
    const rejected = []
    selected.forEach(file => {
      if (!['image/jpeg', 'image/png'].includes(file.type)) rejected.push(`${file.name}: choose a JPG or PNG image.`)
      else if (file.size > 10 * 1024 * 1024) rejected.push(`${file.name}: the file must be 10 MB or smaller.`)
      else accepted.push(file)
    })
    const filesToRead = accepted.slice(0, remaining)
    if (accepted.length > remaining) rejected.push('Only 3 photos can be attached.')
    if (!filesToRead.length) {
      setNotice(rejected[0] || '')
      return
    }

    setIsReadingPhotos(true)
    const results = await Promise.all(filesToRead.map(file => new Promise(resolve => {
      const reader = new FileReader()
      reader.onload = () => resolve(typeof reader.result === 'string'
        ? { photo: { dataUrl: reader.result, fileName: file.name, id: `${Date.now()}-${file.name}` } }
        : { error: `Could not read ${file.name}. Please choose another photo.` })
      reader.onerror = () => resolve({ error: `Could not read ${file.name}. Please choose another photo.` })
      reader.readAsDataURL(file)
    })))
    const loadedPhotos = results.filter(result => result.photo).map(result => result.photo)
    const readError = results.find(result => result.error)
    setPhotos(current => [...current, ...loadedPhotos].slice(0, 3))
    setNotice(rejected[0] || readError?.error || '')
    setIsReadingPhotos(false)
  }

  const submitFeedback = async event => {
    event.preventDefault()
    if (!preview && (bookingHistory.loading || !bookingHistory.hasBookings)) {
      setNotice(bookingHistory.error || 'Submit a booking request first to share feedback.')
      return
    }
    const result = {
      type: form.type.trim(),
      experience: form.experience,
      cleanliness: form.cleanliness,
      details: form.details.trim(),
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      photos: photos.length,
    }
    setNotice('')
    if (preview) {
      setFeedbacks(current => [{ id: `FB-${Date.now()}`, title: result.type, detail: result.details, status: 'Pending Review', date: 'Just now', photos: photos.map(photo => photo.dataUrl) }, ...current])
      setSubmittedFeedback(result)
      return
    }
    setSubmittingFeedback(true)
    try {
      const saved = await apiRequest('/feedback', {
        method: 'POST',
        body: {
          feedbackType: result.type,
          experience: result.experience,
          cleanliness: result.cleanliness,
          details: result.details,
          photos: photos.map(photo => ({
            fileName: photo.fileName || 'facility-photo',
            contentType: photo.dataUrl.match(/^data:(image\/(?:png|jpeg));base64,/)?.[1] || 'image/jpeg',
            dataBase64: photo.dataUrl.split(',')[1] || '',
          })),
        },
      })
      const savedRow = { id: saved.feedbackId, feedbackId: saved.feedbackId, title: saved.feedbackType, detail: saved.message, status: 'Submitted', date: 'Just now', photos: photos.map(photo => photo.dataUrl), messages: [] }
      setFeedbacks(current => [savedRow, ...current])
      setSubmittedFeedback(result)
    } catch (error) {
      setNotice(error.message || 'Could not save your feedback. Please try again.')
    } finally {
      setSubmittingFeedback(false)
    }
  }

  const resetForm = () => {
    setSubmittedFeedback(null)
    setForm({
      type: '',
      experience: 'Excellent',
      cleanliness: 'Very Clean',
      details: preview ? 'The gym was well-ventilated today. The basketball hoops were perfectly aligned, and the floor was clean. However, the water fountain near the entrance was out of order.' : '',
    })
    setPhotos([])
    setNotice('')
  }

  if (submittedFeedback) return <section className="user-feedback-success">
    <span className="user-feedback-success-icon"><Icon name="fa-check" /></span>
    <h2>Feedback Submitted!</h2>
    <p>{preview ? 'This is a preview only; no feedback was saved.' : 'Your feedback was saved to your account and sent to Admin for review.'}</p>
    <article className="user-feedback-summary">
      <h3>Feedback Summary</h3>
      <div><small>FEEDBACK</small><strong>{submittedFeedback.type}</strong></div>
      <div><small>OVERALL EXPERIENCE</small><strong>{submittedFeedback.experience}</strong></div>
      <div><small>CLEANLINESS</small><strong>{submittedFeedback.cleanliness}</strong></div>
      <div><small>SUBMITTED</small><strong>{submittedFeedback.date}</strong></div>
      <div className="user-feedback-summary-details"><small>YOUR FEEDBACK</small><strong>{submittedFeedback.details}</strong></div>
      {submittedFeedback.photos > 0 && <div><small>PHOTOS</small><strong>{submittedFeedback.photos} photo{submittedFeedback.photos === 1 ? '' : 's'}</strong></div>}
    </article>
    <div className="user-feedback-success-actions"><button type="button" className="user-feedback-secondary" onClick={() => onNavigate('overview')}>Back to Home</button><button type="button" className="user-feedback-primary" onClick={resetForm}>Submit Another</button></div>
  </section>

  return <div className="user-feedback-layout">
    {!preview && bookingHistory.loading ? <section className="user-feedback-form user-feedback-empty" role="status"><span className="empty-state-icon"><Icon name="fa-spinner fa-spin" /></span><h2>Checking booking history</h2><p>Please wait while we check your account before opening the feedback form.</p></section> : !preview && !bookingHistory.hasBookings ? <section className="user-feedback-form user-feedback-empty" role={bookingHistory.error ? 'alert' : 'status'}><span className="empty-state-icon"><Icon name={bookingHistory.error ? 'fa-triangle-exclamation' : 'fa-calendar-check'} /></span><h2>{bookingHistory.error ? 'Booking history unavailable' : 'Booking history required'}</h2><p>{bookingHistory.error || 'You can share feedback after you have submitted at least one booking request. Your booking history will remain available here.'}</p>{bookingHistory.error ? <button type="button" className="user-feedback-secondary" onClick={retryBookingHistory}>Try again</button> : <button type="button" className="user-feedback-primary" onClick={() => onNavigate('book')}>Start a booking</button>}</section> : <form className="user-feedback-form" onSubmit={submitFeedback}>
      <header><h2>Share Your Gym Experience</h2><p>Send ratings, suggestions, booking concerns, or facility issues. Admin reviews submissions and assigns maintenance work when needed.</p></header>
      <label className="user-feedback-field">Feedback Type <b>*</b><input maxLength={50} value={form.type} onChange={event => setForm(current => ({ ...current, type: event.target.value }))} placeholder="e.g., General, Suggestion, Booking, Cleanliness, Equipment" required /></label>
      <div className="user-feedback-rating-grid">
        <label className="user-feedback-field">Overall Experience <b>*</b><select value={form.experience} onChange={event => setForm(current => ({ ...current, experience: event.target.value }))}><option>Excellent</option><option>Good</option><option>Fair</option><option>Poor</option></select></label>
        <label className="user-feedback-field">Cleanliness <b>*</b><select value={form.cleanliness} onChange={event => setForm(current => ({ ...current, cleanliness: event.target.value }))}><option>Very Clean</option><option>Clean</option><option>Fair</option><option>Needs Attention</option></select></label>
      </div>
      <label className="user-feedback-field">Detailed Feedback <b>*</b><textarea maxLength={4000} value={form.details} onChange={event => setForm(current => ({ ...current, details: event.target.value }))} placeholder="Tell us about your experience or suggestions..." rows="4" required /></label>
      <div className="user-feedback-photo-section">
        <span>Photos of Facility (Optional)</span>
        {photos.length > 0 && <div className="user-feedback-photos">{photos.map((photo, index) => <article key={photo.id}><ProfilePhotoViewer src={photo.dataUrl} alt={`Feedback attachment ${index + 1}`} className="user-feedback-photo-viewer" /><div><button type="button" aria-label={`Remove photo ${index + 1}`} onClick={() => setPhotos(current => current.filter((_, photoIndex) => photoIndex !== index))}><Icon name="fa-trash" /></button></div></article>)}</div>}
        {photos.length < 3 && <label className="user-feedback-upload"><input type="file" accept="image/png,image/jpeg" multiple disabled={isReadingPhotos} onChange={handlePhotoSelection} /><Icon name="fa-upload" /><strong>{isReadingPhotos ? 'Loading photos…' : 'Upload photos of the gym'}</strong><small>PNG, JPG up to 10MB (Max 3 files)</small></label>}
      </div>
      {notice && <p className="user-feedback-notice" role="status">{notice}</p>}
      <footer><p>Admin reviews feedback and assigns facility issues to maintenance staff when needed.</p><button type="submit" className="user-feedback-primary" disabled={submittingFeedback || isReadingPhotos}>{submittingFeedback ? 'Submitting…' : 'Submit'}</button></footer>
    </form>}
    <aside className="user-feedback-history">
      <h2>My Submitted Feedback</h2>
      <div>{loadingFeedback ? <p className="user-feedback-notice" role="status">Loading submitted feedback…</p> : feedbacks.length ? feedbacks.map(item => <article key={item.id}>
        <div><span className={`feedback-status feedback-status-${item.status.toLowerCase().replace(/\s+/g, '-')}`}>{item.status}</span><time>{item.date}</time></div>
        <strong>{item.title}</strong><p>{item.detail}</p>
        {item.photos?.length > 0 && <div className="user-feedback-photos">{item.photos.map((photo, index) => <ProfilePhotoViewer key={`${photo}-${index}`} src={photo} alt={`Facility feedback attachment ${index + 1}`} className="user-feedback-photo-history-viewer" />)}</div>}
        <section className="user-feedback-conversation" aria-label={`Conversation about ${item.title}`}>
          <h3>Conversation</h3>
          <div className="user-feedback-thread">
            {(item.messages?.length ? item.messages : legacyUserThread(item)).map((message, index) => <article key={message.feedbackMessageId || `${message.senderRole}-${index}`} className={`is-${message.senderRole === 'Admin' ? 'admin' : 'member'}`}><strong>{message.senderName || (message.senderRole === 'Admin' ? 'Admin' : 'You')}</strong><p>{message.message}</p><time>{formatUserFeedbackDate(message.sentAt)}</time></article>)}
          </div>
          {item.status === 'Completed' && <p className="user-feedback-conversation-state">This conversation is completed. Sending another message reopens it.</p>}
          <label htmlFor={`feedback-reply-${item.id}`}>Your reply</label><textarea id={`feedback-reply-${item.id}`} maxLength={4000} rows="3" value={replyDrafts[item.id] || ''} onChange={event => setReplyDrafts(current => ({ ...current, [item.id]: event.target.value }))} placeholder="Reply to the admin" /><button type="button" className="user-feedback-primary" onClick={() => sendFeedbackReply(item)} disabled={replyingTo === item.id || !replyDrafts[item.id]?.trim()}>{replyingTo === item.id ? 'Sending…' : 'Send reply'}</button>
          {!item.messages?.length && !item.adminResponse && <p className="user-feedback-conversation-state">{item.status === 'AwaitingAdmin' ? 'Your reply was sent. The admin will respond here.' : 'The admin will respond to your feedback here.'}</p>}
        </section>
      </article>) : <div className="user-feedback-empty" role="status"><span className="user-feedback-empty-icon"><Icon name="fa-comment-dots" /></span><strong>No feedback yet</strong><p>Your submitted feedback and replies will appear here.</p></div>}</div>
    </aside>
  </div>
}

function userFeedbackStatus(status) {
  return ({ Visible: 'Submitted', Reviewed: 'Awaiting your reply', AwaitingAdmin: 'Awaiting admin', AwaitingUser: 'Awaiting your reply', Completed: 'Completed' })[status] || status || 'Submitted'
}
function legacyUserThread(item) {
  return item.adminResponse?.trim() ? [{ senderRole: 'Admin', senderName: 'Admin', message: item.adminResponse, sentAt: item.respondedAt || item.dateSubmitted }] : []
}
function formatUserFeedbackDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}

function UserPlaceholder({ section, user, preview, onNavigate, onUserUpdate, profileView, setProfileView }) {
  if (section === 'calendar') return <UserCalendar onNavigate={onNavigate} preview={preview} />
  if (section === 'feedback') return <UserFeedback onNavigate={onNavigate} preview={preview} />
  const meta = {
    calendar: ['Calendar', 'Check the campus facility schedule before requesting a booking.', 'fa-calendar-days'],
    feedback: ['Review & Feedback', 'Share feedback about your facility experience.', 'fa-toolbox'],
    notifications: ['Notifications', 'Updates about your booking requests will appear here.', 'fa-bell'],
    about: ['About Kalampusan', 'Learn about the gym booking portal and its booking process.', 'fa-circle-info'],
    profile: ['My Profile', 'Review your account information.', 'fa-user'],
  }[section] || ['My organization', 'View your organization role and booking access.', 'fa-people-group']
  return <>
    {section !== 'profile' && <div className="workspace-page-heading"><div><p className="workspace-eyebrow">MY ACCOUNT</p><h1>{meta[0]}</h1><p>{meta[1]}</p></div>{section === 'calendar' && <button className="workspace-primary-button" onClick={() => onNavigate('book')}><Icon name="fa-plus" /> Book Now</button>}</div>}
    {section === 'about' ? <UserAbout onNavigate={onNavigate} /> : section === 'profile' ? <Profile user={user} preview={preview} onUserUpdate={onUserUpdate} view={profileView} setView={setProfileView} organizationContent={<UserOrganizations user={user} preview={preview} embedded />} /> : <div className="user-home-empty"><span className="empty-state-icon"><Icon name={meta[2]} /></span><strong>{preview ? 'Example screen' : 'This section is not connected yet'}</strong><span>{preview ? 'This workspace is showing design preview data.' : 'Live information will appear here when the related feature is connected.'}</span></div>}
  </>
}

function UserHelpChat({ onNavigate, onUseDraft, preview }) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [messages, setMessages] = useState([{ role: 'assistant', content: 'Hi! I can explain the booking steps and rules, or help you prepare. I can’t check live availability or submit a booking yet.' }])
  const scrollRef = useRef(null)
  const suggestions = ['How do I book?', 'Where is the gym?', 'Can I book for my organization?', 'How do I request President or Vice President access?', 'What fees apply to personal use?']

  const answerLocation = text => /\b(location|address|map|directions|how do i get|how to get)\b/i.test(text) || /\bwhere\b.*\b(kalampusan|gym|campus|facility|venue|there|it)\b/i.test(text)

  useEffect(() => {
    if (open && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, open])

  const send = async text => {
    const content = text.trim()
    if (!content || busy) return
    const nextMessages = [...messages, { role: 'user', content }]
    setMessages(nextMessages)
    setInput('')
    if (answerLocation(content)) {
      setMessages(current => [...current, {
        role: 'assistant',
        content: 'Kalampusan Gymnasium is at Cebu Technological University (CTU) – Argao Campus, Ed Kintanar Street, Lamacan, Argao, Cebu, Philippines. The map opens the campus location; please ask the campus guard for the exact gym entrance or building directions.',
        mapUrl: 'https://www.google.com/maps/search/?api=1&query=Cebu+Technological+University+Argao+Campus+Ed+Kintanar+Street+Lamacan+Argao+Cebu'
      }])
      return
    }
    if (preview) {
      setMessages(current => [...current, { role: 'assistant', content: 'Sign in to use the AI assistant. You can still open the booking form preview below.' }])
      return
    }
    setBusy(true)
    try {
      const response = await apiRequest('/assistant/chat', { method: 'POST', body: { messages: nextMessages.slice(-12) } })
      let result = response
      for (let depth = 0; depth < 3 && result?.reply && typeof result.reply === 'object'; depth++) result = result.reply
      if (typeof result?.reply !== 'string' || !result.reply.trim()) throw new Error('The assistant reply was empty. Restart the Kalampusan API and try again.')
      setMessages(current => [...current, { role: 'assistant', content: result.reply, bookingDraft: result.bookingDraft || null }])
    } catch (error) {
      setMessages(current => [...current, { role: 'assistant', content: error.message || 'I could not reach the assistant. Please try again.' }])
    } finally { setBusy(false) }
  }

  return <>
    {open && <section id="user-help-chat" className="user-help-chat" role="dialog" aria-label="Kalampusan booking assistant">
      <header className="user-help-chat-header"><span className="user-help-chat-avatar"><Icon name="fa-robot" /></span><span><strong>Booking Assistant</strong><small>Kalampusan · AI help</small></span><button type="button" onClick={() => setOpen(false)} aria-label="Close assistant"><Icon name="fa-xmark" /></button></header>
      <div className="user-help-chat-messages" ref={scrollRef} aria-live="polite">
        {messages.map((message, index) => <div key={`${message.role}-${index}`} className={`user-help-chat-turn ${message.role === 'user' ? 'from-user' : 'from-assistant'}`}><p className={`user-help-chat-message ${message.role === 'user' ? 'from-user' : 'from-assistant'}`}>{message.content}</p>{message.mapUrl && <a className="user-help-chat-draft-button" href={message.mapUrl} target="_blank" rel="noreferrer"><Icon name="fa-location-dot" /> Open campus in Google Maps</a>}{message.bookingDraft && <button type="button" className="user-help-chat-draft-button" onClick={() => { onUseDraft(message.bookingDraft); setOpen(false) }}><Icon name="fa-arrow-right" /> Review this booking draft</button>}</div>)}
        {busy && <p className="user-help-chat-message from-assistant"><Icon name="fa-ellipsis" /> Thinking…</p>}
      </div>
      <button type="button" className="user-help-chat-book-button" onClick={() => { setOpen(false); onNavigate('book') }}><Icon name="fa-pen-to-square" /> Open booking form</button>
      <section className="user-help-chat-suggestions" aria-label="Suggested questions">
        <h3><Icon name="fa-circle-question" /> You may want to ask:</h3>
        <div className="user-help-chat-suggestion-list" aria-live="polite" aria-label="Swipe to see more suggested questions">
          {suggestions.map(prompt => <button key={prompt} type="button" onClick={() => send(prompt)} disabled={busy}>{prompt}</button>)}
        </div>
      </section>
      <form className="user-help-chat-form" onSubmit={event => { event.preventDefault(); send(input) }}><input value={input} onChange={event => setInput(event.target.value)} placeholder="Ask about booking…" aria-label="Message the booking assistant" maxLength={1200} disabled={busy} /><button type="submit" aria-label="Send message" disabled={busy || !input.trim()}><Icon name="fa-paper-plane" /></button></form>
      <small className="user-help-chat-note">Messages go to Gemini for a reply. Don’t include personal details, passwords, payment information, or verification codes.</small>
    </section>}
    <button type="button" className={`user-help-chat-launcher ${open ? 'is-open' : ''}`} onClick={() => setOpen(value => !value)} aria-expanded={open} aria-controls="user-help-chat" aria-label={open ? 'Close booking assistant' : 'Open booking assistant'}><Icon name={open ? 'fa-xmark' : 'fa-comments'} /></button>
  </>
}

export default function UserDashboard({ user, onLogout, onUserUpdate, preview = false }) {
  const [activeSection, setActiveSection] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [bookingSubmitted, setBookingSubmitted] = useState(false)
  const [profileView, setProfileView] = useState('overview')
  const [searchQuery, setSearchQuery] = useState('')
  const [notifications, setNotifications] = useState(() => preview ? previewNotifications : [])
  const [activeAnnouncements, setActiveAnnouncements] = useState([])
  const [liveUnreadNotifications, setLiveUnreadNotifications] = useState(0)
  const [bookingDraft, setBookingDraft] = useState(null)
  const [draftVersion, setDraftVersion] = useState(0)
  const [targetBookingId, setTargetBookingId] = useState(null)
  const updateLiveUnread = useCallback(count => setLiveUnreadNotifications(count), [])
  const navigate = (section, options = {}) => {
    setActiveSection(section)
    setMenuOpen(false)
    setTargetBookingId(section === 'my-bookings' ? options.bookingId ?? null : null)
    if (options.bookingId) setSearchQuery('')
    if (section === 'book') { setBookingSubmitted(false); setBookingDraft(null); setDraftVersion(version => version + 1) }
  }
  const useBookingDraft = draft => { setBookingDraft(draft); setDraftVersion(version => version + 1); setActiveSection('book'); setBookingSubmitted(false); setMenuOpen(false) }
  useEffect(() => {
    if (preview) return undefined
    let active = true
    const refresh = async () => {
      const [notificationsResult, announcementsResult] = await Promise.allSettled([
        apiRequest('/notifications/mine'),
        apiRequest('/notifications/announcements/active'),
      ])
      if (!active || notificationsResult.status !== 'fulfilled') return
      const notificationItems = Array.isArray(notificationsResult.value) ? notificationsResult.value : []
      const announcementItems = announcementsResult.status === 'fulfilled' && Array.isArray(announcementsResult.value)
        ? announcementsResult.value
        : []
      if (announcementsResult.status === 'fulfilled') setActiveAnnouncements(announcementItems)
      setLiveUnreadNotifications(countUnreadNotifications(notificationItems, announcementItems))
    }
    refresh()
    const timer = window.setInterval(refresh, 30000)
    return () => { active = false; window.clearInterval(timer) }
  }, [preview])
  const selectedSection = userSections.some(section => section.id === activeSection) ? activeSection : 'overview'
  const calendarPage = selectedSection === 'calendar'
  const pageTitleOverride = selectedSection === 'calendar'
    ? 'Gym Scheduling Calendar'
    : selectedSection === 'profile'
      ? profileView === 'details' ? 'Change Details' : 'My Profile'
      : selectedSection === 'book' && bookingSubmitted ? 'Booking Specifications' : undefined
  let page
  if (selectedSection === 'overview') page = <UserOverview user={user} preview={preview} onNavigate={navigate} announcements={activeAnnouncements} />
  else if (selectedSection === 'book') page = <BookingDetailsPage key={draftVersion} user={user} preview={preview} onBack={() => navigate('overview')} onSubmitted={() => setBookingSubmitted(true)} bookingDraft={bookingDraft} />
  else if (selectedSection === 'my-bookings') page = <MyBookingsPage preview={preview} sampleBookings={sampleBookings} onNavigate={navigate} query={searchQuery} targetBookingId={targetBookingId} />
  else if (selectedSection === 'notifications') page = <NotificationsPage
    preview={preview}
    onNavigate={navigate}
    notifications={notifications}
    onRead={id => setNotifications(current => current.map(item => item.id === id ? { ...item, unread: false } : item))}
    onMarkAllRead={() => setNotifications(current => current.map(item => ({ ...item, unread: false })))}
    onClear={() => setNotifications([])}
    onLiveUnreadChange={updateLiveUnread}
    query={searchQuery}
  />
  else page = <UserPlaceholder section={selectedSection} user={user} preview={preview} onNavigate={navigate} onUserUpdate={onUserUpdate} profileView={profileView} setProfileView={setProfileView} />

  const unreadNotificationCount = preview ? notifications.filter(item => item.unread).length : liveUnreadNotifications

  return <>
    <DashboardLayout user={user} role="User" sections={userSections} activeSection={selectedSection} onNavigate={navigate} onLogout={onLogout} menuOpen={menuOpen} onToggleMenu={() => setMenuOpen(open => !open)} preview={preview} notificationCount={unreadNotificationCount} searchQuery={searchQuery} onSearchChange={setSearchQuery} layoutClassName={calendarPage ? `workspace-calendar-preview ${preview ? '' : 'workspace-calendar-account'}` : ''} pageTitleOverride={pageTitleOverride}><Suspense fallback={<div className="user-home-empty" role="status">Loading section…</div>}>{page}</Suspense></DashboardLayout>
    <UserHelpChat onNavigate={navigate} onUseDraft={useBookingDraft} preview={preview} />
  </>
}
