import OperationsWorkspace from './OperationsWorkspace'

export default function OperatorDashboard({ user, onLogout, preview = false }) {
  return <OperationsWorkspace role="Operator" user={user} onLogout={onLogout} preview={preview} />
}
