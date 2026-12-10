import { useEffect, useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import { FormNotice, PasswordField, TextField } from '../components/AuthFields'
import { authRequest, fetchCurrentUser, setAccessToken } from '../services/authApi'
import '../styles/AuthPages.css'

export default function LoginPage({ navigate, onSuccess, onVerificationNeeded }) {
  const [form, setForm] = useState({ email: '', password: '', rememberMe: false })
  const [feedback, setFeedback] = useState('')
  const [needsVerification, setNeedsVerification] = useState(false)
  const [busy, setBusy] = useState(false)
  const [resending, setResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  useEffect(() => {
    if (resendCooldown <= 0) return undefined
    const timer = window.setTimeout(() => setResendCooldown(value => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])
  const update = event => setForm(previous => ({ ...previous, [event.target.name]: event.target.value }))

  const submit = async event => {
    event.preventDefault()
    setFeedback('')
    setNeedsVerification(false)
    setBusy(true)
    try {
      const data = await authRequest('/login', { body: form })
      setAccessToken(data.accessToken)
      onSuccess(await fetchCurrentUser())
    } catch (error) {
      setFeedback(error.message)
      setNeedsVerification(error.message === 'Please verify your email before signing in.')
    } finally {
      setBusy(false)
    }
  }

  return <AuthLayout cardClassName="login-card" title="Login to Your Account" description="Enter your credentials to continue." onBack={() => navigate('welcome')}>
    <form onSubmit={submit} className="auth-form login-form">
      <TextField label="Email Address" name="email" type="email" placeholder="Enter your email" autoComplete="email" value={form.email} onChange={update} maxLength={254} />
      <PasswordField value={form.password} onChange={update} />
      <div className="form-options">
        <label className="checkbox-text"><input type="checkbox" name="rememberMe" checked={form.rememberMe} onChange={event => setForm(previous => ({ ...previous, rememberMe: event.target.checked }))} /> Remember me</label>
        <button className="text-link" type="button" onClick={() => navigate('forgot-password')}>Forgot Password?</button>
      </div>
      <FormNotice>{feedback}</FormNotice>
      {needsVerification && <p className="switch-page">Account created but not verified? <button className="text-link" type="button" disabled={resending || resendCooldown > 0} onClick={async () => {
        setResending(true)
        setFeedback('')
        try {
          await authRequest('/resend-verification', { body: { email: form.email.trim() } })
          onVerificationNeeded(form.email.trim())
        } catch (error) {
          setFeedback(error.message)
          if (error.retryAfterSeconds) setResendCooldown(error.retryAfterSeconds)
        } finally {
          setResending(false)
        }
      }}>{resending ? 'Sending code…' : resendCooldown > 0 ? `Resend in ${Math.floor(resendCooldown / 60)}:${String(resendCooldown % 60).padStart(2, '0')}` : 'Resend verification code'}</button></p>}
      <button className="primary-btn full-btn" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>
    </form>
    <p className="switch-page">Don&apos;t have an account? <button className="text-link" onClick={() => navigate('register')}>Register</button></p>
  </AuthLayout>
}
