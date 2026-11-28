import OperationsWorkspace from './OperationsWorkspace'

export default function AdminDashboard({ user, onLogout, preview = false }) {
  return <OperationsWorkspace role="Admin" user={user} onLogout={onLogout} preview={preview} />
}
