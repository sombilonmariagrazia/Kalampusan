import '../styles/LandingPage.css'

const LOGO = '/images/kalampusan-logo.png'

export default function LandingPage({ navigate, onPreview }) {
  return <main className="welcome-page">
    <section className="welcome-card">
      <img src={LOGO} alt="KALAMPUSAN logo" className="welcome-logo" />
      <h1>Welcome to KALAMPUSAN</h1>
      <p>Book and manage campus facilities with ease.</p>
      <div className="welcome-actions">
        <button className="primary-btn" onClick={() => navigate('login')}>Login to Your Account</button>
        <button className="secondary-btn" onClick={() => navigate('register')}>Create an Account</button>
      </div>
      {import.meta.env.DEV && <div className="workspace-preview-entry">
        <span>Frontend preview · no account/database required</span>
        <div><button onClick={() => onPreview('Admin')}>Preview Admin</button><button onClick={() => onPreview('Operator')}>Preview Operator</button><button onClick={() => onPreview('User')}>Preview User</button></div>
      </div>}
    </section>
  </main>
}
