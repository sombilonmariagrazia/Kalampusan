import { useEffect, useRef, useState } from 'react'
import { authRequest, fetchAuthAsset } from '../services/authApi'
import ProfilePhotoViewer from './ProfilePhotoViewer'
import '../styles/UserDashboard.css'

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

function legacyProfilePhoto(user) {
  try {
    return [user.userId, user.email]
      .filter(Boolean)
      .map(id => localStorage.getItem(`kalampusan.profile-photo.${id}`))
      .find(Boolean) || ''
  } catch { return '' }
}

function clearLegacyProfilePhoto(user) {
  try {
    [user.userId, user.email].filter(Boolean).forEach(id => localStorage.removeItem(`kalampusan.profile-photo.${id}`))
  } catch { /* Legacy browser storage may be unavailable. */ }
}

function legacyPreferences(user) {
  try {
    const stored = localStorage.getItem(`kalampusan.profile-preferences.${user.userId || user.email}`)
    return stored ? JSON.parse(stored) : null
  } catch { return null }
}

function clearLegacyPreferences(user) {
  try { localStorage.removeItem(`kalampusan.profile-preferences.${user.userId || user.email}`) } catch { /* Legacy browser storage may be unavailable. */ }
}

function legacyPhotoAsJpeg(dataUrl) {
  if (dataUrl.startsWith('data:image/jpeg;base64,')) return Promise.resolve(dataUrl)
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      const canvas = document.createElement('canvas')
      canvas.width = 512
      canvas.height = 512
      const context = canvas.getContext('2d')
      if (!context) return reject(new Error('Photo conversion is unavailable.'))
      const scale = Math.max(512 / image.naturalWidth, 512 / image.naturalHeight)
      const cropWidth = 512 / scale
      const cropHeight = 512 / scale
      const cropX = (image.naturalWidth - cropWidth) / 2
      const cropY = (image.naturalHeight - cropHeight) / 2
      context.drawImage(image, cropX, cropY, cropWidth, cropHeight, 0, 0, 512, 512)
      resolve(canvas.toDataURL('image/jpeg', 0.88))
    }
    image.onerror = () => reject(new Error('The saved browser photo could not be converted.'))
    image.src = dataUrl
  })
}

const profilePhotoSyncs = new Map()

function syncLocalProfilePhoto(userKey, dataUrl) {
  const key = String(userKey)
  if (profilePhotoSyncs.has(key)) return profilePhotoSyncs.get(key)
  const sync = authRequest('/profile/photo', { body: { dataUrl } }).then(() => fetchAuthAsset('/profile/photo'))
  profilePhotoSyncs.set(key, sync)
  return sync.finally(() => {
    if (profilePhotoSyncs.get(key) === sync) profilePhotoSyncs.delete(key)
  })
}

