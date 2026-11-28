function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

export default function DashboardSidebar({ role, sections, activeSection, onNavigate, onLogout, open }) {
  return <>
    {open && <button className="workspace-backdrop" aria-label="Close navigation" onClick={() => onNavigate(activeSection)} />}
    <aside className={`workspace-sidebar ${open ? 'workspace-sidebar-open' : ''}`}>
      <a className="workspace-brand" href="#overview" onClick={event => { event.preventDefault(); onNavigate('overview') }}>
        <img src="/images/kalampusan-logo.png" alt="" />
        <span><strong>KALAMPUSAN</strong><small>{role === 'User' ? 'USER PORTAL' : 'Facility management'}</small></span>
      </a>
      <p className="workspace-nav-label">{role === 'Admin' ? 'ADMIN WORKSPACE' : role === 'Operator' ? 'OPERATIONS' : 'MY CAMPUS'}</p>
      <nav className="workspace-nav" aria-label={`${role} navigation`}>
        {sections.map(section => <button key={section.id} className={`workspace-nav-item ${activeSection === section.id ? 'is-active' : ''}`} onClick={() => onNavigate(section.id)}>
          <Icon name={section.icon} /><span>{section.label}</span>
          {section.badge && <span className="workspace-nav-badge">{section.badge}</span>}
        </button>)}
      </nav>
      <div className="workspace-sidebar-bottom">
        {role === 'User' && <div className="workspace-campus-footer"><span><i />Argao Campus</span><small>Cebu Technological University</small></div>}
        {role !== 'User' && <div className="workspace-help"><span><Icon name="fa-circle-question" /></span><div><strong>Need a hand?</strong><small>Help and guidance for your workspace.</small></div></div>}
        <button className="workspace-signout" onClick={onLogout}><Icon name="fa-arrow-right-from-bracket" /><span>{role === 'User' ? 'Log Out' : 'Sign out'}</span></button>
      </div>
    </aside>
  </>
}
