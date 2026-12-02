import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

function Icon({ name }) { return <i className={`fa-solid ${name}`} aria-hidden="true" /> }
function dateLabel(value) {
  if (!value) return 'Date unavailable'
  return new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}
function timeLabel(value) {
  if (!value) return ''
  const [hour, minute] = value.slice(0, 5).split(':').map(Number)
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

const previewFacilities = [{ facilityId: 'preview-facility', facilityName: 'Kalampusan Gymnasium', campusName: 'CTU Argao Campus', buildingOrArea: 'Main Gym', capacity: 500, facilityStatus: 'Active' }]
const previewSlots = [{ scheduleId: 'preview-slot-1', date: '2026-12-08', startTime: '08:00', endTime: '12:00', availabilityStatus: 'Available' }]

export default function OperatorFacilitiesPage({ preview = false }) {
  const [facilities, setFacilities] = useState(() => preview ? previewFacilities : [])
  const [selectedId, setSelectedId] = useState(() => preview ? 'preview-facility' : '')
  const [slots, setSlots] = useState(() => preview ? previewSlots : [])
  const [loading, setLoading] = useState(!preview)
  const [slotsLoading, setSlotsLoading] = useState(false)
  const [error, setError] = useState('')

  const loadFacilities = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setError('')
    try {
      const result = await apiRequest('/operator/operations/facilities')
      const rows = Array.isArray(result) ? result : []
      setFacilities(rows)
      setSelectedId(current => rows.some(row => String(row.facilityId) === String(current)) ? current : String(rows[0]?.facilityId || ''))
    } catch (problem) {
      setError(problem.message || 'Could not load facility information.')
    } finally {
      setLoading(false)
    }
  }, [preview])

  useEffect(() => { loadFacilities() }, [loadFacilities])

  useEffect(() => {
    if (preview || !selectedId) { if (!selectedId) setSlots([]); return undefined }
    let active = true
    setSlotsLoading(true)
    apiRequest(`/operator/operations/facilities/${selectedId}/schedules`)
      .then(result => { if (active) setSlots(Array.isArray(result) ? result : []) })
      .catch(problem => { if (active) { setSlots([]); setError(problem.message || 'Could not load facility slots.') } })
      .finally(() => { if (active) setSlotsLoading(false) })
    return () => { active = false }
  }, [preview, selectedId])

  const selected = facilities.find(facility => String(facility.facilityId) === String(selectedId))
  return <div className="operator-bookings-page">
    <header className="workspace-page-heading"><div><p className="workspace-eyebrow">OPERATIONS</p><h1>Facilities & slots</h1><p>Check facility details and schedule availability. Admins manage facility setup and available slots.</p></div><button className="workspace-secondary-button" type="button" onClick={loadFacilities} disabled={preview || loading}><Icon name="fa-arrows-rotate" /> Refresh</button></header>
    {preview && <div className="workspace-preview-notice"><Icon name="fa-flask" /><span><strong>Preview data</strong> — example facilities and slots only.</span></div>}
    {error && <p className="operator-booking-notice" role="alert">{error}</p>}
    {loading ? <section className="workspace-panel workspace-empty"><span className="workspace-spinner" />Loading facilities…</section> : !facilities.length ? <section className="workspace-panel workspace-empty"><span className="empty-state-icon"><Icon name="fa-building" /></span><strong>No facilities listed</strong><span>Ask an Admin to add facilities and their available slots.</span></section> : <div className="operator-facility-grid">
      <section className="workspace-panel operator-facility-summary"><div className="workspace-panel-heading"><div><h2>Campus facilities</h2><p>{facilities.length} available record{facilities.length === 1 ? '' : 's'}</p></div></div><div className="operator-facility-options">{facilities.map(facility => <button key={facility.facilityId} type="button" className={String(facility.facilityId) === String(selectedId) ? 'is-active' : ''} onClick={() => setSelectedId(String(facility.facilityId))}><span><strong>{facility.facilityName}</strong><small>{facility.campusName} · {facility.buildingOrArea}</small></span><Icon name="fa-chevron-right" /></button>)}</div></section>
      <section className="workspace-panel operator-facility-slots"><div className="workspace-panel-heading"><div><h2>{selected?.facilityName || 'Facility schedule'}</h2><p>{selected?.campusName} · {selected?.buildingOrArea}</p></div><span className={`workspace-status ${selected?.facilityStatus === 'Active' ? 'status-success' : 'status-neutral'}`}><i />{selected?.facilityStatus || 'Status unavailable'}</span></div>
        {selected && <div className="operator-facility-meta"><span><Icon name="fa-users" /> Capacity <strong>{selected.capacity}</strong></span>{selected.description && <p>{selected.description}</p>}</div>}
        {slotsLoading ? <div className="workspace-empty compact-empty"><span className="workspace-spinner" />Loading slots…</div> : slots.length ? <div className="operator-slot-list">{slots.map(slot => <article key={slot.scheduleId}><span><strong>{dateLabel(slot.date)}</strong><small>{timeLabel(slot.startTime)}–{timeLabel(slot.endTime)}</small></span><span className={`workspace-status ${slot.availabilityStatus === 'Available' ? 'status-success' : slot.availabilityStatus === 'Booked' ? 'status-neutral' : 'status-warning'}`}><i />{slot.availabilityStatus}</span></article>)}</div> : <div className="workspace-empty compact-empty"><strong>No slots listed</strong><span>Available facility windows will appear here when set up by an Admin.</span></div>}
      </section>
    </div>}
  </div>
}
