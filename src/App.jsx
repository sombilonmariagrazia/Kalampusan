import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import LoadingPage from './pages/LoadingPage'
import { authRequest, clearAccessToken, readAuthResponse } from './services/authApi'
import './styles/App.css'
import './styles/ButtonSystem.css'

const LandingPage = lazy(() => import('./pages/LandingPage'))
const LoginPage = lazy(() => import('./pages/LoginPage'))
const RegisterPage = lazy(() => import('./pages/RegisterPage'))
const AuthFlowPage = lazy(() => import('./pages/AuthFlowPage'))
const AdminDashboard = lazy(() => import('./pages/AdminDashboard'))
const OperatorDashboard = lazy(() => import('./pages/OperatorDashboard'))
const UserDashboard = lazy(() => import('./pages/UserDashboard'))

export default function App() {
  const [page, setPage] = useState('loading')
  const [leaving, setLeaving] = useState(false)
  const [email, setEmail] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [user, setUser] = useState(null)
  const userRef = useRef(null)
  const transitionTimer = useRef(null)

  const navigate = next => {
    if (leaving || page === next) return
    setLeaving(true)
    window.clearTimeout(transitionTimer.current)
    transitionTimer.current = window.setTimeout(() => {
      setPage(next)
      setLeaving(false)
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    }, 250)
  }

  useEffect(() => {
    let cancelled = false
    readAuthResponse().then(response => {
      if (cancelled) return
      userRef.current = response.user
      setUser(response.user)
      setPage('account')
    }).catch(() => {
      if (cancelled) return
      clearAccessToken()
      userRef.current = null
      setUser(null)
      setPage('welcome')
    })
    return () => {
      cancelled = true
      window.clearTimeout(transitionTimer.current)
    }
  }, [])

  useEffect(() => {
    const handleSessionExpired = () => {
      window.clearTimeout(transitionTimer.current)
      clearAccessToken()
      userRef.current = null
      setUser(null)
      setLeaving(false)
      setPage('login')
    }
    window.addEventListener('kalampusan:session-expired', handleSessionExpired)
    return () => window.removeEventListener('kalampusan:session-expired', handleSessionExpired)
  }, [])

  const finishRegister = accountEmail => {
    setEmail(accountEmail)
    setResetCode('')
    navigate('verify-email')
  }

  const finishLogin = response => {
    userRef.current = response
    setUser(response)
    navigate('account')
  }

  const logout = async () => {
    try { await authRequest('/logout') }
    catch { /* Clear local auth state even if the API is unreachable. */ }
    finally {
      clearAccessToken()
      userRef.current = null
      setUser(null)
      navigate('welcome')
    }
  }

  let content
  if (page === 'loading') content = <LoadingPage />
  else if (page === 'login') content = <LoginPage navigate={navigate} onSuccess={finishLogin} onVerificationNeeded={accountEmail => { setEmail(accountEmail); setResetCode(''); navigate('verify-email') }} />
  else if (page === 'register') content = <RegisterPage navigate={navigate} onRegistered={finishRegister} />
  else if (page === 'account' && user?.role === 'Admin') content = <AdminDashboard user={user} onLogout={logout} />
  else if (page === 'account' && user?.role === 'Operator') content = <OperatorDashboard user={user} onLogout={logout} />
  else if (page === 'account' && user) content = <UserDashboard user={user} onLogout={logout} onUserUpdate={updated => setUser(current => ({ ...current, ...updated }))} />
  else if (page === 'account') content = <LoginPage navigate={navigate} onSuccess={finishLogin} onVerificationNeeded={accountEmail => { setEmail(accountEmail); setResetCode(''); navigate('verify-email') }} />
  else if (page === 'welcome') content = <LandingPage navigate={navigate} />
  else content = <AuthFlowPage page={page} email={email} resetCode={resetCode} setEmail={setEmail} setResetCode={setResetCode} navigate={navigate} />

  return <div key={page} className={`page-stage ${leaving ? 'page-leaving' : ''}`}><Suspense fallback={<LoadingPage />}>{content}</Suspense></div>
}
