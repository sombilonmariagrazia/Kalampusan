import { useEffect, useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import { FormNotice, PasswordField, PasswordGuidance, TextField } from '../components/AuthFields'
import { meetsPasswordRequirements } from '../utils/passwordRules'
import { apiBaseUrl, authRequest, developmentMailboxEnabled, fetchDevelopmentEmail } from '../services/authApi'
import '../styles/AuthPages.css'

function DevelopmentInbox({ email }) {
  const [messages, setMessages] = useState([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [enabled, setEnabled] = useState(null)

  useEffect(() => {
    let cancelled = false
    developmentMailboxEnabled().then(enabled => { if (!cancelled) setEnabled(enabled) })
    return () => { cancelled = true }
  }, [])

  if (!import.meta.env.DEV || !email || enabled !== true) return null

  const load = async () => {
    setBusy(true)
    setNotice('')
    try {
      const data = await fetchDevelopmentEmail(email)
      setMessages(data)
      if (!data.length) setNotice('No message yet. Request a code, then check again.')
    } catch (error) { setNotice(error.message) }
    finally { setBusy(false) }
  }

  return <div className="dev-inbox">
    <button type="button" className="text-link" onClick={load} disabled={busy}>{busy ? 'Checking…' : 'Check local development inbox'}</button>
    {notice && <p className="dev-inbox-note">{notice}</p>}
    {messages.map((message, index) => <p key={`${message.sentAtUtc}-${index}`} className="dev-email"><strong>{message.subject}</strong><br />Code: <b>{message.code}</b></p>)}
    <small>Development only · {apiBaseUrl || 'Vite local API proxy'}</small>
  </div>
}

export default function AuthFlowPage({ page, email, resetCode, setEmail, setResetCode, navigate }) {
  const [formEmail, setFormEmail] = useState(email || '')
  const [code, setCode] = useState(resetCode || '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [notice, setNotice] = useState('')
  const [noticeKind, setNoticeKind] = useState('error')
  const [busy, setBusy] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)

  useEffect(() => {
    if (resendCooldown <= 0) return undefined
    const timer = window.setTimeout(() => setResendCooldown(value => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])

  const resendLabel = resendCooldown > 0
    ? `Resend code in ${Math.floor(resendCooldown / 60)}:${String(resendCooldown % 60).padStart(2, '0')}`
    : 'Resend code'

  const run = async (event, action) => {
    event.preventDefault()
    setNotice('')
    setNoticeKind('error')
    setBusy(true)
    try { await action() }
    catch (error) { setNoticeKind('error'); setNotice(error.message); if (error.retryAfterSeconds) setResendCooldown(error.retryAfterSeconds) }
    finally { setBusy(false) }
  }

  if (page === 'verify-email') return <AuthLayout cardClassName="auth-flow-card" title="Verify Your Email" description={`Enter the 6-digit code sent to ${email}.`} onBack={() => navigate('register')}>
    <form className="auth-form flow-form" onSubmit={event => run(event, async () => {
      await authRequest('/verify-email', { body: { email, code } })
      setResetCode('')
      navigate('registration-success')
    })}>
      <TextField label="Verification Code" name="code" placeholder="Enter 6-digit code" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required maxLength={6} />
      <DevelopmentInbox email={email} />
      <FormNotice>{notice}</FormNotice>
      <button className="primary-btn full-btn" disabled={busy || code.length !== 6}>{busy ? 'Verifying…' : 'Verify Email'}</button>
    </form>
    <p className="switch-page">Didn&apos;t receive it? <button className="text-link" type="button" disabled={busy || resendCooldown > 0} onClick={event => run(event, async () => { await authRequest('/resend-verification', { body: { email } }); setCode(''); setResendCooldown(0) })}>{busy ? 'Sending…' : resendLabel}</button></p>
  </AuthLayout>

  if (page === 'registration-success') return <AuthLayout cardClassName="auth-flow-card" title="Account Created" description="Your email has been verified and your account is ready." onBack={() => navigate('login')}>
    <div className="auth-success"><span className="success-icon"><i className="fa-solid fa-check" aria-hidden="true" /></span><p>You can now sign in to KALAMPUSAN.</p><button className="primary-btn full-btn" onClick={() => navigate('login')}>Continue to Login</button></div>
  </AuthLayout>

  if (page === 'forgot-password') return <AuthLayout cardClassName="auth-flow-card" title="Forgot Password?" description="Enter your email and we’ll send you a reset code." onBack={() => navigate('login')}>
    <form className="auth-form flow-form" onSubmit={event => run(event, async () => {
      await authRequest('/forgot-password', { body: { email: formEmail.trim() } })
      setEmail(formEmail.trim())
      setResetCode('')
      setCode('')
      navigate('forgot-code')
    })}>
      <TextField label="Email Address" name="email" type="email" placeholder="Enter your email" value={formEmail} onChange={event => setFormEmail(event.target.value)} autoComplete="email" maxLength={254} />
      <FormNotice>{notice}</FormNotice>
      <button className="primary-btn full-btn" disabled={busy}>{busy ? 'Sending…' : 'Send Reset Code'}</button>
    </form>
  </AuthLayout>

  if (page === 'forgot-code') return <AuthLayout cardClassName="auth-flow-card" title="Check Your Email" description={`If an active, verified account uses ${email}, a reset code should arrive. Check your inbox and spam folder.`} onBack={() => navigate('forgot-password')}>
    <form className="auth-form flow-form" onSubmit={event => run(event, async () => {
      await authRequest('/validate-reset-code', { body: { email, code } })
      setResetCode(code)
      navigate('new-password')
    })}>
      <TextField label="Reset Code" name="code" placeholder="Enter 6-digit code" value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} maxLength={6} />
      <DevelopmentInbox email={email} />
      <FormNotice kind={noticeKind}>{notice}</FormNotice>
      <button className="primary-btn full-btn" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Continue'}</button>
    </form>
    <p className="switch-page">Need another code? <button className="text-link" type="button" disabled={busy || resendCooldown > 0} onClick={event => run(event, async () => { await authRequest('/forgot-password', { body: { email } }); setCode(''); setResetCode(''); setResendCooldown(0); setNoticeKind('success'); setNotice('If an active account uses that email, a new reset code will be sent shortly.') })}>{busy ? 'Sending…' : resendLabel}</button></p>
  </AuthLayout>

  if (page === 'new-password') return <AuthLayout cardClassName="auth-flow-card" title="Create a New Password" description="Choose a new password for your account." onBack={() => navigate('forgot-code')}>
    <form className="auth-form flow-form" onSubmit={event => run(event, async () => {
      if (!meetsPasswordRequirements(password)) throw new Error('Please meet all password requirements before resetting your password.')
      if (password !== confirm) throw new Error('Your passwords do not match.')
      await authRequest('/reset-password', { body: { email, code: resetCode, password } })
      setResetCode('')
      navigate('reset-success')
    })}>
      <PasswordField label="New Password" name="password" autoComplete="new-password" value={password} onChange={event => setPassword(event.target.value)} minLength={8} maxLength={64} />
      <PasswordField label="Confirm New Password" name="confirmPassword" autoComplete="new-password" placeholder="Confirm your new password" value={confirm} onChange={event => setConfirm(event.target.value)} minLength={8} maxLength={64} />
      <PasswordGuidance value={password} />
      <FormNotice>{notice}</FormNotice>
      <button className="primary-btn full-btn" disabled={busy}>{busy ? 'Updating…' : 'Reset Password'}</button>
    </form>
  </AuthLayout>

  return <AuthLayout cardClassName="auth-flow-card" title="Password Reset Complete" description="Your password has been updated successfully." onBack={() => navigate('login')}>
    <div className="auth-success"><span className="success-icon"><i className="fa-solid fa-check" aria-hidden="true" /></span><p>Sign in using your new password.</p><button className="primary-btn full-btn" onClick={() => navigate('login')}>Back to Login</button></div>
  </AuthLayout>
}
