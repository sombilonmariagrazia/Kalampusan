import UserPortal from './UserPortal'

export default function UserDashboard({ user, onLogout, preview = false }) {
  return <UserPortal user={user} onLogout={onLogout} preview={preview} />
}
