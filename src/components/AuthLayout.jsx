const LOGO = '/images/kalampusan-logo-optimized.webp'

export default function AuthLayout({ children, title, description, isRegister = false, cardClassName = '', onBack }) {
  return <main className={`auth-layout ${isRegister ? 'auth-layout-register' : ''}`}>
    <aside className="brand-panel">
      <div className="brand-content">
        <img src={LOGO} alt="KALAMPUSAN logo" className="brand-logo" />
        <div className="brand-copy">
          <h2>{isRegister ? <>Join<br />KALAMPUSAN</> : <>Welcome to<br />KALAMPUSAN</>}</h2>
          <p>{isRegister ? 'Be part of a more organized and efficient gymnasium scheduling system.' : 'Gym Booking & Facility Management System'}</p>
        </div>
      </div>
      <p className="brand-campus">Argao Campus<br />Cebu Technological University</p>
    </aside>
    <section className={`auth-main ${cardClassName.includes('auth-flow-card') ? 'auth-main-flow' : ''}`}>
      <div className={`form-card ${isRegister ? 'register-card' : ''} ${cardClassName}`}>
        <div className="form-header">
          <button className="back-btn" type="button" onClick={onBack} aria-label="Go back"><i className="fa-solid fa-arrow-left" aria-hidden="true" /></button>
          <h1>{title}</h1>
        </div>
        {description && <p className="form-subtitle">{description}</p>}
        {children}
      </div>
    </section>
  </main>
}
