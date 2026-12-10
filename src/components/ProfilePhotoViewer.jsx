import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

export default function ProfilePhotoViewer({ src, alt = 'Profile photo', className = '' }) {
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = event => { if (event.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  if (!src) return null
  return <>
    <button type="button" className={`profile-photo-viewer-trigger ${className}`} onClick={() => setOpen(true)} aria-label={`Enlarge ${alt.toLowerCase()}`} title="Click to enlarge">
      <img src={src} alt={alt} />
    </button>
    {open && createPortal(<div className="profile-photo-viewer-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false) }}>
      <section className="profile-photo-viewer-dialog" role="dialog" aria-modal="true" aria-label={alt}>
        <button type="button" className="profile-photo-viewer-close" onClick={() => setOpen(false)} aria-label="Close enlarged photo">×</button>
        <img src={src} alt={alt} />
      </section>
    </div>, document.body)}
  </>
}
