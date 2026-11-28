import { useState } from 'react'

export function TextField({ label, name, type = 'text', placeholder, value, onChange, autoComplete, required = true, maxLength }) {
  return <label className="field">
    <span className="field-label">{label}</span>
    <span className="input-wrap"><input name={name} type={type} placeholder={placeholder} value={value} onChange={onChange} required={required} autoComplete={autoComplete} maxLength={maxLength} /></span>
  </label>
}

export function PasswordField({ label = 'Password', name = 'password', value, onChange, placeholder = 'Enter your password', autoComplete = 'current-password', required = true, minLength, maxLength }) {
  const [visible, setVisible] = useState(false)
  return <div className="field">
    <label className="field-label" htmlFor={name}>{label}</label>
    <span className="input-wrap">
      <input id={name} name={name} type={visible ? 'text' : 'password'} placeholder={placeholder} autoComplete={autoComplete} value={value} onChange={onChange} required={required} minLength={minLength} maxLength={maxLength} />
      <button className="show-pass" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} title={visible ? 'Hide password' : 'Show password'}>
        <i className={`fa-solid ${visible ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true" />
      </button>
    </span>
  </div>
}

export function passwordRequirements(value = '') {
  return [
    { label: 'At least 8 characters', met: value.length >= 8 },
    { label: 'At least one uppercase letter', met: /[A-Z]/.test(value) },
    { label: 'At least one number', met: /\d/.test(value) },
    { label: 'At least one special character (for example: ! @ #)', met: /[^A-Za-z0-9]/.test(value) },
  ]
}

export function meetsPasswordRequirements(value = '') {
  return passwordRequirements(value).every(requirement => requirement.met)
}

export function PasswordGuidance({ value }) {
  const requirements = passwordRequirements(value)
  const complete = requirements.every(requirement => requirement.met)
  return <section className="password-guidance" aria-label="Password requirements" aria-live="polite">
    <div className="password-guidance-heading"><strong>Password requirements</strong><span className={complete ? 'complete' : ''}>{complete ? 'All requirements met' : 'Complete all 4'}</span></div>
    <ul>{requirements.map(requirement => <li key={requirement.label} className={requirement.met ? 'met' : ''}><i className={`fa-solid ${requirement.met ? 'fa-circle-check' : 'fa-circle'}`} aria-hidden="true" /><span>{requirement.label}</span></li>)}</ul>
    <small>Use a unique password that you don’t use for another account.</small>
  </section>
}

export function FormNotice({ children, kind = 'error' }) {
  if (!children) return null
  return <p role={kind === 'error' ? 'alert' : 'status'} className={`form-feedback ${kind === 'error' ? 'form-feedback-error' : ''}`}>{children}</p>
}
