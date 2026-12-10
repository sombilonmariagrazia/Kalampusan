import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import RefreshIconButton from '../../components/RefreshIconButton'
import '../../styles/OperatorEquipmentPage.css'

function Icon({ name }) { return <i className={`fa-solid ${name}`} aria-hidden="true" /> }
function tone(status = '') {
  const value = status.toLowerCase()
  if (value.includes('unavailable') || value.includes('inactive') || value.includes('rejected') || value.includes('cancelled') || value.includes('canceled') || value.includes('expired')) return 'danger'
  if (value.includes('awaiting') || value.includes('pending') || value.includes('submitted') || value.includes('review')) return 'warning'
  if (value.includes('available') || value.includes('active') || value.includes('approved') || value.includes('confirmed') || value === 'ready') return 'success'
  return 'neutral'
}
function statusLabel(status = '') {
  if (status.toLowerCase() === 'awaitingdeposit') return 'Awaiting'
  return status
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
  const [editingFulfillment, setEditingFulfillment] = useState(null)
  const [editingInventory, setEditingInventory] = useState(null)
  const [addEquipmentOpen, setAddEquipmentOpen] = useState(false)
  const [savingEquipment, setSavingEquipment] = useState(false)
  const [newEquipment, setNewEquipment] = useState({ equipmentName: 'LED Wall/Screen', description: '', totalQuantity: '1', condition: 'Good', equipmentStatus: 'Active' })
  const fulfillmentSnapshot = useRef(null)
  const updateButtonRef = useRef(null)
  const modalCloseButtonRef = useRef(null)
  const addEquipmentOpenRef = useRef(addEquipmentOpen)
  const savingEquipmentRef = useRef(savingEquipment)
  addEquipmentOpenRef.current = addEquipmentOpen
  savingEquipmentRef.current = savingEquipment
  const modalOpen = Boolean(editingFulfillment || editingInventory || addEquipmentOpen)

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
        damageChargeAmount: item.damageChargeAmount ?? 0,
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
      await apiRequest(`/operator/operations/equipment/requests/${requestId}`, { method: 'PUT', body: { details: items.map(item => ({ requestDetailId: item.requestDetailId, ...fulfillment[item.requestDetailId], quantityApproved: Number(fulfillment[item.requestDetailId]?.quantityApproved || 0), quantityIssued: Number(fulfillment[item.requestDetailId]?.quantityIssued || 0), quantityReturned: Number(fulfillment[item.requestDetailId]?.quantityReturned || 0), damageChargeAmount: Number(fulfillment[item.requestDetailId]?.damageChargeAmount || 0) })) } })
      await load()
      return true
    } catch (problem) { setError(problem.message || 'Could not save equipment fulfillment.') }
    finally { setSavingRequestId(null) }
    return false
  }

  const closeFulfillmentEditor = discard => {
    if (discard && fulfillmentSnapshot.current) setFulfillment(fulfillmentSnapshot.current)
    fulfillmentSnapshot.current = null
    setEditingFulfillment(null)
  }

  useEffect(() => {
    if (modalOpen || updateButtonRef.current === null) return undefined
    const openerTarget = updateButtonRef.current
    const frame = window.requestAnimationFrame(() => {
      const selector = openerTarget.type === 'add'
        ? '.operator-equipment-add-open'
        : openerTarget.type === 'inventory-update'
          ? '.operator-equipment-inventory-update'
          : openerTarget.type === 'group-update'
            ? '.operator-equipment-group-update'
            : '.operator-equipment-fulfillment-update'
      const opener = [...document.querySelectorAll(selector)]
        .find(button => openerTarget.type === 'add'
          || (openerTarget.type === 'inventory-update' ? button.dataset.equipmentId === openerTarget.equipmentId
            : openerTarget.type === 'group-update' ? button.dataset.requestId === openerTarget.requestId
              : button.dataset.requestDetailId === openerTarget.requestDetailId))
      opener?.focus()
      updateButtonRef.current = null
    })
    return () => window.cancelAnimationFrame(frame)
  }, [modalOpen])

  useEffect(() => {
    if (!modalOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    modalCloseButtonRef.current?.focus()
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (addEquipmentOpenRef.current) {
          if (!savingEquipmentRef.current) setAddEquipmentOpen(false)
        } else if (editingInventory) {
          if (!savingEquipmentRef.current) setEditingInventory(null)
        } else closeFulfillmentEditor(true)
        return
      }
      if (event.key !== 'Tab') return
      const dialog = modalCloseButtonRef.current?.closest('[role="dialog"]')
      const focusable = dialog?.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (!dialog.contains(document.activeElement)) { event.preventDefault(); (event.shiftKey ? last : first).focus() }
      else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [modalOpen])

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
  const requestGroups = [...requests.reduce((groups, item) => {
    const key = item.requestId ?? item.bookingId
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(item)
    return groups
  }, new Map()).entries()]
  const openFulfillmentEditor = (items, event) => {
    const item = items[0]
    fulfillmentSnapshot.current = fulfillment
    updateButtonRef.current = { type: 'group-update', requestId: String(item.requestId) }
    event.currentTarget.focus()
    setEditingFulfillment({ ...item, items })
  }
  const openAddEquipment = event => {
    updateButtonRef.current = { type: 'add' }
    event.currentTarget.focus()
    setNewEquipment({ equipmentName: 'LED Wall/Screen', description: '', totalQuantity: '1', condition: 'Good', equipmentStatus: 'Active' })
    setEditingInventory(null)
    setError('')
    setAddEquipmentOpen(true)
  }
  const openInventoryEditor = (item, event) => {
    updateButtonRef.current = { type: 'inventory-update', equipmentId: String(item.equipmentId) }
    event.currentTarget.focus()
    setNewEquipment({ equipmentName: item.equipmentName, description: item.description || '', totalQuantity: String(item.totalQuantity), condition: item.condition || '', equipmentStatus: item.equipmentStatus })
    setEditingInventory(item)
    setAddEquipmentOpen(false)
    setError('')
  }
  const saveEquipment = async event => {
    event.preventDefault()
    if (savingEquipment) return
    setSavingEquipment(true)
    setError('')
    try {
      await apiRequest(editingInventory
        ? `/operator/operations/equipment/${editingInventory.equipmentId}`
        : '/operator/operations/equipment', {
        method: editingInventory ? 'PUT' : 'POST',
        body: { ...newEquipment, totalQuantity: Number(newEquipment.totalQuantity) },
      })
      await load()
      setAddEquipmentOpen(false)
      setEditingInventory(null)
    } catch (problem) {
      setError(problem.message || `Could not ${editingInventory ? 'update' : 'add'} equipment.`)
    } finally {
      setSavingEquipment(false)
    }
  }
  const saveEditedFulfillment = async () => {
    if (!editingFulfillment) return
    const saved = await saveFulfillment(editingFulfillment.requestId)
    if (saved) closeFulfillmentEditor(false)
  }
  return <div className="operator-bookings-page operator-equipment-page">
    <header className="operator-equipment-page-intro"><p>Review campus inventory, booking requests, and equipment returns.</p><RefreshIconButton label="Refresh equipment" onClick={load} disabled={preview || loading} /></header>
    {preview && <div className="workspace-preview-notice"><Icon name="fa-flask" /><span><strong>Preview data</strong> — example inventory only.</span></div>}
    {error && !modalOpen && <p className="operator-booking-notice" role="alert">{error}</p>}
    {loading ? <section className="workspace-panel workspace-empty"><span className="workspace-spinner" />Loading equipment…</section> : <>
      <section className="workspace-panel operator-equipment-panel"><div className="workspace-panel-heading"><div><h2>Inventory <span className="workspace-count">{data.inventory.length}</span></h2><p>Live inventory records available to operations</p></div>{!preview && <button type="button" className="workspace-primary-button operator-equipment-add-open" onClick={openAddEquipment} disabled={loading}>Add equipment</button>}</div>
        {inventory.length ? <div className="operator-booking-table-scroll operator-equipment-table-scroll" role="region" aria-label="Equipment inventory" tabIndex={0}><table className="workspace-table operator-booking-table operator-equipment-inventory-table"><thead><tr><th>EQUIPMENT</th><th>QUANTITY</th><th>CONDITION</th><th>STATUS</th>{!preview && <th>ACTIONS</th>}</tr></thead><tbody>{inventory.map(item => <tr key={item.equipmentId}><td><strong className="operator-equipment-name">{item.equipmentName}</strong>{item.description && <small className="operator-equipment-description">{item.description}</small>}</td><td>{item.totalQuantity}</td><td>{item.condition || 'Not recorded'}</td><td><span className={`workspace-status status-${tone(item.equipmentStatus)}`}><i />{item.equipmentStatus}</span></td>{!preview && <td><button type="button" className="workspace-secondary-button operator-equipment-inventory-update" data-equipment-id={item.equipmentId} onClick={event => openInventoryEditor(item, event)}>Update</button></td>}</tr>)}</tbody></table></div> : <div className="workspace-empty compact-empty"><strong>{searchTerm ? 'No matching inventory items' : 'No inventory records'}</strong><span>{searchTerm ? 'Try an equipment name or condition.' : 'Equipment records will appear when added to the campus inventory.'}</span></div>}
      </section>
      <section className="workspace-panel operator-equipment-panel"><div className="workspace-panel-heading"><div><h2>Booking equipment requests <span className="workspace-count">{data.requests.length}</span></h2><p>Requested, approved, issued, and returned quantities where recorded</p></div></div>
        <div className="operator-booking-filters" aria-label="Filter equipment requests">{['All requests', 'Ready to issue', 'Needs return'].map(option => <button key={option} type="button" className={tab === option ? 'is-active' : ''} onClick={() => setTab(option)}>{option}</button>)}</div>
        {requests.length ? <div className="operator-equipment-request-groups" aria-label="Booking equipment requests">{requestGroups.map(([requestId, items]) => {
          const first = items[0]
          return <div key={`equipment-request-group-${requestId}`} className="operator-equipment-request-card">
            <details className="operator-equipment-request-group">
              <summary className="operator-equipment-request-group-heading">
                <strong>{first.bookingTitle}</strong>
                <span className={`workspace-status status-${tone(first.bookingStatus)}`}><i />{statusLabel(first.bookingStatus)}</span>
                <small>{items.length} {items.length === 1 ? 'item' : 'items'}</small>
                <Icon name="fa-chevron-down" />
              </summary>
              <div className="operator-booking-table-scroll operator-equipment-table-scroll" role="region" aria-label={`${first.bookingTitle} equipment request items`} tabIndex={0}>
                <table className="workspace-table operator-booking-table operator-equipment-requests-table"><thead><tr><th>DATE</th><th>EQUIPMENT</th><th>REQUESTED</th><th>APPROVED / ISSUED / RETURNED</th><th>REQUEST STATUS</th></tr></thead><tbody>{items.map(item => {
                  const requestStatus = item.requestStatus || 'Pending'
                  const requestTone = tone(requestStatus)
                  return <tr key={`${item.requestId}-${item.equipmentName}-${item.requestDetailId}`}><td>{dateLabel(item.date)}</td><td>{item.equipmentName}</td><td>{item.quantityRequested}</td><td>{item.quantityApproved ?? '—'} / {item.quantityIssued} / {item.quantityReturned}</td><td><span className={`workspace-status status-${requestTone}`}><i />{statusLabel(requestStatus)}</span></td></tr>
                })}</tbody></table>
              </div>
            </details>
            {!preview && items.some(canFulfill) && <button type="button" className="workspace-secondary-button operator-equipment-group-update" data-request-id={requestId} onClick={event => openFulfillmentEditor(data.requests.filter(item => item.requestId === first.requestId), event)}>Update</button>}
          </div>
        })}</div> : <div className="workspace-empty compact-empty"><strong>No equipment requests in this view</strong><span>Booking equipment requests will appear here when submitted.</span></div>}
      </section>
      <p className="calendar-role-note">Record return condition. CTU-affiliated bookings are not charged for damage. For outsider bookings, enter the assessed repair or replacement cost for damaged or missing equipment.</p>
    </>}
    {editingFulfillment && <div className="operator-equipment-fulfillment-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeFulfillmentEditor(true) }}>
      <section className="operator-equipment-fulfillment-modal" role="dialog" aria-modal="true" aria-labelledby="operator-equipment-fulfillment-modal-title">
        <header className="operator-equipment-fulfillment-modal-header">
          <div><h2 id="operator-equipment-fulfillment-modal-title">{editingFulfillment.bookingTitle}</h2><p>{editingFulfillment.items.length} {editingFulfillment.items.length === 1 ? 'equipment item' : 'equipment items'} · {editingFulfillment.bookingStatus}</p></div>
          <button ref={modalCloseButtonRef} type="button" className="operator-equipment-fulfillment-modal-close" aria-label="Close" onClick={() => closeFulfillmentEditor(true)}>×</button>
        </header>
        {error && <p className="operator-booking-notice" role="alert">{error}</p>}
        <div className="operator-equipment-fulfillment-modal-fields">
          <nav className="operator-equipment-item-nav" aria-label="Jump to equipment item">
            <span>Jump to item</span>
            {editingFulfillment.items.map((item, index) => <button key={`equipment-jump-${item.requestDetailId}`} type="button" title={item.equipmentName} onClick={() => document.getElementById(`operator-equipment-item-${item.requestDetailId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><b>{index + 1}</b><span>{item.equipmentName}</span></button>)}
          </nav>
          {editingFulfillment.items.map(item => {
            const values = fulfillment[item.requestDetailId] || {}
            const isAirConditioningItem = /air.?condition/i.test(item.equipmentName)
            const updateValue = (key, value) => setFulfillment(current => ({ ...current, [item.requestDetailId]: { ...current[item.requestDetailId], [key]: value } }))
            return <section id={`operator-equipment-item-${item.requestDetailId}`} key={`fulfillment-fields-${item.requestDetailId}`} className="operator-equipment-fulfillment-item-fields">
              <header><strong>{item.equipmentName}</strong><small>Requested <b>{item.quantityRequested}</b></small></header>
              <div className="operator-equipment-fulfillment-item-grid">
                <label>Approved<input type="number" min="0" max={item.quantityRequested} value={values.quantityApproved ?? 0} onChange={event => updateValue('quantityApproved', event.target.value)} /></label>
                <label>Issued<input type="number" min="0" max={item.quantityRequested} value={values.quantityIssued ?? 0} onChange={event => updateValue('quantityIssued', event.target.value)} /></label>
                <label>Returned<input type="number" min="0" max={item.quantityRequested} value={values.quantityReturned ?? 0} onChange={event => updateValue('quantityReturned', event.target.value)} /></label>
                <label>Return condition<select value={values.returnCondition || ''} onChange={event => updateValue('returnCondition', event.target.value)}><option value="">Not returned</option><option>Good</option><option>Damaged</option><option>Missing</option></select></label>
                <label>Return notes<input value={values.remarks || ''} maxLength={500} onChange={event => updateValue('remarks', event.target.value)} placeholder="Damage or return details" /></label>
                {editingFulfillment.accountType === 'Outsider' && ['Damaged', 'Missing'].includes(values.returnCondition) && <label className="operator-equipment-damage-charge">Assessed repair / replacement cost (₱)<input type="number" min="0" max="1000000" step="0.01" value={values.damageChargeAmount ?? 0} onChange={event => updateValue('damageChargeAmount', event.target.value)} />{isAirConditioningItem && <small>The ₱400/hour rate applies only to reported air-conditioning damage, not use.</small>}</label>}
                {editingFulfillment.accountType !== 'Outsider' && ['Damaged', 'Missing'].includes(values.returnCondition) && <p className="operator-equipment-no-damage-fee">CTU-affiliated booking: record the damage for repair follow-up; no damage fee is charged.</p>}
              </div>
            </section>
          })}
        </div>
        <footer className="operator-equipment-fulfillment-modal-actions">
          <button type="button" className="workspace-primary-button" disabled={savingRequestId !== null} onClick={saveEditedFulfillment}>{savingRequestId === editingFulfillment.requestId ? 'Saving…' : 'Save update'}</button>
          <button type="button" className="workspace-secondary-button" disabled={savingRequestId !== null} onClick={() => closeFulfillmentEditor(true)}>Cancel</button>
        </footer>
      </section>
    </div>}
    {(addEquipmentOpen || editingInventory) && <div className="operator-equipment-fulfillment-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !savingEquipment) { setAddEquipmentOpen(false); setEditingInventory(null) } }}>
      <section className="operator-equipment-fulfillment-modal operator-equipment-add-modal" role="dialog" aria-modal="true" aria-labelledby="operator-equipment-add-title">
        <header className="operator-equipment-fulfillment-modal-header">
          <div><h2 id="operator-equipment-add-title">{editingInventory ? 'Update equipment' : 'Add equipment'}</h2><p>{editingInventory ? 'Update this item in the campus inventory.' : 'Add an item to the campus inventory.'}</p></div>
          <button ref={modalCloseButtonRef} type="button" className="operator-equipment-fulfillment-modal-close" aria-label="Close" disabled={savingEquipment} onClick={() => { setAddEquipmentOpen(false); setEditingInventory(null) }}>×</button>
        </header>
        {error && <p className="operator-booking-notice" role="alert">{error}</p>}
        <form className="operator-equipment-add-form" onSubmit={saveEquipment}>
          <div className="operator-equipment-add-fields">
            <label>Equipment name<input required minLength="1" maxLength="150" value={newEquipment.equipmentName} onChange={event => setNewEquipment(current => ({ ...current, equipmentName: event.target.value }))} /></label>
            <label className="operator-equipment-add-description">Description<input maxLength="1000" value={newEquipment.description} onChange={event => setNewEquipment(current => ({ ...current, description: event.target.value }))} /></label>
            <label>Quantity<input type="number" required min="0" max="2000" value={newEquipment.totalQuantity} onChange={event => setNewEquipment(current => ({ ...current, totalQuantity: event.target.value }))} /></label>
            <label>Condition<input maxLength="100" value={newEquipment.condition} onChange={event => setNewEquipment(current => ({ ...current, condition: event.target.value }))} /></label>
            <label>Status<select value={newEquipment.equipmentStatus} onChange={event => setNewEquipment(current => ({ ...current, equipmentStatus: event.target.value }))}><option>Active</option><option>Inactive</option><option>Unavailable</option></select></label>
          </div>
          <footer className="operator-equipment-fulfillment-modal-actions">
            <button type="submit" className="workspace-primary-button" disabled={savingEquipment}>{savingEquipment ? 'Saving…' : editingInventory ? 'Save changes' : 'Add equipment'}</button>
            <button type="button" className="workspace-secondary-button" disabled={savingEquipment} onClick={() => { setAddEquipmentOpen(false); setEditingInventory(null) }}>Cancel</button>
          </footer>
        </form>
      </section>
    </div>}
  </div>
}
