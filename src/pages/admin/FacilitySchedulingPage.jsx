import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function FacilitySchedulingPage({ embedded = false, initialBlockDate = '', onScheduleChange }) {
  const [facilities, setFacilities] = useState([])
  const [selectedFacilityId, setSelectedFacilityId] = useState('')
  const [hours, setHours] = useState([])
  const [blocks, setBlocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [facilityForm, setFacilityForm] = useState({ facilityName: '', campusName: '', buildingOrArea: '', capacity: '', description: '' })
  const [hoursForm, setHoursForm] = useState({ dayOfWeek: '1', openingTime: '06:00', closingTime: '22:00' })
  const [blockForm, setBlockForm] = useState(() => ({ scheduleDate: initialBlockDate, startTime: '08:00', endTime: '10:00', publicReason: '', publicDescription: '' }))

  useEffect(() => {
    if (initialBlockDate) setBlockForm(current => ({ ...current, scheduleDate: initialBlockDate }))
  }, [initialBlockDate])

  const loadFacilities = useCallback(async () => {
    setLoading(true)
    try {
      const rows = await apiRequest('/operator/facilities')
      const list = Array.isArray(rows) ? rows : []
      setFacilities(list)
      setSelectedFacilityId(current => list.some(item => String(item.facilityId) === String(current)) ? current : String(list[0]?.facilityId || ''))
    } catch (problem) { setError(problem.message || 'Could not load facilities.') }
    finally { setLoading(false) }
  }, [])

  const loadHours = useCallback(async () => {
    if (!selectedFacilityId) return setHours([])
    try {
      const rows = await apiRequest(`/operator/facilities/${selectedFacilityId}/operating-hours`)
      setHours(Array.isArray(rows) ? rows : [])
    } catch (problem) { setError(problem.message || 'Could not load operating hours.') }
  }, [selectedFacilityId])

  const loadBlocks = useCallback(async () => {
    if (!selectedFacilityId) return setBlocks([])
    try {
      const rows = await apiRequest(`/operator/facilities/${selectedFacilityId}/blocks`)
      setBlocks(Array.isArray(rows) ? rows : [])
    } catch (problem) { setError(problem.message || 'Could not load calendar blocks.') }
  }, [selectedFacilityId])

  useEffect(() => { loadFacilities() }, [loadFacilities])
  useEffect(() => { loadHours() }, [loadHours])
  useEffect(() => { loadBlocks() }, [loadBlocks])

  const addFacility = async event => {
    event.preventDefault()
    if (saving) return
    setSaving(true); setError(''); setNotice('')
    try {
      const created = await apiRequest('/operator/facilities', { method: 'POST', body: { ...facilityForm, capacity: Number(facilityForm.capacity) } })
      setFacilityForm({ facilityName: '', campusName: '', buildingOrArea: '', capacity: '', description: '' })
      await loadFacilities()
      setSelectedFacilityId(String(created.facilityId))
      onScheduleChange?.()
      setNotice('Facility added. Set its weekly operating hours before accepting bookings.')
    } catch (problem) { setError(problem.message || 'Could not add the facility.') }
    finally { setSaving(false) }
  }

  const addHours = async event => {
    event.preventDefault()
    if (saving || !selectedFacilityId) return
    setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest(`/operator/facilities/${selectedFacilityId}/operating-hours`, { method: 'POST', body: { ...hoursForm, dayOfWeek: Number(hoursForm.dayOfWeek), isActive: true } })
      await loadHours()
      setNotice(`${days[Number(hoursForm.dayOfWeek)]} operating hours saved.`)
    } catch (problem) { setError(problem.message || 'Could not save the operating hours.') }
    finally { setSaving(false) }
  }

  const removeHours = async row => {
    if (saving) return
    setSaving(true); setError('')
    try {
      await apiRequest(`/operator/facilities/${selectedFacilityId}/operating-hours/${row.operatingHoursId}`, { method: 'DELETE' })
      await loadHours()
      setNotice('Operating hours removed.')
    } catch (problem) { setError(problem.message || 'Could not remove those hours.') }
    finally { setSaving(false) }
  }

  const addBlock = async event => {
    event.preventDefault()
    if (saving || !selectedFacilityId) return
    setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest(`/operator/facilities/${selectedFacilityId}/blocks`, { method: 'POST', body: blockForm })
      setBlockForm({ scheduleDate: '', startTime: '08:00', endTime: '10:00', publicReason: '', publicDescription: '' })
      await loadBlocks()
      onScheduleChange?.()
      setNotice('Calendar block saved. Users will now see that time as unavailable.')
    } catch (problem) { setError(problem.message || 'Could not add the calendar block.') }
    finally { setSaving(false) }
  }

  const cancelBlock = async block => {
    if (saving) return
    setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest(`/operator/facilities/${selectedFacilityId}/blocks/${block.maintenanceId}`, { method: 'DELETE' })
      await loadBlocks()
      onScheduleChange?.()
      setNotice('Calendar block removed. The time can be requested again if no booking occupies it.')
    } catch (problem) { setError(problem.message || 'Could not remove the calendar block.') }
    finally { setSaving(false) }
  }

  const selectedFacility = facilities.find(item => String(item.facilityId) === String(selectedFacilityId))
  return <div className={`admin-facility-setup-page ${embedded ? 'is-embedded' : ''}`}>
    {!embedded && <header className="admin-facility-setup-intro"><div><p className="workspace-eyebrow">BOOKING SETUP</p><h2>Facilities & operating hours</h2><p>Availability is automatic: opening hours minus approved or pending bookings and active maintenance blocks.</p></div><span className="admin-facility-count"><strong>{loading ? '…' : facilities.length}</strong><small>facilities</small></span></header>}
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    <section className="admin-facility-setup-grid">
      <form className="admin-card admin-facility-form" onSubmit={addFacility}>
        <header><span><i className="fa-solid fa-building" aria-hidden="true" /></span><div><h3>Add a facility</h3><p>Enter the real gym name and attendee capacity.</p></div></header>
        <label className="admin-field"><span>Facility name</span><input value={facilityForm.facilityName} onChange={e => setFacilityForm(x => ({ ...x, facilityName: e.target.value }))} maxLength={150} required disabled={saving} /></label>
        <label className="admin-field"><span>Campus</span><input value={facilityForm.campusName} onChange={e => setFacilityForm(x => ({ ...x, campusName: e.target.value }))} maxLength={150} required disabled={saving} /></label>
        <div className="admin-facility-form-row"><label className="admin-field"><span>Building / area</span><input value={facilityForm.buildingOrArea} onChange={e => setFacilityForm(x => ({ ...x, buildingOrArea: e.target.value }))} maxLength={150} required disabled={saving} /></label><label className="admin-field"><span>Capacity</span><input type="number" min="1" max="10000" value={facilityForm.capacity} onChange={e => setFacilityForm(x => ({ ...x, capacity: e.target.value }))} required disabled={saving} /></label></div>
        <label className="admin-field"><span>Description <small>Optional</small></span><textarea value={facilityForm.description} onChange={e => setFacilityForm(x => ({ ...x, description: e.target.value }))} maxLength={1000} disabled={saving} /></label>
        <button className="admin-primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Add facility'}</button>
      </form>
      <div className="admin-facility-slot-column">
        <form className="admin-card admin-facility-form admin-slot-form" onSubmit={addHours}>
          <header><span><i className="fa-solid fa-clock" aria-hidden="true" /></span><div><h3>Set weekly hours</h3><p>Use the actual approved opening and closing time. Add one row for each day the gym opens.</p></div></header>
          <label className="admin-field"><span>Facility</span><select value={selectedFacilityId} onChange={e => setSelectedFacilityId(e.target.value)} required disabled={saving || !facilities.length}><option value="">{loading ? 'Loading…' : 'Choose a facility'}</option>{facilities.map(f => <option key={f.facilityId} value={f.facilityId}>{f.facilityName} · {f.campusName}</option>)}</select></label>
          {selectedFacility && <p className="admin-facility-capacity-note">Capacity: <strong>{selectedFacility.capacity}</strong> attendees</p>}
          <label className="admin-field"><span>Day of week</span><select value={hoursForm.dayOfWeek} onChange={e => setHoursForm(x => ({ ...x, dayOfWeek: e.target.value }))} disabled={saving || !selectedFacilityId}>{days.map((day, i) => <option key={day} value={i}>{day}</option>)}</select></label>
          <div className="admin-facility-form-row"><label className="admin-field"><span>Opening time</span><input type="time" value={hoursForm.openingTime} onChange={e => setHoursForm(x => ({ ...x, openingTime: e.target.value }))} required disabled={saving || !selectedFacilityId} /></label><label className="admin-field"><span>Closing time</span><input type="time" value={hoursForm.closingTime} onChange={e => setHoursForm(x => ({ ...x, closingTime: e.target.value }))} required disabled={saving || !selectedFacilityId} /></label></div>
          <button className="admin-primary-button" type="submit" disabled={saving || !selectedFacilityId}>{saving ? 'Saving…' : 'Save weekly hours'}</button>
        </form>
        <form className="admin-card admin-facility-form admin-slot-form" onSubmit={addBlock}>
          <header><span><i className="fa-solid fa-calendar-xmark" aria-hidden="true" /></span><div><h3>Block time for maintenance or an event</h3><p>The reason and description are shown with the blocked time to booking users.</p></div></header>
          <label className="admin-field"><span>Blocked date</span><input type="date" value={blockForm.scheduleDate} onChange={e => setBlockForm(x => ({ ...x, scheduleDate: e.target.value }))} required disabled={saving || !selectedFacilityId} /></label>
          <div className="admin-facility-form-row"><label className="admin-field"><span>Start time</span><input type="time" value={blockForm.startTime} onChange={e => setBlockForm(x => ({ ...x, startTime: e.target.value }))} required disabled={saving} /></label><label className="admin-field"><span>End time</span><input type="time" value={blockForm.endTime} onChange={e => setBlockForm(x => ({ ...x, endTime: e.target.value }))} required disabled={saving} /></label></div>
          <label className="admin-field"><span>Reason visible to users</span><input value={blockForm.publicReason} onChange={e => setBlockForm(x => ({ ...x, publicReason: e.target.value }))} maxLength={200} required disabled={saving} /></label>
          <label className="admin-field"><span>Description <small>Optional</small></span><textarea value={blockForm.publicDescription} onChange={e => setBlockForm(x => ({ ...x, publicDescription: e.target.value }))} maxLength={1000} disabled={saving} /></label>
          <button className="admin-primary-button" type="submit" disabled={saving || !selectedFacilityId}>{saving ? 'Saving…' : 'Block this time'}</button>
        </form>
        <section className="admin-card admin-facility-slots-card"><header className="admin-card-heading"><div><h2>Configured hours</h2><p>{selectedFacility?.facilityName || 'Select a facility'}</p></div><button className="admin-link-button" type="button" onClick={loadHours} disabled={!selectedFacilityId}>Refresh</button></header>
          {loading ? <p className="admin-empty-message">Loading facilities…</p> : !facilities.length ? <p className="admin-empty-message">Add a facility first.</p> : hours.length ? <div className="admin-facility-slot-list">{hours.map(row => <article className="admin-facility-slot-row" key={row.operatingHoursId}><span><strong>{days[row.dayOfWeek]}</strong><small>{String(row.openingTime).slice(0, 5)}–{String(row.closingTime).slice(0, 5)}</small></span><button type="button" className="admin-link-button" onClick={() => removeHours(row)} disabled={saving}>Remove</button></article>)}</div> : <p className="admin-empty-message">No weekly hours set. Users will see no open times until hours are configured.</p>}
        </section>
        <section className="admin-card admin-facility-slots-card"><header className="admin-card-heading"><div><h2>Active calendar blocks</h2><p>{selectedFacility?.facilityName || 'Select a facility'}</p></div><button className="admin-link-button" type="button" onClick={loadBlocks} disabled={!selectedFacilityId}>Refresh</button></header>
          {blocks.length ? <div className="admin-facility-slot-list">{blocks.map(block => <article className="admin-facility-slot-row" key={block.maintenanceId}><span><strong>{block.publicReason}</strong><small>{new Date(block.scheduledStartAt).toLocaleString()} – {new Date(block.scheduledEndAt).toLocaleTimeString()}</small>{block.publicDescription && <small>{block.publicDescription}</small>}</span><button type="button" className="admin-link-button" onClick={() => cancelBlock(block)} disabled={saving}>Remove block</button></article>)}</div> : <p className="admin-empty-message">No active blocks are scheduled for this facility.</p>}
        </section>
      </div>
    </section>
  </div>
}
