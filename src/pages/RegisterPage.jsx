import { useEffect, useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import { FormNotice, PasswordField, PasswordGuidance, TextField } from '../components/AuthFields'
import { meetsPasswordRequirements } from '../utils/passwordRules'
import { authRequest } from '../services/authApi'
import '../styles/AuthPages.css'

const ACCOUNT_TYPES = [
  { value: 'Student', label: 'Student' },
  { value: 'Faculty / Staff', label: 'Faculty / Staff' },
  { value: 'Outsider', label: 'Outsider' },
]

const legalContent = {
  terms: {
    title: 'Booking Terms',
    intro: 'Please review the current Kalampusan Gym booking rules before creating an account.',
    sections: [
      ['Advance notice', 'Submit booking requests at least two days before the event date.'],
      ['Review and confirmation', 'Every request is subject to admin or staff review. A request is not confirmed until it is approved.'],
      ['Organization bookings', 'Recognized school organization or program bookings are free and prioritized. A student may request to represent one organization listed in the portal as its President or Vice President after that organization’s faculty adviser approves the role.'],
      ['Personal and outsider bookings', 'Faculty or staff personal-use requests follow the applicable outsider fee. Outsider bookings are ₱15,000 per 4-hour period when approved. Pay applicable fees at the campus cashier after approval.'],
      ['Facility use', 'Provide accurate event details and follow campus instructions for the gym, equipment, safety, and facility care.'],
    ],
    note: 'These terms summarize the current project rules. Campus administration may provide additional facility instructions.',
  },
  privacy: {
    title: 'Privacy Policy',
    intro: 'Kalampusan uses your information to provide the account and gym booking service.',
    sections: [
      ['Information used', 'The service uses your name, email, account type, profile and contact details, organization role, and booking information.'],
      ['How it is used', 'This information supports account access, organization eligibility, booking review, status updates, and related support. Authorized staff and relevant faculty advisers may see information needed for those tasks.'],
      ['Booking Assistant', 'Messages sent to the AI Booking Assistant may be processed by Gemini to produce a reply. Do not include passwords, verification codes, or sensitive personal details in chat.'],
      ['Questions', 'For questions about information in this project, contact the campus staff responsible for the booking service.'],
    ],
    note: 'This is the project’s privacy summary and should be reviewed by the campus before public release.',
  },
}

function LegalInfoModal({ view, onClose, onChangeView }) {
  if (!view) return null
  const content = legalContent[view]
  const otherView = view === 'terms' ? 'privacy' : 'terms'
  return <div className="legal-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="legal-modal" role="dialog" aria-modal="true" aria-labelledby="legal-modal-title">
      <header><div><span className="legal-modal-icon"><i className={`fa-solid ${view === 'terms' ? 'fa-file-contract' : 'fa-shield-halved'}`} aria-hidden="true" /></span><div><h2 id="legal-modal-title">{content.title}</h2><p>{content.intro}</p></div></div><button type="button" className="legal-modal-close" aria-label="Close dialog" onClick={onClose}><i className="fa-solid fa-xmark" aria-hidden="true" /></button></header>
      <div className="legal-modal-content">{content.sections.map(([heading, body]) => <section key={heading}><h3>{heading}</h3><p>{body}</p></section>)}<p className="legal-modal-note">{content.note}</p></div>
      <footer><button type="button" className="legal-modal-switch" onClick={() => onChangeView(otherView)}>Read the {content.title === 'Booking Terms' ? 'Privacy Policy' : 'Booking Terms'}</button><button type="button" className="legal-modal-done" onClick={onClose}>Done</button></footer>
    </section>
  </div>
}

export default function RegisterPage({ navigate, onRegistered }) {
  const [accountType, setAccountType] = useState('Student')
  const [data, setData] = useState({ fullName: '', email: '', studentId: '', facultyStaffId: '', programDepartment: 'BSIT', address: '', contactNumber: '', password: '', confirmPassword: '', acceptedTerms: false })
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [legalView, setLegalView] = useState(null)
  useEffect(() => {
    if (!legalView) return undefined
    const closeOnEscape = event => { if (event.key === 'Escape') setLegalView(null) }
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [legalView])
  const update = event => setData(previous => ({ ...previous, [event.target.name]: event.target.value }))
  const updateId = event => {
    const { name, value } = event.target
    const digits = value.replace(/\D/g, '')
    setData(previous => ({ ...previous, [name]: name === 'studentId' ? digits.slice(0, 7) : digits.slice(0, 50) }))
  }
  const programLabel = accountType === 'Student' ? 'Program *' : accountType === 'Faculty / Staff' ? 'Department / Office *' : 'Organization / Affiliation (optional)'
  const programRequired = accountType !== 'Outsider'

  const chooseType = type => {
    setAccountType(type)
    setData(previous => ({ ...previous, programDepartment: type === 'Student' ? 'BSIT' : '' }))
    setNotice('')
  }

  const submit = async event => {
    event.preventDefault()
    setNotice('')
    if (!meetsPasswordRequirements(data.password)) { setNotice('Please meet all password requirements before creating your account.'); return }
    if (data.password !== data.confirmPassword) { setNotice('Your passwords do not match.'); return }
    if (!data.acceptedTerms) { setNotice('Please agree to the Terms and Privacy Policy.'); return }
    setBusy(true)
    try {
      await authRequest('/register', {
        body: {
          fullName: data.fullName.trim(),
          email: data.email.trim(),
          password: data.password,
          accountType,
          studentId: accountType === 'Student' ? data.studentId.trim() : null,
          facultyStaffId: accountType === 'Faculty / Staff' ? data.facultyStaffId.trim() || null : null,
          programDepartment: data.programDepartment.trim() || null,
          address: data.address.trim() || null,
          contactNumber: data.contactNumber.trim() || null,
          acceptedTerms: data.acceptedTerms,
        },
      })
      onRegistered(data.email.trim())
    } catch (error) {
      setNotice(error.message)
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout isRegister title="Create an Account" description="Fill out the information below to create an account." onBack={() => navigate('welcome')}>
    <form onSubmit={submit} className="auth-form register-form">
      <TextField className="register-name" label="Full Name" name="fullName" placeholder="Enter your full name" autoComplete="name" value={data.fullName} onChange={update} maxLength={100} />
      <TextField className="register-email" label="Email Address" name="email" type="email" placeholder="Enter your email address" autoComplete="email" value={data.email} onChange={update} maxLength={254} />
      <fieldset className="field account-type-field">
        <legend className="field-label">Account Type *</legend>
        <div className="type-tabs" role="group" aria-label="Account Type">
          {ACCOUNT_TYPES.map(type => <button key={type.value} type="button" className={`type-tab ${accountType === type.value ? 'active' : ''}`} aria-pressed={accountType === type.value} onClick={() => chooseType(type.value)}>{type.label}</button>)}
        </div>
      </fieldset>
      {accountType === 'Student' && <TextField className="register-id" label="Student ID" name="studentId" placeholder="Enter your 7-digit student ID" value={data.studentId} onChange={updateId} required maxLength={7} inputMode="numeric" pattern="[0-9]{7}" title="Enter exactly 7 digits. Letters and symbols are not allowed." />}
      {accountType === 'Faculty / Staff' && <TextField className="register-id" label="Faculty / Staff ID (optional)" name="facultyStaffId" placeholder="Enter your staff ID if available" value={data.facultyStaffId} onChange={updateId} required={false} maxLength={50} inputMode="numeric" pattern="[0-9]*" title="Use digits only; letters and symbols are not allowed." />}
      <div className={`program-field ${accountType === 'Outsider' ? 'register-id' : 'register-program'}`}>
        <TextField label={programLabel} name="programDepartment" placeholder={accountType === 'Student' ? 'Enter your program' : 'Enter department or affiliation'} value={data.programDepartment} onChange={update} required={programRequired} maxLength={120} />
        {accountType === 'Student' && <small className="field-hint">Use your enrolled program; you can add an organization when booking.</small>}
      </div>
      <TextField className="register-address" label="Address (optional)" name="address" placeholder="Enter your address" autoComplete="street-address" value={data.address} onChange={update} required={false} maxLength={200} />
      <TextField className="register-contact" label="Contact Number (optional)" name="contactNumber" type="tel" placeholder="Enter contact number" autoComplete="tel" value={data.contactNumber} onChange={update} required={false} maxLength={20} />
      <div className="password-row">
        <PasswordField label="Password" name="password" autoComplete="new-password" value={data.password} onChange={update} minLength={8} maxLength={64} />
        <PasswordField label="Confirm Password" name="confirmPassword" placeholder="Confirm password" autoComplete="new-password" value={data.confirmPassword} onChange={update} minLength={8} maxLength={64} />
      </div>
      <PasswordGuidance value={data.password} />
      <div className="registration-consent"><label className="checkbox-text consent"><input type="checkbox" checked={data.acceptedTerms} onChange={event => setData(previous => ({ ...previous, acceptedTerms: event.target.checked }))} required /> I have read and agree to</label><div><button type="button" onClick={() => setLegalView('terms')}>Booking Terms</button><span aria-hidden="true">·</span><button type="button" onClick={() => setLegalView('privacy')}>Privacy Policy</button></div></div>
      <FormNotice>{notice}</FormNotice>
      <button className="primary-btn full-btn" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
    </form>
    <p className="switch-page">Already have an account? <button className="text-link" onClick={() => navigate('login')}>Login</button></p>
    <LegalInfoModal view={legalView} onClose={() => setLegalView(null)} onChangeView={setLegalView} />
  </AuthLayout>
}
