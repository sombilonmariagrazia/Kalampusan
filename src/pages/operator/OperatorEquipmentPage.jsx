import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

function Icon({ name }) { return <i className={`fa-solid ${name}`} aria-hidden="true" /> }
function tone(status = '') {
  const value = status.toLowerCase()
  if (value.includes('available') || value.includes('active') || value.includes('approved')) return 'success'
  if (value.includes('pending') || value.includes('submitted') || value.includes('review')) return 'warning'
  if (value.includes('unavailable') || value.includes('inactive') || value.includes('rejected')) return 'danger'
  return 'neutral'
}
function dateLabel(value) {
  if (!value) return '—'
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

const previewInventory = [
  { equipmentId: 'preview-volleyball', equipmentName: 'Volleyball', description: 'Indoor court equipment', totalQuantity: 12, condition: 'Good', equipmentStatus: 'Available' },
  { equipmentId: 'preview-scoreboard', equipmentName: 'Portable scoreboard', description: 'Event equipment', totalQuantity: 1, condition: 'Good', equipmentStatus: 'Available' },
]

export default function OperatorEquipmentPage({ preview = false }) {
  const [data, setData] = useState(() => preview ? { inventory: previewInventory, requests: [] } : { inventory: [], requests: [] })
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('All requests')

  const load = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setError('')
    try {
      const result = await apiRequest('/operator/operations/equipment')
      setData({ inventory: result?.inventory || [], requests: result?.requests || [] })
    } catch (problem) {
      setError(problem.message || 'Could not load equipment information.')
    } finally {
      setLoading(false)
    }
  }, [preview])
  useEffect(() => { load() }, [load])

  const requests = data.requests.filter(item => tab === 'All requests' || (tab === 'Awaiting decision' ? ['Submitted', 'UnderReview', 'NeedsCorrection'].includes(item.bookingStatus) : item.bookingStatus === tab))
  return <div className="operator-bookings-page">
    <header className="workspace-page-heading"><div><p className="workspace-eyebrow">OPERATIONS</p><h1>Equipment</h1><p>Check inventory and requested equipment while preparing facility feasibility notes.</p></div><button className="workspace-secondary-button" type="button" onClick={load} disabled={preview || loading}><Icon name="fa-arrows-rotate" /> Refresh</button></header>
    {preview && <div className="workspace-preview-notice"><Icon name="fa-flask" /><span><strong>Preview data</strong> — example inventory only.</span></div>}
    {error && <p className="operator-booking-notice" role="alert">{error}</p>}
    {loading ? <section className="workspace-panel workspace-empty"><span className="workspace-spinner" />Loading equipment…</section> : <>
      <section className="workspace-panel operator-equipment-panel"><div className="workspace-panel-heading"><div><h2>Inventory <span className="workspace-count">{data.inventory.length}</span></h2><p>Live inventory records available to operations</p></div></div>
        {data.inventory.length ? <div className="operator-booking-table-scroll"><table className="workspace-table operator-booking-table operator-equipment-inventory-table"><thead><tr><th>EQUIPMENT</th><th>QUANTITY</th><th>CONDITION</th><th>STATUS</th></tr></thead><tbody>{data.inventory.map(item => <tr key={item.equipmentId}><td><strong className="operator-equipment-name">{item.equipmentName}</strong>{item.description && <small className="operator-equipment-description">{item.description}</small>}</td><td>{item.totalQuantity}</td><td>{item.condition || 'Not recorded'}</td><td><span className={`workspace-status status-${tone(item.equipmentStatus)}`}><i />{item.equipmentStatus}</span></td></tr>)}</tbody></table></div> : <div className="workspace-empty compact-empty"><strong>No inventory records</strong><span>Equipment records will appear when added to the campus inventory.</span></div>}
      </section>
      <section className="workspace-panel operator-equipment-panel"><div className="workspace-panel-heading"><div><h2>Booking equipment requests <span className="workspace-count">{data.requests.length}</span></h2><p>Requested, approved, issued, and returned quantities where recorded</p></div></div>
        <div className="operator-booking-filters" aria-label="Filter equipment requests">{['All requests', 'Awaiting decision', 'Approved'].map(option => <button key={option} type="button" className={tab === option ? 'is-active' : ''} onClick={() => setTab(option)}>{option}</button>)}</div>
        {requests.length ? <div className="operator-booking-table-scroll"><table className="workspace-table operator-booking-table operator-equipment-requests-table"><thead><tr><th>BOOKING</th><th>DATE</th><th>EQUIPMENT</th><th>REQUESTED</th><th>APPROVED / ISSUED / RETURNED</th></tr></thead><tbody>{requests.map((item, index) => <tr key={`${item.requestId}-${item.equipmentName}-${index}`}><td><strong className="operator-equipment-name">{item.bookingTitle}</strong><small className="operator-equipment-description">{item.bookingStatus}</small></td><td>{dateLabel(item.date)}</td><td>{item.equipmentName}</td><td>{item.quantityRequested}</td><td>{item.quantityApproved ?? '—'} / {item.quantityIssued} / {item.quantityReturned}</td></tr>)}</tbody></table></div> : <div className="workspace-empty compact-empty"><strong>No equipment requests in this view</strong><span>Booking equipment requests will appear here when submitted.</span></div>}
      </section>
      <p className="calendar-role-note">This view is read-only. Equipment approval, issuing, return condition, and Admin verification actions are not implemented yet.</p>
    </>}
  </div>
}
