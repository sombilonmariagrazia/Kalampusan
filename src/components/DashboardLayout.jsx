import { useEffect, useState } from 'react'
import DashboardSidebar from './DashboardSidebar'

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

function initials(name = '') {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'U'
}

function profilePhoto(user) {
  if (user.role !== 'Member' && user.role !== 'User') return ''
  try { return localStorage.getItem(`kalampusan.profile-photo.${user.userId || user.email}`) || '' } catch { return '' }
}

export default function DashboardLayout({ user, role, sections, activeSection, onNavigate, onLogout, menuOpen, onToggleMenu, preview = false, headerTitle, pageTitleOverride, notificationCount = 0, searchPlaceholder = 'Search bookings, codes...', layoutClassName = '', children }) {
  const [currentYear] = useState(() => new Date().getFullYear())
  const [photo, setPhoto] = useState(() => profilePhoto(user))
  useEffect(() => {
    const updatePhoto = event => setPhoto(event.detail || '')
    window.addEventListener('kalampusan:profile-photo', updatePhoto)
    return () => window.removeEventListener('kalampusan:profile-photo', updatePhoto)
  }, [])
  const current = sections.find(item => item.id === activeSection)
  const accountType = user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType
  const profileLine = user.programDepartment ? `${accountType || 'Campus user'}, ${user.programDepartment}` : accountType || 'Campus user'
  const userPageTitle = headerTitle || pageTitleOverride || (activeSection === 'overview' ? 'Dashboard Overview' : current?.label === 'Book' ? 'Book Details' : current?.label || 'Dashboard Overview')
  return <main className={`workspace-shell workspace-role-${role.toLowerCase()} ${layoutClassName}`}>
    <DashboardSidebar role={role} sections={sections} activeSection={activeSection} onNavigate={onNavigate} onLogout={onLogout} open={menuOpen} />
    <section className="workspace-main">
      <header className="workspace-topbar">
        <button className="workspace-menu-button" aria-label="Toggle navigation" aria-expanded={menuOpen} onClick={onToggleMenu}><Icon name="fa-bars" /></button>
        {role === 'User' || role === 'Operator' ? <>
          {role === 'User'
            ? <h1 className="workspace-user-header-title">{userPageTitle}</h1>
            : <div className="workspace-breadcrumb"><span>Workspace</span><Icon name="fa-chevron-right" /><strong>{current?.label || 'Overview'}</strong></div>}
          <div className="workspace-user-header-actions">
            <label className="workspace-global-search"><Icon name="fa-magnifying-glass" /><input aria-label={searchPlaceholder} placeholder={searchPlaceholder} /></label>
            <button className="workspace-notification-button" aria-label={`Open notifications${notificationCount ? `, ${notificationCount} unread` : ''}`} onClick={() => onNavigate('notifications')}><Icon name="fa-bell" />{notificationCount > 0 && <span>{notificationCount}</span>}</button>
            <div className="workspace-user"><span className="workspace-avatar">{photo ? <img src={photo} alt="" /> : initials(user.fullName)}</span><div><strong>{user.fullName}</strong><small>{preview ? 'Frontend preview' : role === 'User' ? profileLine : 'Operations staff'}</small></div></div>
          </div>
        </> : <>
          <div className="workspace-breadcrumb"><span>Workspace</span><Icon name="fa-chevron-right" /><strong>{current?.label || 'Overview'}</strong></div>
          <div className="workspace-user"><div><strong>{user.fullName}</strong><small>{preview ? 'Frontend preview' : role === 'Admin' ? 'System administrator' : 'Operations staff'}</small></div><span className="workspace-avatar">{initials(user.fullName)}</span></div>
        </>}
      </header>
      <div className="workspace-content">{children}<footer className="workspace-footer"><span>© {currentYear} KALAMPUSAN · Argao Campus</span><span>{role} workspace</span></footer></div>
    </section>
  </main>
}