function ProfilePhotoEditor({ source, onCancel, onSave }) {
  const imageRef = useRef(null)
  const dragRef = useRef(null)
  const [dimensions, setDimensions] = useState(null)
  const [zoom, setZoom] = useState(1)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [error, setError] = useState('')
  const [viewportSize, setViewportSize] = useState(320)
  const viewportRef = useRef(null)
  useEffect(() => {
    const updateSize = () => {
      if (viewportRef.current) setViewportSize(viewportRef.current.clientWidth)
    }
    updateSize()
    window.addEventListener('resize', updateSize)
    return () => window.removeEventListener('resize', updateSize)
  }, [])
  const cropSize = viewportSize * 0.82
  const cropStart = (viewportSize - cropSize) / 2
  const scale = dimensions ? Math.max(cropSize / dimensions.width, cropSize / dimensions.height) * zoom : 1
  const imageWidth = dimensions ? dimensions.width * scale : viewportSize
  const imageHeight = dimensions ? dimensions.height * scale : viewportSize
  const imageLeft = (viewportSize - imageWidth) / 2 + offset.x
  const imageTop = (viewportSize - imageHeight) / 2 + offset.y

  const clampOffset = (next, nextZoom = zoom) => {
    if (!dimensions) return next
    const nextScale = Math.max(cropSize / dimensions.width, cropSize / dimensions.height) * nextZoom
    const nextWidth = dimensions.width * nextScale
    const nextHeight = dimensions.height * nextScale
    const baseLeft = (viewportSize - nextWidth) / 2
    const baseTop = (viewportSize - nextHeight) / 2
    return {
      x: Math.max(cropStart + cropSize - nextWidth - baseLeft, Math.min(cropStart - baseLeft, next.x)),
      y: Math.max(cropStart + cropSize - nextHeight - baseTop, Math.min(cropStart - baseTop, next.y)),
    }
  }

  const [savingPhoto, setSavingPhoto] = useState(false)
  const saveCrop = async () => {
    if (!imageRef.current || !dimensions) return
    try {
      const outputSize = 512
      const canvas = document.createElement('canvas')
      canvas.width = outputSize
      canvas.height = outputSize
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Photo cropping is not supported in this browser.')
      const sourceStartX = (cropStart - imageLeft) / scale
      const sourceStartY = (cropStart - imageTop) / scale
      const sourceSize = cropSize / scale
      context.drawImage(imageRef.current, sourceStartX, sourceStartY, sourceSize, sourceSize, 0, 0, outputSize, outputSize)
      setSavingPhoto(true)
      const saved = await onSave(canvas.toDataURL('image/jpeg', 0.88))
      if (saved === false) setError('This photo could not be saved. Please try again.')
    } catch (cropError) {
      setError(cropError.message || 'Could not save this profile photo.')
    } finally {
      setSavingPhoto(false)
    }
  }

  const handlePointerDown = event => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { x: event.clientX, y: event.clientY, offset }
  }
  const handlePointerMove = event => {
    if (!dragRef.current) return
    setOffset(clampOffset({
      x: dragRef.current.offset.x + event.clientX - dragRef.current.x,
      y: dragRef.current.offset.y + event.clientY - dragRef.current.y,
    }))
  }
  const stopDragging = () => { dragRef.current = null }

  return <div className="profile-photo-editor-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onCancel() }}>
    <section className="profile-photo-editor" role="dialog" aria-modal="true" aria-labelledby="profile-photo-editor-title">
      <header>
        <div><h2 id="profile-photo-editor-title">Adjust profile photo</h2><p>Drag the photo to reposition it, then adjust the zoom.</p></div>
        <button type="button" aria-label="Close photo editor" onClick={onCancel}><Icon name="fa-xmark" /></button>
      </header>
      <div
        ref={viewportRef}
        className="profile-photo-crop-viewport"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerCancel={stopDragging}
      >
        <img
          ref={imageRef}
          src={source}
          alt="Profile photo crop preview"
          draggable="false"
          onLoad={event => { setDimensions({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight }); setOffset({ x: 0, y: 0 }) }}
          onError={() => setError('This image could not be opened. Please choose another photo.')}
          style={{ width: imageWidth, height: imageHeight, left: imageLeft, top: imageTop }}
        />
        <span className="profile-photo-crop-mask" aria-hidden="true" />
        <span className="profile-photo-crop-circle" aria-hidden="true" />
        <span className="profile-photo-crop-corners" aria-hidden="true"><i /><i /><i /><i /></span>
      </div>
      <label className="profile-photo-zoom">Zoom
        <input type="range" min="1" max="3" step="0.05" value={zoom} onChange={event => { const nextZoom = Number(event.target.value); setZoom(nextZoom); setOffset(current => clampOffset(current, nextZoom)) }} />
        <output>{zoom.toFixed(1)}×</output>
      </label>
      {error && <p className="profile-photo-editor-error" role="alert">{error}</p>}
      <footer><button type="button" className="profile-photo-cancel" onClick={onCancel} disabled={savingPhoto}>Cancel</button><button type="button" className="user-profile-save" onClick={saveCrop} disabled={!dimensions || savingPhoto}>{savingPhoto ? 'Saving…' : 'Save Photo'}</button></footer>
    </section>
  </div>
}

