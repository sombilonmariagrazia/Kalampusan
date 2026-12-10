import '../styles/LandingPage.css'

const LOGO = '/images/kalampusan-logo-optimized.webp'

export default function LandingPage({ navigate }) {
  return <main className="welcome-page">
    <section className="welcome-card">
      <img src={LOGO} alt="KALAMPUSAN logo" className="welcome-logo" width="280" height="250" />
      <h1>Welcome to KALAMPUSAN</h1>
      <p>Book and manage campus facilities with ease.</p>
      <div className="welcome-actions">
        <button className="primary-btn" onClick={() => navigate('login')}>Login to Your Account</button>
        <button className="secondary-btn" onClick={() => navigate('register')}>Create an Account</button>
      </div>
    </section>
  </main>
}
