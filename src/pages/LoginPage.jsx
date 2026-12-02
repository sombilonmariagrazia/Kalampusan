import { useState } from 'react'
import AuthLayout from '../components/AuthLayout'
import { FormNotice, PasswordField, TextField } from '../components/AuthFields'
import { authRequest, fetchCurrentUser, setAccessToken } from '../services/authApi'
import '../styles/AuthPages.css'

export default function LoginPage({ navigate, onSuccess }) {
  const [form, setForm] = useState({ email: '', password: '', rememberMe: false })
  const [feedback, setFeedback] = useState('')
  const [busy, setBusy] = useState(false)
  const update = event => setForm(previous => ({ ...previous, [event.target.name]: event.target.value }))

  const submit = async event => {
    event.preventDefault()
    setFeedback('')
    setBusy(true)
    try {
      const data = await authRequest('/login', { body: form })
      setAccessToken(data.accessToken)
      onSuccess(await fetchCurrentUser())
    } catch (error) {
      setFeedback(error.message)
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
      <button className="primary-btn full-btn" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Login'}</button>
    </form>
    <p className="switch-page">Don&apos;t have an account? <button className="text-link" onClick={() => navigate('register')}>Register</button></p>
  </AuthLayout>
}
