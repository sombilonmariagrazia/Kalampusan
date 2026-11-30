import { useState } from 'react'
import { authRequest } from '../services/authApi'
import '../styles/UserDashboard.css'

function Icon({ name }) {
  return <i className={`fa-solid ${name}`} aria-hidden="true" />
}

export default function Profile({ user, preview, onUserUpdate, view, setView, role = 'User', organizationContent }) {
  const [passwordVisible, setPasswordVisible] = useState({ current: false, next: false, confirm: false })
  const [editing, setEditing] = useState(false)
  const [photo, setPhoto] = useState(() => { try { return localStorage.getItem(`kalampusan.profile-photo.${user.userId || user.email}`) || '' } catch { return '' } })
  const [notice, setNotice] = useState('')
  const [noticeType, setNoticeType] = useState('success')
  const [saving, setSaving] = useState(false)
  const [details, setDetails] = useState({ fullName: user.fullName || '', address: user.address || '', contactNumber: user.contactNumber || '', programDepartment: user.programDepartment || '' })
  const [preferences, setPreferences] = useState(() => {
    try { return { language: 'English (United States)', theme: 'System Adaptive (Light Theme)', emailUpdates: true, maintenanceAlerts: true, eventReminders: false, ...JSON.parse(localStorage.getItem(`kalampusan.profile-preferences.${user.userId || user.email}`) || '{}') } }
    catch { return { language: 'English (United States)', theme: 'System Adaptive (Light Theme)', emailUpdates: true, maintenanceAlerts: true, eventReminders: false } }
  })
  const passwordFields = [
    { id: 'current', label: 'Current Password' },
    { id: 'next', label: 'New Password' },
    { id: 'confirm', label: 'Confirm Password' },
  ]

  const savePreferences = next => {
    setPreferences(next)
    try { localStorage.setItem(`kalampusan.profile-preferences.${user.userId || user.email}`, JSON.stringify(next)) } catch { /* Preferences stay available for this session. */ }
  }
  const handlePhoto = event => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { setNoticeType('error'); setNotice('Choose an image file to use as your profile picture.'); return }
    if (file.size > 2 * 1024 * 1024) { setNoticeType('error'); setNotice('Please choose an image smaller than 2 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => {
      const image = String(reader.result)
      setPhoto(image)
      try { localStorage.setItem(`kalampusan.profile-photo.${user.userId || user.email}`, image); window.dispatchEvent(new CustomEvent('kalampusan:profile-photo', { detail: image })); setNoticeType('success'); setNotice('Profile picture updated on this device.') }
      catch { setNoticeType('error'); setNotice('This image could not be saved in this browser. Try a smaller image.') }
    }
    reader.readAsDataURL(file)
    event.target.value = ''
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

  return <section className={`user-profile-page user-profile-page-${view}`}>
    {view !== 'overview' && <div className="user-profile-subpage-heading"><button type="button" className="user-profile-back-button" onClick={() => { setEditing(false); setView('overview') }} aria-label="Back to My Profile"><Icon name="fa-arrow-left" /></button><div><h2>{view === 'password' ? 'Change Password' : 'Change Profile Details'}</h2><p>{view === 'password' ? 'Choose a new password to keep your account secure.' : 'Update your account information below.'}</p></div></div>}
    <section className="user-profile-banner">
      <div className="user-profile-picture-wrap">{photo ? <img src={photo} alt="Profile" className="user-profile-picture" /> : <span className="user-profile-picture user-profile-initials">{(user.fullName || 'User').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</span>}
        <label className="user-profile-photo-button" title="Change profile picture"><Icon name="fa-camera" /><span>Change photo</span><input type="file" accept="image/*" onChange={handlePhoto} aria-label="Choose a profile picture" /></label>
      </div>
      <div className="user-profile-identity"><div className="user-profile-name-row"><h2>{user.fullName || 'Campus User'}</h2><span className="user-profile-verified"><Icon name="fa-circle-check" /> {role === 'User' ? 'VERIFIED USER' : role.toUpperCase()}</span></div><p>{user.studentId ? `Student ID: ${user.studentId} · ` : ''}{user.programDepartment || (role === 'User' ? 'College of Technology · Bachelor of Science in Information Technology (BSIT)' : 'Campus Operations · Argao Campus')}</p><p>{role === 'User' ? (user.accountType === 'FacultyStaff' ? 'Faculty / Staff' : user.accountType || 'Student') : user.role || role}{user.organizationName ? ` · ${user.organizationName}` : ''}</p></div>
    </section>
    {notice && <p className={`user-profile-notice user-profile-notice-${noticeType}`} role={noticeType === 'error' ? 'alert' : 'status'}><Icon name={noticeType === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'} /><span>{notice}</span></p>}
    <div className="user-profile-columns">
      <section className="user-profile-card user-profile-account">
        <div className="user-profile-card-heading"><h3>Account Information</h3>{!editing && view === 'overview' && <button type="button" className="user-profile-outline-button" onClick={() => { setDetails({ fullName: user.fullName || '', address: user.address || '', contactNumber: user.contactNumber || '', programDepartment: user.programDepartment || '' }); setEditing(true); setView('details') }}>Change Details</button>}</div>
        <form onSubmit={saveDetails}>
          <label className="user-profile-detail-field"><span>Full Name <b>*</b></span><input required minLength="2" maxLength="100" disabled={!editing} value={details.fullName} onChange={event => setDetails(current => ({ ...current, fullName: event.target.value }))} /></label>
          <label className="user-profile-detail-field"><span>Email Address <b>*</b></span><input type="email" disabled value={user.email || ''} /></label>
          <label className="user-profile-detail-field"><span>Address</span><input maxLength="200" disabled={!editing} value={details.address} onChange={event => setDetails(current => ({ ...current, address: event.target.value }))} placeholder="Add your address" /></label>
          <label className="user-profile-detail-field"><span>Contact Number</span><input type="tel" maxLength="20" disabled={!editing} value={details.contactNumber} onChange={event => setDetails(current => ({ ...current, contactNumber: event.target.value }))} placeholder="Add your contact number" /></label>
          {editing && <label className="user-profile-detail-field"><span>Program / Department</span><input maxLength="120" disabled={user.accountType === 'Outsider'} value={details.programDepartment} onChange={event => setDetails(current => ({ ...current, programDepartment: event.target.value }))} /></label>}
          <p className="user-profile-updated">Last profile update: {user.updatedAtUtc ? new Date(user.updatedAtUtc).toLocaleDateString() : 'Today'}</p>
          <div className="user-profile-account-actions">{view === 'overview' && <button type="button" className="user-profile-outline-button" onClick={() => setView('password')}>Change Password</button>}{editing && <><button type="button" className="user-profile-cancel-button" onClick={() => { setEditing(false); setView('overview') }}>Cancel</button><button type="submit" className="user-profile-save" disabled={saving}>{saving ? 'Saving…' : 'Save Details'}</button></>}</div>
        </form>
      </section>
      {role === 'User' && <section className="user-profile-card user-profile-preferences">
        <h3>System Preferences</h3>
        <label className="user-profile-detail-field"><span>Default Display Language</span><select value={preferences.language} onChange={event => savePreferences({ ...preferences, language: event.target.value })}><option>English (United States)</option><option>Filipino</option></select></label>
        <label className="user-profile-detail-field"><span>Portal Theme Mode</span><select value={preferences.theme} onChange={event => savePreferences({ ...preferences, theme: event.target.value })}><option>System Adaptive (Light Theme)</option><option>Light Theme</option><option>Dark Theme</option></select></label>
        <h4>Notification Rules</h4>
        {[['emailUpdates', 'School Email Updates', 'Receive booking approvals and status logs immediately.'], ['maintenanceAlerts', 'Real-time Maintenance Alerts', 'Get urgent notifications on physical facility closures.'], ['eventReminders', 'Event Reminders', 'Receive a reminder email 2 hours before your schedule.']].map(([key, title, description]) => <label className="user-profile-toggle-row" key={key}><span><strong>{title}</strong><small>{description}</small></span><input type="checkbox" checked={preferences[key]} onChange={event => savePreferences({ ...preferences, [key]: event.target.checked })} /></label>)}
      </section>}
    </div>
    {view === 'overview' && organizationContent}
    {view === 'password' && <section className="user-profile-card user-profile-password" id="user-change-password">
      <h3>Change Password</h3>
      <form onSubmit={changePassword}>
        {passwordFields.map(field => <label className="user-profile-field" key={field.id}>
          <span>{field.label} <b>*</b></span>
          <span className="user-profile-input-wrap"><input name={field.id === 'current' ? 'currentPassword' : field.id === 'next' ? 'newPassword' : 'confirmPassword'} required minLength={field.id === 'current' ? undefined : 8} maxLength={64} type={passwordVisible[field.id] ? 'text' : 'password'} autoComplete={field.id === 'current' ? 'current-password' : 'new-password'} placeholder={`Enter ${field.label.toLowerCase()}`} /><button type="button" aria-label={`${passwordVisible[field.id] ? 'Hide' : 'Show'} ${field.label.toLowerCase()}`} onClick={() => setPasswordVisible(current => ({ ...current, [field.id]: !current[field.id] }))}><Icon name={passwordVisible[field.id] ? 'fa-eye-slash' : 'fa-eye'} /></button></span>
          {field.id === 'next' && <span className="user-profile-password-rules"><strong>For a stronger password:</strong><span>At least 8 characters</span><span>At least one uppercase letter</span><span>At least one number</span><span>At least one special character</span><span>Use a password you don’t use for another account.</span></span>}
        </label>)}
        <button className="user-profile-save" type="submit" disabled={saving}>{saving ? 'Updating…' : 'Update Password'}</button>
      </form>
    </section>}
  </section>
}
