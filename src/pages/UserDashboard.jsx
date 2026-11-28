import OperationsWorkspace from './OperationsWorkspace'

export default function UserDashboard({ user, onLogout, preview = false }) {
  return <OperationsWorkspace role="User" user={user} onLogout={onLogout} preview={preview} />
}
