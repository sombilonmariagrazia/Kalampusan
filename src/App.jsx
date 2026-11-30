import { useEffect, useRef, useState } from 'react'
import LoadingPage from './pages/LoadingPage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import AuthFlowPage from './pages/AuthFlowPage'
import AdminDashboard from './pages/AdminDashboard'
import OperatorDashboard from './pages/OperatorDashboard'
import UserDashboard from './pages/UserDashboard'
import { authRequest, clearAccessToken, readAuthResponse } from './services/authApi'
import './styles/App.css'

export default function App() {
  const [page, setPage] = useState('loading')
  const [leaving, setLeaving] = useState(false)
  const [email, setEmail] = useState('')
  const [resetCode, setResetCode] = useState('')
  const [user, setUser] = useState(null)
  const [previewRole, setPreviewRole] = useState(null)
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
      setPage(current => current === 'loading' ? current : 'account')
    }).catch(() => clearAccessToken())

    const beginFade = window.setTimeout(() => setLeaving(true), 2000)
    const startupTimer = window.setTimeout(() => {
      setPage(current => current === 'loading' ? (userRef.current ? 'account' : 'welcome') : current)
      setLeaving(false)
    }, 2300)
    return () => {
      cancelled = true
      window.clearTimeout(beginFade)
      window.clearTimeout(startupTimer)
      window.clearTimeout(transitionTimer.current)
    }
  }, [])

  const finishRegister = accountEmail => {
    setEmail(accountEmail)
    setResetCode('')
    navigate('verify-email')
  }

  const finishLogin = response => {
    userRef.current = response.user
    setUser(response.user)
    navigate('account')
  }

  const openRolePreview = role => {
    setPreviewRole(role)
    navigate('preview')
  }

  const closeRolePreview = () => {
    setPreviewRole(null)
    navigate('welcome')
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
  else if (page === 'login') content = <LoginPage navigate={navigate} onSuccess={finishLogin} />
  else if (page === 'register') content = <RegisterPage navigate={navigate} onRegistered={finishRegister} />
  else if (page === 'preview' && previewRole === 'Admin') content = <AdminDashboard user={{ fullName: 'Admin Preview', role: 'Admin' }} onLogout={closeRolePreview} preview />
  else if (page === 'preview' && previewRole === 'Operator') content = <OperatorDashboard user={{ fullName: 'Operator Preview', role: 'Operator' }} onLogout={closeRolePreview} preview />
  else if (page === 'preview' && previewRole === 'User') content = <UserDashboard user={{ fullName: 'Campus User Preview', role: 'Member', accountType: 'Student', organizationRole: 'Leader', organizationName: 'COTE Organization (sample)', organizations: [{ organizationName: 'COTE Organization (sample)', role: 'Leader', status: 'Active', adviserApproved: true }] }} onLogout={closeRolePreview} preview />
  else if (page === 'account' && user?.role === 'Admin') content = <AdminDashboard user={user} onLogout={logout} />
  else if (page === 'account' && user?.role === 'Operator') content = <OperatorDashboard user={user} onLogout={logout} />
  else if (page === 'account' && user) content = <UserDashboard user={user} onLogout={logout} onUserUpdate={updated => setUser(current => ({ ...current, ...updated }))} />
  else if (page === 'account') content = <LoginPage navigate={navigate} onSuccess={finishLogin} />
  else if (page === 'welcome') content = <LandingPage navigate={navigate} onPreview={openRolePreview} />
  else content = <AuthFlowPage page={page} email={email} resetCode={resetCode} setEmail={setEmail} setResetCode={setResetCode} navigate={navigate} />

  return <div key={page} className={`page-stage ${leaving ? 'page-leaving' : ''}`}>{content}</div>
}
