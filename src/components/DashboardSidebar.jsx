function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

export default function DashboardSidebar({ role, sections, activeSection, onNavigate, onLogout, open }) {
  const subtitle = role === 'User' ? 'USER PORTAL' : role === 'Admin' ? 'ADMIN PORTAL' : 'OPERATIONS PORTAL'
  return <>
    {open && <button className="workspace-backdrop" aria-label="Close navigation" onClick={() => onNavigate(activeSection)} />}
    <aside className={`workspace-sidebar ${open ? 'workspace-sidebar-open' : ''}`}>
      <a className="workspace-brand" href="#overview" onClick={event => { event.preventDefault(); onNavigate('overview') }}>
        <img src="/images/kalampusan-logo-optimized.webp" alt="" width="280" height="250" />
        <span><strong>KALAMPUSAN</strong><small>{subtitle}</small></span>
      </a>
      <p className="workspace-nav-label">{role === 'Admin' ? 'ADMIN WORKSPACE' : role === 'Operator' ? 'OPERATIONS' : 'MY CAMPUS'}</p>
      <nav className="workspace-nav" aria-label={`${role} navigation`}>
        {sections.map(section => <button key={section.id} className={`workspace-nav-item ${activeSection === section.id ? 'is-active' : ''}`} onClick={() => onNavigate(section.id)}>
          <Icon name={section.icon} /><span>{section.label}</span>
          {section.badge && <span className="workspace-nav-badge" aria-label={section.badgeLabel} title={section.badgeLabel}>{section.badge}</span>}
          {section.unread && <i className="workspace-nav-dot" aria-label="Unread notifications" />}
        </button>)}
      </nav>
      <div className="workspace-sidebar-bottom">
        <div className="workspace-campus-footer"><span><i />Argao Campus</span><small>Cebu Technological University</small></div>
        <button className="workspace-signout" onClick={onLogout}><Icon name="fa-arrow-right-from-bracket" /><span style={{ color: '#fff' }}>Log Out</span></button>
      </div>
    </aside>
  </>
}
