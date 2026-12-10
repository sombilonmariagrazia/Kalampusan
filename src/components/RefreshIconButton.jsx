export default function RefreshIconButton({ onClick, disabled = false, label = 'Refresh' }) {
  return <button
    className="workspace-icon-button refresh-icon-button"
    type="button"
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    title={label}
  >
    <i className="fa-solid fa-arrows-rotate" aria-hidden="true" />
  </button>
}
