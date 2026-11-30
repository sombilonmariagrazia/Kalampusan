import UserPortal from './UserPortal'

export default function UserDashboard({ user, onLogout, onUserUpdate, preview = false }) {
  return <UserPortal user={user} onLogout={onLogout} onUserUpdate={onUserUpdate} preview={preview} />
}
