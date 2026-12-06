import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import '../../styles/OperatorEquipmentPage.css'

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

export default function OperatorEquipmentPage({ preview = false, searchQuery = '' }) {
  const [data, setData] = useState(() => preview ? { inventory: previewInventory, requests: [] } : { inventory: [], requests: [] })
  const [loading, setLoading] = useState(!preview)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('All requests')
  const [fulfillment, setFulfillment] = useState({})
  const [savingRequestId, setSavingRequestId] = useState(null)

  const load = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setError('')
    try {
      const result = await apiRequest('/operator/operations/equipment')
      const requests = result?.requests || []
      setData({ inventory: result?.inventory || [], requests })
      setFulfillment(Object.fromEntries(requests.map(item => [item.requestDetailId, {
        quantityApproved: item.quantityApproved ?? item.quantityRequested,
        quantityIssued: item.quantityIssued || 0,
        quantityReturned: item.quantityReturned || 0,
        returnCondition: item.returnCondition || '',
        remarks: item.remarks || '',
      }])))
    } catch (problem) {
      setError(problem.message || 'Could not load equipment information.')
    } finally {
      setLoading(false)
    }
  }, [preview])
  useEffect(() => { load() }, [load])

  const saveFulfillment = async requestId => {
    const items = data.requests.filter(item => item.requestId === requestId)
    if (!items.length || savingRequestId) return
    setSavingRequestId(requestId); setError('')
    try {
      await apiRequest(`/operator/operations/equipment/requests/${requestId}`, { method: 'PUT', body: { details: items.map(item => ({ requestDetailId: item.requestDetailId, ...fulfillment[item.requestDetailId], quantityApproved: Number(fulfillment[item.requestDetailId]?.quantityApproved || 0), quantityIssued: Number(fulfillment[item.requestDetailId]?.quantityIssued || 0), quantityReturned: Number(fulfillment[item.requestDetailId]?.quantityReturned || 0) })) } })
      await load()
    } catch (problem) { setError(problem.message || 'Could not save equipment fulfillment.') }
    finally { setSavingRequestId(null) }
  }

  const canFulfill = item => ['Confirmed', 'Ready'].includes(item.bookingStatus)
    || (item.bookingStatus === 'Completed' && Number(item.quantityIssued || 0) > Number(item.quantityReturned || 0))
  const needsIssue = item => canFulfill(item)
    && Number(item.quantityIssued || 0) < Number(item.quantityApproved ?? item.quantityRequested)
  const needsReturn = item => Number(item.quantityIssued || 0) > Number(item.quantityReturned || 0)
  const searchTerm = searchQuery.trim().toLocaleLowerCase()
  const inventory = data.inventory.filter(item => `${item.equipmentName} ${item.description || ''} ${item.condition || ''} ${item.equipmentStatus}`.toLocaleLowerCase().includes(searchTerm))
  const requests = data.requests.filter(item => `${item.bookingTitle} ${item.equipmentName} ${item.requestStatus || ''} ${item.bookingStatus} BK-${String(item.bookingId).padStart(5, '0')}`.toLocaleLowerCase().includes(searchTerm)).filter(item => tab === 'All requests'
    || (tab === 'Ready to issue' && needsIssue(item))
    || (tab === 'Needs return' && needsReturn(item)))
  const fulfillmentRequests = requests.filter(canFulfill)
  return <div className="operator-bookings-page">
    <header className="workspace-page-heading"><div><p className="workspace-eyebrow">OPERATIONS</p><h1>Equipment</h1><p>Check inventory and requested equipment while preparing facility feasibility notes.</p></div><button className="workspace-secondary-button" type="button" onClick={load} disabled={preview || loading}><Icon name="fa-arrows-rotate" /> Refresh</button></header>
    {preview && <div className="workspace-preview-notice"><Icon name="fa-flask" /><span><strong>Preview data</strong> — example inventory only.</span></div>}
    {error && <p className="operator-booking-notice" role="alert">{error}</p>}
    {loading ? <section className="workspace-panel workspace-empty"><span className="workspace-spinner" />Loading equipment…</section> : <>
      <section className="workspace-panel operator-equipment-panel"><div className="workspace-panel-heading"><div><h2>Inventory <span className="workspace-count">{data.inventory.length}</span></h2><p>Live inventory records available to operations</p></div></div>
        {inventory.length ? <div className="operator-booking-table-scroll operator-equipment-table-scroll" role="region" aria-label="Equipment inventory" tabIndex={0}><table className="workspace-table operator-booking-table operator-equipment-inventory-table"><thead><tr><th>EQUIPMENT</th><th>QUANTITY</th><th>CONDITION</th><th>STATUS</th></tr></thead><tbody>{inventory.map(item => <tr key={item.equipmentId}><td><strong className="operator-equipment-name">{item.equipmentName}</strong>{item.description && <small className="operator-equipment-description">{item.description}</small>}</td><td>{item.totalQuantity}</td><td>{item.condition || 'Not recorded'}</td><td><span className={`workspace-status status-${tone(item.equipmentStatus)}`}><i />{item.equipmentStatus}</span></td></tr>)}</tbody></table></div> : <div className="workspace-empty compact-empty"><strong>{searchTerm ? 'No matching inventory items' : 'No inventory records'}</strong><span>{searchTerm ? 'Try an equipment name or condition.' : 'Equipment records will appear when added to the campus inventory.'}</span></div>}
      </section>
      <section className="workspace-panel operator-equipment-panel"><div className="workspace-panel-heading"><div><h2>Booking equipment requests <span className="workspace-count">{data.requests.length}</span></h2><p>Requested, approved, issued, and returned quantities where recorded</p></div></div>
        <div className="operator-booking-filters" aria-label="Filter equipment requests">{['All requests', 'Ready to issue', 'Needs return'].map(option => <button key={option} type="button" className={tab === option ? 'is-active' : ''} onClick={() => setTab(option)}>{option}</button>)}</div>
        {requests.length ? <div className="operator-booking-table-scroll operator-equipment-table-scroll" role="region" aria-label="Booking equipment requests" tabIndex={0}><table className="workspace-table operator-booking-table operator-equipment-requests-table"><thead><tr><th>BOOKING</th><th>DATE</th><th>EQUIPMENT</th><th>REQUESTED</th><th>APPROVED / ISSUED / RETURNED</th><th>REQUEST STATUS</th></tr></thead><tbody>{requests.map((item, index) => <tr key={`${item.requestId}-${item.equipmentName}-${index}`}><td><strong className="operator-equipment-name">{item.bookingTitle}</strong><small className="operator-equipment-description">{item.bookingStatus}</small></td><td>{dateLabel(item.date)}</td><td>{item.equipmentName}</td><td>{item.quantityRequested}</td><td>{item.quantityApproved ?? '—'} / {item.quantityIssued} / {item.quantityReturned}</td><td>{item.requestStatus || 'Pending'}</td></tr>)}</tbody></table></div> : <div className="workspace-empty compact-empty"><strong>No equipment requests in this view</strong><span>Booking equipment requests will appear here when submitted.</span></div>}
      </section>
      {fulfillmentRequests.length > 0 && <section className="workspace-panel operator-equipment-panel"><div className="workspace-panel-heading"><div><h2>Equipment issue and return log</h2><p>Record quantities after confirmation, returns, and any damage for Admin review.</p></div></div><div className="operator-equipment-fulfillment-list">{fulfillmentRequests.map(item => { const values = fulfillment[item.requestDetailId] || {}; return <article key={`fulfillment-${item.requestDetailId}`} className="operator-equipment-fulfillment-row"><div><strong>{item.bookingTitle} · {item.equipmentName}</strong><small>Requested {item.quantityRequested} · {item.bookingStatus}</small><div className="user-form-two-col"><label>Approved<input type="number" min="0" max={item.quantityRequested} value={values.quantityApproved ?? 0} onChange={event => setFulfillment(current => ({ ...current, [item.requestDetailId]: { ...current[item.requestDetailId], quantityApproved: event.target.value } }))} /></label><label>Issued<input type="number" min="0" max={item.quantityRequested} value={values.quantityIssued ?? 0} onChange={event => setFulfillment(current => ({ ...current, [item.requestDetailId]: { ...current[item.requestDetailId], quantityIssued: event.target.value } }))} /></label><label>Returned<input type="number" min="0" max={item.quantityRequested} value={values.quantityReturned ?? 0} onChange={event => setFulfillment(current => ({ ...current, [item.requestDetailId]: { ...current[item.requestDetailId], quantityReturned: event.target.value } }))} /></label><label>Return condition<select value={values.returnCondition || ''} onChange={event => setFulfillment(current => ({ ...current, [item.requestDetailId]: { ...current[item.requestDetailId], returnCondition: event.target.value } }))}><option value="">Not returned</option><option>Good</option><option>Damaged</option><option>Missing</option></select></label><label>Return notes<input value={values.remarks || ''} maxLength={500} onChange={event => setFulfillment(current => ({ ...current, [item.requestDetailId]: { ...current[item.requestDetailId], remarks: event.target.value } }))} placeholder="Damage or return details" /></label><button type="button" className="workspace-secondary-button" disabled={savingRequestId === item.requestId} onClick={() => saveFulfillment(item.requestId)}>{savingRequestId === item.requestId ? 'Saving…' : 'Save equipment update'}</button></div></div></article>})}</div></section>}
      <p className="calendar-role-note">Operators record equipment issue and return condition. Damage or missing-item notes are sent to Admin for review.</p>
    </>}
  </div>
}