export default function Profile({ user, preview, onUserUpdate, view, setView, role = 'User', organizationContent }) {
  const [passwordVisible, setPasswordVisible] = useState({ current: false, next: false, confirm: false })
  const [editing, setEditing] = useState(false)
  const [photo, setPhoto] = useState('')
  useEffect(() => {
    if (preview) return undefined
    let active = true
    let objectUrl = ''
    const loadOrRestorePhoto = async () => {
      try {
        objectUrl = await fetchAuthAsset('/profile/photo')
        if (objectUrl) {
          clearLegacyProfilePhoto(user)
          if (active) setPhoto(objectUrl)
          else URL.revokeObjectURL(objectUrl)
          return
        }
      } catch { /* Older profile photos may still be stored in this browser. */ }
      const localPhoto = legacyProfilePhoto(user)
      if (!localPhoto.startsWith('data:image/')) return
      try {
        objectUrl = await syncLocalProfilePhoto(user.userId || user.email, await legacyPhotoAsJpeg(localPhoto))
        clearLegacyProfilePhoto(user)
        if (active) {
          setPhoto(objectUrl)
          window.dispatchEvent(new CustomEvent('kalampusan:profile-photo', { detail: objectUrl }))
        } else URL.revokeObjectURL(objectUrl)
      } catch { /* Keep showing the local copy; a later visit can retry the sync. */ }
    }
    loadOrRestorePhoto()
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [preview, user.userId, user.email])
  const [pendingPhoto, setPendingPhoto] = useState('')
  const [notice, setNotice] = useState('')
  const [noticeType, setNoticeType] = useState('success')
  const [saving, setSaving] = useState(false)
  const [details, setDetails] = useState({ fullName: user.fullName || '', address: user.address || '', contactNumber: user.contactNumber || '', programDepartment: user.programDepartment || '' })
  const [preferences, setPreferences] = useState({ emailUpdates: true, maintenanceAlerts: true, eventReminders: false })
  const [savedPreferences, setSavedPreferences] = useState({ emailUpdates: true, maintenanceAlerts: true, eventReminders: false })
  const [savingPreferences, setSavingPreferences] = useState(false)
  const [preferencesLoaded, setPreferencesLoaded] = useState(preview)
  const [preferencesStatus, setPreferencesStatus] = useState(preview ? 'Preferences are up to date.' : 'Loading preferences…')
  const [preferencesStatusType, setPreferencesStatusType] = useState('success')
  const preferencesDirty = ['emailUpdates', 'maintenanceAlerts', 'eventReminders'].some(key => preferences[key] !== savedPreferences[key])
  const passwordFields = [
    { id: 'current', label: 'Current Password' },
    { id: 'next', label: 'New Password' },
    { id: 'confirm', label: 'Confirm Password' },
  ]

  useEffect(() => {
    if (preview) return undefined
    let active = true
    const loadPreferences = async () => {
      try {
        const result = await authRequest('/profile/preferences', { method: 'GET' })
        let next = result.preferences || { emailUpdates: true, maintenanceAlerts: true, eventReminders: false }
        if (!result.configured) {
          const oldPreferences = legacyPreferences(user)
          if (oldPreferences) {
            next = { ...next, ...oldPreferences }
            await authRequest('/profile/preferences', { method: 'PUT', body: next })
          }
        }
        clearLegacyPreferences(user)
        if (active) {
          setPreferences(next)
          setSavedPreferences(next)
          setPreferencesStatus('Preferences are up to date.')
          setPreferencesStatusType('success')
        }
      } catch { /* Keep the toggles disabled until preferences can be loaded from the database. */ }
      finally { if (active) setPreferencesLoaded(true) }
    }
    loadPreferences()
    return () => { active = false }
  }, [preview, user.userId, user.email])

  const savePreferences = next => {
    setPreferences(next)
    setPreferencesStatus('Unsaved changes. Select Save preferences to apply them.')
    setPreferencesStatusType('pending')
  }
  const persistPreferences = async () => {
    if (!preferencesDirty || savingPreferences) return
    if (preview) {
      setSavedPreferences(preferences)
      setPreferencesStatus('Preview preferences saved locally.')
      setPreferencesStatusType('success')
      return
    }
    setSavingPreferences(true)
    setPreferencesStatus('Saving preferences…')
    setPreferencesStatusType('pending')
    try {
      const result = await authRequest('/profile/preferences', { method: 'PUT', body: preferences })
      const saved = result.preferences || preferences
      setPreferences(saved)
      setSavedPreferences(saved)
      clearLegacyPreferences(user)
      setPreferencesStatus('Notification preferences saved.')
      setPreferencesStatusType('success')
    } catch (error) {
      setPreferencesStatus(error.message || 'Could not save notification preferences. Please try again.')
      setPreferencesStatusType('error')
    } finally { setSavingPreferences(false) }
  }
  const handlePhoto = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) { setNoticeType('error'); setNotice('Choose an image file to use as your profile picture.'); return }
    if (file.size > 2 * 1024 * 1024) { setNoticeType('error'); setNotice('Please choose an image smaller than 2 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') { setNoticeType('error'); setNotice('This image could not be read. Please choose another photo.'); return }
      setPendingPhoto(reader.result)
      setNotice('')
    }
    reader.onerror = () => { setNoticeType('error'); setNotice('This image could not be read. Please choose another photo.') }
    reader.readAsDataURL(file)
  }
  const savePhoto = async image => {
    try {
      if (!preview) await authRequest('/profile/photo', { body: { dataUrl: image } })
      if (!preview) clearLegacyProfilePhoto(user)
      setPhoto(image)
      window.dispatchEvent(new CustomEvent('kalampusan:profile-photo', { detail: image }))
      setPendingPhoto('')
      setNoticeType('success')
      setNotice(preview ? 'Profile picture updated in preview.' : 'Profile picture updated and saved to your account.')
      return true
    } catch {
      setNoticeType('error')
      setNotice('This image could not be saved to your account. Please try again.')
      return false
    }
  }
  const saveDetails = async event => {
    event.preventDefault(); setNotice(''); setSaving(true)
    if (!/^[\p{L}][\p{L}\p{M}\s.'’-]*$/u.test(details.fullName.trim())) { setSaving(false); setNoticeType('error'); setNotice('Enter a name using letters and standard name punctuation.'); return }
    if (details.contactNumber && details.contactNumber.replace(/\D/g, '').length < 7) { setSaving(false); setNoticeType('error'); setNotice('Enter a valid contact number, or leave it blank.'); return }
    try {
      const updated = preview ? details : await authRequest('/profile', { body: details })
      onUserUpdate?.(updated)
      setDetails(current => ({ ...current, ...updated }))
      setEditing(false); setView('overview'); setNoticeType('success'); setNotice('Your profile details have been saved.')
    } catch (error) { setNoticeType('error'); setNotice(error.message || 'Could not save your profile. Please try again.') }
    finally { setSaving(false) }
  }
  const changePassword = async event => {
    event.preventDefault(); setNotice('')
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const currentPassword = form.get('currentPassword'), newPassword = form.get('newPassword'), confirmPassword = form.get('confirmPassword')
    if (newPassword !== confirmPassword) { setNoticeType('error'); setNotice('The new passwords do not match.'); return }
    if (!/^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,64}$/.test(newPassword)) { setNoticeType('error'); setNotice('Use 8–64 characters with an uppercase letter, a number, and a special character.'); return }
    setSaving(true)
    try {
      if (!preview) await authRequest('/change-password', { body: { currentPassword, newPassword } })
      formElement.reset(); setView('overview'); setNoticeType('success'); setNotice(preview ? 'Password form is ready in preview.' : 'Your password has been changed.')
    } catch (error) { setNoticeType('error'); setNotice(error.message || 'Could not change your password. Please try again.') }
    finally { setSaving(false) }
  }

  return <section className={`user-profile-page user-profile-page-${role.toLowerCase()} user-profile-page-${view}${role === 'Operator' ? ' user-profile-page-operator' : ''}`}>
    {view === 'details' && <div className="user-profile-subpage-heading"><button type="button" className="user-profile-back-button" onClick={() => { setEditing(false); setView('overview') }} aria-label="Back to My Profile"><Icon name="fa-arrow-left" /></button><div><h2>Change Profile Details</h2><p>Update your account information below.</p></div></div>}
    <section className="user-profile-banner">
      <div className="user-profile-picture-wrap">{photo ? <ProfilePhotoViewer src={photo} alt="Profile photo" className="user-profile-picture" /> : <span className="user-profile-picture user-profile-initials">{(user.fullName || 'User').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</span>}
        <label className="user-profile-photo-button" title="Change profile picture"><Icon name="fa-camera" /><span>Change photo</span><input type="file" accept="image/*" onChange={handlePhoto} aria-label="Choose a profile picture" /></label>
      </div>
      <div className="user-profile-identity"><div className="user-profile-name-row"><h2>{user.fullName || 'Campus User'}</h2><span className="user-profile-verified"><Icon name="fa-circle-check" /> {role === 'User' ? 'VERIFIED USER' : role.toUpperCase()}</span></div><p>{user.studentId ? `Student ID: ${user.studentId} · ` : ''}{user.programDepartment || (role === 'User' ? 'College of Technology · Bachelor of Science in Information Technology (BSIT)' : 'Campus Operations · Argao Campus')}</p><p>{role === 'User' ? (user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType || 'Student') : user.role || role}{user.organizationName ? ` · ${user.organizationName}` : ''}</p></div>
    </section>
    {notice && <p className={`user-profile-notice user-profile-notice-${noticeType}`} role={noticeType === 'error' ? 'alert' : 'status'}><Icon name={noticeType === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'} /><span>{notice}</span></p>}
    <div className="user-profile-columns">
      <section className="user-profile-card user-profile-account">
        <div className="user-profile-card-heading">
          {role === 'Operator' ? <div className="operator-profile-info-title"><span><Icon name="fa-id-card" /></span><div><small>YOUR ACCOUNT</small><h3>Information</h3><p>Contact details used for campus operations.</p></div></div> : <h3>Account Information</h3>}
          {!editing && view === 'overview' && <button type="button" className="user-profile-outline-button" onClick={() => { setDetails({ fullName: user.fullName || '', address: user.address || '', contactNumber: user.contactNumber || '', programDepartment: user.programDepartment || '' }); setEditing(true); setView('details') }}>Change Details</button>}
        </div>
        <form onSubmit={saveDetails}>
          <label className="user-profile-detail-field"><span>Full Name <b>*</b></span><input required minLength="2" maxLength="100" disabled={!editing} value={details.fullName} onChange={event => setDetails(current => ({ ...current, fullName: event.target.value }))} /></label>
          <label className="user-profile-detail-field"><span>Email Address <b>*</b></span><input type="email" disabled value={user.email || ''} /></label>
          <label className="user-profile-detail-field"><span>Address</span><input maxLength="200" disabled={!editing} value={details.address} onChange={event => setDetails(current => ({ ...current, address: event.target.value }))} placeholder="Add your address" /></label>
          <label className="user-profile-detail-field"><span>Contact Number</span><input type="tel" maxLength="20" disabled={!editing} value={details.contactNumber} onChange={event => setDetails(current => ({ ...current, contactNumber: event.target.value }))} placeholder="Add your contact number" /></label>
          {editing && <label className="user-profile-detail-field"><span>Program / Department</span><input maxLength="120" disabled={user.accountType === 'Outsider'} value={details.programDepartment} onChange={event => setDetails(current => ({ ...current, programDepartment: event.target.value }))} /></label>}
          <p className="user-profile-updated">Last profile update: {user.updatedAtUtc ? new Date(user.updatedAtUtc).toLocaleDateString() : 'Today'}</p>
          <div className="user-profile-account-actions">{!editing && <button type="button" className="user-profile-outline-button" aria-expanded={view === 'password'} aria-controls="user-change-password" onClick={() => setView(current => current === 'password' ? 'overview' : 'password')}>{view === 'password' ? 'Cancel password change' : 'Change Password'}</button>}{editing && <><button type="button" className="user-profile-cancel-button" onClick={() => { setEditing(false); setView('overview') }}>Cancel</button><button type="submit" className="user-profile-save" disabled={saving}>{saving ? 'Saving…' : 'Save Details'}</button></>}</div>
        </form>
      </section>
      {role === 'User' && <section className="user-profile-card user-profile-preferences">
        <h3>Notification Preferences</h3>
        {[['emailUpdates', 'School Email Updates', 'Receive booking approvals and status logs immediately.'], ['maintenanceAlerts', 'Real-time Maintenance Alerts', 'Get urgent notifications on physical facility closures.'], ['eventReminders', 'Event Reminders', 'Receive a reminder email 2 hours before your schedule.']].map(([key, title, description]) => <label className="user-profile-toggle-row" key={key}><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" disabled={savingPreferences || (!preview && !preferencesLoaded)} checked={preferences[key]} onChange={event => savePreferences({ ...preferences, [key]: event.target.checked })} /></label>)}
        <div className="user-profile-preferences-actions"><p className={`user-profile-preferences-status is-${preferencesStatusType}`} role={preferencesStatusType === 'error' ? 'alert' : 'status'}>{preferencesStatus}</p><button type="button" className="user-profile-save" onClick={persistPreferences} disabled={!preferencesLoaded || savingPreferences || !preferencesDirty}>{savingPreferences ? 'Saving…' : 'Save preferences'}</button></div>
      </section>}
    </div>
    {view === 'overview' && organizationContent}
    {view === 'password' && <section className="user-profile-card user-profile-password" id="user-change-password">
      {role === 'Operator' ? <div className="operator-password-heading"><span className="operator-password-icon"><Icon name="fa-lock" /></span><div><small>ACCOUNT SECURITY</small><h3>Change Password</h3><p>Update your password to keep your operations account secure.</p></div><span className="operator-password-private"><Icon name="fa-shield-halved" /> Private</span></div> : <h3>Change Password</h3>}
      <form onSubmit={changePassword}>
        {passwordFields.map(field => <label className="user-profile-field" key={field.id}>
          <span>{field.label} <b>*</b></span>
          <span className="user-profile-input-wrap"><input name={field.id === 'current' ? 'currentPassword' : field.id === 'next' ? 'newPassword' : 'confirmPassword'} required minLength={field.id === 'current' ? undefined : 8} maxLength={64} type={passwordVisible[field.id] ? 'text' : 'password'} autoComplete={field.id === 'current' ? 'current-password' : 'new-password'} placeholder={`Enter ${field.label.toLowerCase()}`} /><button type="button" aria-label={`${passwordVisible[field.id] ? 'Hide' : 'Show'} ${field.label.toLowerCase()}`} onClick={() => setPasswordVisible(current => ({ ...current, [field.id]: !current[field.id] }))}><Icon name={passwordVisible[field.id] ? 'fa-eye-slash' : 'fa-eye'} /></button></span>
          {field.id === 'next' && role !== 'Operator' && <span className="user-profile-password-rules"><strong>For a stronger password:</strong><span>At least 8 characters</span><span>At least one uppercase letter</span><span>At least one number</span><span>At least one special character</span><span>Use a password you don’t use for another account.</span></span>}
        </label>)}
        {role === 'Operator' && <aside className="operator-password-guidance"><strong><Icon name="fa-shield-halved" /> Password checklist</strong><ul><li>At least 8 characters</li><li>At least one uppercase letter</li><li>At least one number</li><li>At least one special character</li><li>Choose a password you don’t use for another account.</li></ul></aside>}
        <button className="user-profile-save" type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update Password'}</button>
      </form>
    </section>}
    {pendingPhoto && <ProfilePhotoEditor source={pendingPhoto} onCancel={() => { setPendingPhoto(''); setNoticeType('success'); setNotice('Photo change canceled. Your current profile picture is unchanged.') }} onSave={savePhoto} />}
  </section>
}
