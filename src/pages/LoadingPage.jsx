
import '../styles/LoadingPage.css'

export default function LoadingPage() {
  return (
    <main className="kal-loading-screen">
      <div className="loading-content">
        <img
          src="/images/kalampusan-logo-optimized.webp"
          alt="KALAMPUSAN Logo"
          className="loading-logo"
          width="280"
          height="250"
          fetchPriority="high"
          decoding="async"
        />

        <p className="loading-label" role="status">Loading...</p>
      </div>
    </main>
  );
}
