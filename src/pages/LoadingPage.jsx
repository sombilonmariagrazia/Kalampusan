
import '../styles/LoadingPage.css'

export default function LoadingPage() {
  return (
    <main className="kal-loading-screen">
      <div className="loading-content">
        <img
          src="/images/kalampusan-logo.png"
          alt="KALAMPUSAN Logo"
          className="loading-logo"
          fetchPriority="high"
          decoding="async"
        />

        <div
          className="loading-meter"
          role="progressbar"
          aria-label="Loading KALAMPUSAN"
        >
          <div className="loading-meter-fill" />
        </div>

        <p className="loading-label">Loading...</p>
      </div>
    </main>
  );
}
