import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../services/authApi'

function getEarliestDate() {
  const date = new Date()
  date.setDate(date.getDate() + 2)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDate(value) {
  if (!value) return 'Date unavailable'
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

function formatTime(value) {
  if (!value) return ''
  const [hour, minute] = value.slice(0, 5).split(':').map(Number)
  return new Date(2000, 0, 1, hour, minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export default function FacilitySchedulingPage({ preview }) {
  const minDate = useMemo(getEarliestDate, [])
  const [facilities, setFacilities] = useState(() => preview ? [{ facilityId: 'preview-facility', facilityName: 'Kalampusan Gymnasium', campusName: 'CTU Argao Campus', buildingOrArea: 'Main Gym', capacity: 500, facilityStatus: 'Active' }] : [])
  const [selectedFacilityId, setSelectedFacilityId] = useState(preview ? 'preview-facility' : '')
  const [schedules, setSchedules] = useState(() => preview ? [{ scheduleId: 'preview-slot-1', date: minDate, startTime: '08:00', endTime: '12:00', availabilityStatus: 'Available', remarks: 'Sample preview slot' }] : [])
  const [loading, setLoading] = useState(!preview)
  const [schedulesLoading, setSchedulesLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [facilityForm, setFacilityForm] = useState({ facilityName: '', campusName: '', buildingOrArea: '', capacity: '', description: '' })
  const [scheduleForm, setScheduleForm] = useState({ scheduleDate: minDate, startTime: '08:00', endTime: '12:00', remarks: '' })

  const loadFacilities = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setError('')
    try {
      const items = await apiRequest('/operator/facilities')
      const list = Array.isArray(items) ? items : []
      setFacilities(list)
      setSelectedFacilityId(current => list.some(item => String(item.facilityId) === String(current)) ? current : String(list[0]?.facilityId || ''))
    } catch (problem) {
      setError(problem.message || 'Could not load facilities.')
    } finally {
      setLoading(false)
    }
  }, [preview])

  useEffect(() => { loadFacilities() }, [loadFacilities])

  useEffect(() => {
    if (preview || !selectedFacilityId) return
    let active = true
    setSchedulesLoading(true)
    apiRequest(`/operator/facilities/${selectedFacilityId}/schedules`)
      .then(items => { if (active) setSchedules(Array.isArray(items) ? items : []) })
      .catch(problem => { if (active) { setSchedules([]); setError(problem.message || 'Could not load facility slots.') } })
      .finally(() => { if (active) setSchedulesLoading(false) })
    return () => { active = false }
  }, [preview, selectedFacilityId])

  const selectedFacility = facilities.find(item => String(item.facilityId) === String(selectedFacilityId))

  const addFacility = async event => {
    event.preventDefault()
    if (preview || saving) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const created = await apiRequest('/operator/facilities', {
        method: 'POST',
        body: {
          ...facilityForm,
          facilityName: facilityForm.facilityName.trim(),
          campusName: facilityForm.campusName.trim(),
          buildingOrArea: facilityForm.buildingOrArea.trim(),
          capacity: Number(facilityForm.capacity),
        },
      })
      setFacilityForm({ facilityName: '', campusName: '', buildingOrArea: '', capacity: '', description: '' })
      setSelectedFacilityId(String(created.facilityId))
      setNotice('Facility added. Add available slots so users can choose a real schedule.')
      await loadFacilities()
      setSelectedFacilityId(String(created.facilityId))
    } catch (problem) {
      setError(problem.message || 'Could not add this facility.')
    } finally {
      setSaving(false)
    }
  }

  const addSchedule = async event => {
    event.preventDefault()
    if (preview || saving || !selectedFacilityId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/operator/facilities/${selectedFacilityId}/schedules`, {
        method: 'POST',
        body: { ...scheduleForm, remarks: scheduleForm.remarks.trim() || null },
      })
      setNotice('Available slot added. It now appears in the user booking date and time picker.')
      const items = await apiRequest(`/operator/facilities/${selectedFacilityId}/schedules`)
      setSchedules(Array.isArray(items) ? items : [])
    } catch (problem) {
      setError(problem.message || 'Could not add this time slot.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="admin-facility-setup-page">
    <header className="admin-facility-setup-intro">
      <div><p className="workspace-eyebrow">BOOKING SETUP</p><h2>Facilities & available slots</h2><p>Set the real facility capacity and schedule windows users can request.</p></div>
      <span className="admin-facility-count"><strong>{loading ? '…' : facilities.length}</strong><small>facilities</small></span>
    </header>
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}
    {notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}

    <section className="admin-facility-setup-grid">
      <form className="admin-card admin-facility-form" onSubmit={addFacility}>
        <header><span><i className="fa-solid fa-building" aria-hidden="true" /></span><div><h3>Add a facility</h3><p>Capacity is checked against every booking request.</p></div></header>
        <label className="admin-field"><span>Facility name</span><input value={facilityForm.facilityName} onChange={event => setFacilityForm(current => ({ ...current, facilityName: event.target.value }))} placeholder="e.g. Main Gymnasium" maxLength={150} required disabled={preview || saving} /></label>
        <label className="admin-field"><span>Campus</span><input value={facilityForm.campusName} onChange={event => setFacilityForm(current => ({ ...current, campusName: event.target.value }))} placeholder="Campus name" maxLength={150} required disabled={preview || saving} /></label>
        <div className="admin-facility-form-row"><label className="admin-field"><span>Building / area</span><input value={facilityForm.buildingOrArea} onChange={event => setFacilityForm(current => ({ ...current, buildingOrArea: event.target.value }))} placeholder="Gym / court" maxLength={150} required disabled={preview || saving} /></label><label className="admin-field"><span>Capacity</span><input type="number" min="1" max="10000" value={facilityForm.capacity} onChange={event => setFacilityForm(current => ({ ...current, capacity: event.target.value }))} placeholder="500" required disabled={preview || saving} /></label></div>
        <label className="admin-field"><span>Description <small>Optional</small></span><textarea value={facilityForm.description} onChange={event => setFacilityForm(current => ({ ...current, description: event.target.value }))} placeholder="Facility notes for staff" maxLength={1000} disabled={preview || saving} /></label>
        <button className="admin-primary-button" type="submit" disabled={preview || saving}>{saving ? 'Saving…' : 'Add facility'}</button>
      </form>

      <div className="admin-facility-slot-column">
        <form className="admin-card admin-facility-form admin-slot-form" onSubmit={addSchedule}>
          <header><span><i className="fa-solid fa-calendar-plus" aria-hidden="true" /></span><div><h3>Add available time</h3><p>Slots must be at least two days ahead, last no more than four hours, and not overlap another slot.</p></div></header>
          <label className="admin-field"><span>Facility</span><select value={selectedFacilityId} onChange={event => setSelectedFacilityId(event.target.value)} required disabled={preview || saving || !facilities.length}><option value="">{loading ? 'Loading facilities…' : 'Choose a facility'}</option>{facilities.map(facility => <option key={facility.facilityId} value={facility.facilityId}>{facility.facilityName} · {facility.campusName}</option>)}</select></label>
          {selectedFacility && <p className="admin-facility-capacity-note"><i className="fa-solid fa-users" aria-hidden="true" /> Capacity limit: <strong>{selectedFacility.capacity}</strong> people</p>}
          <label className="admin-field"><span>Schedule date</span><input type="date" min={minDate} value={scheduleForm.scheduleDate} onChange={event => setScheduleForm(current => ({ ...current, scheduleDate: event.target.value }))} required disabled={preview || saving || !facilities.length} /></label>
          <div className="admin-facility-form-row"><label className="admin-field"><span>Start time</span><input type="time" value={scheduleForm.startTime} onChange={event => setScheduleForm(current => ({ ...current, startTime: event.target.value }))} required disabled={preview || saving || !facilities.length} /></label><label className="admin-field"><span>End time</span><input type="time" value={scheduleForm.endTime} onChange={event => setScheduleForm(current => ({ ...current, endTime: event.target.value }))} required disabled={preview || saving || !facilities.length} /></label></div>
          <label className="admin-field"><span>Staff note <small>Optional</small></span><input value={scheduleForm.remarks} onChange={event => setScheduleForm(current => ({ ...current, remarks: event.target.value }))} maxLength={500} placeholder="Optional schedule note" disabled={preview || saving || !facilities.length} /></label>
          <button className="admin-primary-button" type="submit" disabled={preview || saving || !facilities.length}>{saving ? 'Saving…' : 'Add available slot'}</button>
        </form>

        <section className="admin-card admin-facility-slots-card">
          <header className="admin-card-heading"><div><h2>Facility slots</h2><p>{selectedFacility ? `${selectedFacility.facilityName} · ${selectedFacility.campusName}` : 'Choose a facility to view its schedule'}</p></div><button className="admin-link-button" type="button" onClick={loadFacilities} disabled={preview || loading}>Refresh</button></header>
          {loading || schedulesLoading ? <p className="admin-empty-message">Loading schedule…</p> : !facilities.length ? <p className="admin-empty-message">Add a facility first. User booking requests cannot be submitted without an available slot.</p> : schedules.length ? <div className="admin-facility-slot-list">{schedules.map(slot => <article className="admin-facility-slot-row" key={slot.scheduleId}><span><strong>{formatDate(slot.date)}</strong><small>{formatTime(slot.startTime)}–{formatTime(slot.endTime)}</small></span><span className={`admin-facility-slot-status slot-${String(slot.availabilityStatus).toLowerCase()}`}>{slot.availabilityStatus}</span></article>)}</div> : <p className="admin-empty-message">No slots are listed for this facility. Add an available time above.</p>}
        </section>
      </div>
    </section>
    {preview && <p className="admin-section-note">The displayed facility and slot are examples only. Add real records in the live Admin workspace.</p>}
  </div>
}
