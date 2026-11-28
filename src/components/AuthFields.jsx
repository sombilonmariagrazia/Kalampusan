import { useState } from 'react'

export function TextField({ label, name, type = 'text', placeholder, value, onChange, autoComplete, required = true, maxLength }) {
  return <label className="field">
    <span className="field-label">{label}</span>
    <span className="input-wrap"><input name={name} type={type} placeholder={placeholder} value={value} onChange={onChange} required={required} autoComplete={autoComplete} maxLength={maxLength} /></span>
  </label>
}

export function PasswordField({ label = 'Password', name = 'password', value, onChange, placeholder = 'Enter your password', autoComplete = 'current-password', required = true }) {
  const [visible, setVisible] = useState(false)
  return <div className="field">
    <label className="field-label" htmlFor={name}>{label}</label>
    <span className="input-wrap">
      <input id={name} name={name} type={visible ? 'text' : 'password'} placeholder={placeholder} autoComplete={autoComplete} value={value} onChange={onChange} required={required} minLength={name === 'password' ? 8 : undefined} maxLength={name === 'password' ? 64 : undefined} />
      <button className="show-pass" type="button" onClick={() => setVisible(!visible)} aria-label={visible ? 'Hide password' : 'Show password'} title={visible ? 'Hide password' : 'Show password'}>
        <i className={`fa-solid ${visible ? 'fa-eye-slash' : 'fa-eye'}`} aria-hidden="true" />
      </button>
    </span>
  </div>
}

export function FormNotice({ children, kind = 'error' }) {
  if (!children) return null
  return <p role={kind === 'error' ? 'alert' : 'status'} className={`form-feedback ${kind === 'error' ? 'form-feedback-error' : ''}`}>{children}</p>
}
