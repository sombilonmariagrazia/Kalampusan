import { useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import { FormNotice, PasswordField, PasswordGuidance, TextField, meetsPasswordRequirements } from '../components/AuthFields'
import { authRequest } from '../services/authApi'
import '../styles/AuthPages.css'

const ACCOUNT_TYPES = [
  { value: 'Student', label: 'Student' },
  { value: 'Faculty / Staff', label: 'Faculty / Staff' },
  { value: 'Outsider', label: 'Outsider' },
]

export default function RegisterPage({ navigate, onRegistered }) {
  const [accountType, setAccountType] = useState('Student')
  const [data, setData] = useState({ fullName: '', email: '', programDepartment: 'BSIT', address: '', contactNumber: '', password: '', confirmPassword: '', acceptedTerms: false })
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const update = event => setData(previous => ({ ...previous, [event.target.name]: event.target.value }))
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
      <TextField label="Full Name" name="fullName" placeholder="Enter your full name" autoComplete="name" value={data.fullName} onChange={update} maxLength={100} />
      <TextField label="Email Address" name="email" type="email" placeholder="Enter your email address" autoComplete="email" value={data.email} onChange={update} maxLength={254} />
      <fieldset className="field account-type-field">
        <legend className="field-label">Account Type *</legend>
        <div className="type-tabs" role="group" aria-label="Account Type">
          {ACCOUNT_TYPES.map(type => <button key={type.value} type="button" className={`type-tab ${accountType === type.value ? 'active' : ''}`} aria-pressed={accountType === type.value} onClick={() => chooseType(type.value)}>{type.label}</button>)}
        </div>
      </fieldset>
      <div className="program-field">
        <TextField label={programLabel} name="programDepartment" placeholder={accountType === 'Student' ? 'Enter your program' : 'Enter department or affiliation'} value={data.programDepartment} onChange={update} required={programRequired} maxLength={120} />
        {accountType === 'Student' && <small className="field-hint">Use your enrolled program; you can add an organization when booking.</small>}
      </div>
      <TextField label="Address (optional)" name="address" placeholder="Enter your address" autoComplete="street-address" value={data.address} onChange={update} required={false} maxLength={200} />
      <TextField label="Contact Number (optional)" name="contactNumber" type="tel" placeholder="Enter contact number" autoComplete="tel" value={data.contactNumber} onChange={update} required={false} maxLength={20} />
      <div className="password-row">
        <PasswordField label="Password" name="password" autoComplete="new-password" value={data.password} onChange={update} minLength={8} maxLength={64} />
        <PasswordField label="Confirm Password" name="confirmPassword" placeholder="Confirm password" autoComplete="new-password" value={data.confirmPassword} onChange={update} minLength={8} maxLength={64} />
      </div>
      <PasswordGuidance value={data.password} />
      <label className="checkbox-text consent"><input type="checkbox" checked={data.acceptedTerms} onChange={event => setData(previous => ({ ...previous, acceptedTerms: event.target.checked }))} required /> I agree to the Terms and Privacy Policy.</label>
      <FormNotice>{notice}</FormNotice>
      <button className="primary-btn full-btn" type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Register'}</button>
    </form>
    <p className="switch-page">Already have an account? <button className="text-link" onClick={() => navigate('login')}>Login</button></p>
  </AuthLayout>
}
