import { useState } from 'react'
import '../styles/AuthPages.css'

export default function SignedInPage({ user, onLogout }) {
  const [busy, setBusy] = useState(false)
  const logout = async () => {
    setBusy(true)
    await onLogout()
    setBusy(false)
  }

  return <main className="signed-in-page">
    <section className="signed-in-card">
      <img src="/images/kalampusan-logo.png" alt="KALAMPUSAN logo" />
      <p className="signed-in-eyebrow">Signed in as {user.role}</p>
      <h1>Welcome, {user.fullName}</h1>
      <p>Your account is verified and ready. The protected app workspace can be connected here next.</p>
      <button className="primary-btn" onClick={logout} disabled={busy}>{busy ? 'Signing out…' : 'Sign Out'}</button>
    </section>
  </main>
}
