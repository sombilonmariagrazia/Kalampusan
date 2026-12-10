import { useCallback, useEffect, useState } from 'react'
import TimeInput12Hour from '../../components/TimeInput12Hour'
import { apiRequest } from '../../services/authApi'
import { formatTime12Hour } from '../../utils/timeFormat'
import RefreshIconButton from '../../components/RefreshIconButton'

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function toApiTime(value) {
  return value ? (value.length === 5 ? `${value}:00` : value) : value
}

export default function FacilitySchedulingPage({ embedded = false, initialBlockDate = '', onScheduleChange, hideBlockForm = false, blockFormOpen = false, onBlockFormClose }) {
  const [facilities, setFacilities] = useState([])
  const [selectedFacilityId, setSelectedFacilityId] = useState('')
  const [hours, setHours] = useState([])
  const [blocks, setBlocks] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [hoursForm, setHoursForm] = useState({ dayOfWeek: '1', openingTime: '06:00', closingTime: '22:00' })
  const [capacityForm, setCapacityForm] = useState('1000')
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
      if (list[0]?.capacity) setCapacityForm(String(list[0].capacity))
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

  const addHours = async event => {
    event.preventDefault()
    if (saving || !selectedFacilityId) return
    const matchingHours = hours.find(row => Number(row.dayOfWeek) === Number(hoursForm.dayOfWeek))
    setSaving(true); setError(''); setNotice('')
    try {
      const body = { ...hoursForm, dayOfWeek: Number(hoursForm.dayOfWeek), openingTime: toApiTime(hoursForm.openingTime), closingTime: toApiTime(hoursForm.closingTime), isActive: true }
      await apiRequest(`/operator/facilities/${selectedFacilityId}/operating-hours${matchingHours ? `/${matchingHours.operatingHoursId}` : ''}`, { method: matchingHours ? 'PUT' : 'POST', body })
      await loadHours()
      setNotice(`${days[Number(hoursForm.dayOfWeek)]} operating hours ${matchingHours ? 'updated' : 'saved'}.`)
    } catch (problem) { setError(problem.message || 'Could not save the operating hours.') }
    finally { setSaving(false) }
  }

  const saveCapacity = async event => {
    event.preventDefault()
    if (saving || !selectedFacilityId) return
    const capacity = Number(capacityForm)
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000) return setError('Enter a capacity from 1 to 1,000 attendees.')
    setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest(`/operator/facilities/${selectedFacilityId}/capacity`, { method: 'PUT', body: { capacity } })
      await loadFacilities()
      setNotice('Gym attendee capacity updated.')
    } catch (problem) { setError(problem.message || 'Could not update gym capacity.') }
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
      const body = { ...blockForm, startTime: toApiTime(blockForm.startTime), endTime: toApiTime(blockForm.endTime) }
      await apiRequest(`/operator/facilities/${selectedFacilityId}/blocks`, { method: 'POST', body })
      setBlockForm({ scheduleDate: '', startTime: '08:00', endTime: '10:00', publicReason: '', publicDescription: '' })
      await loadBlocks()
      onScheduleChange?.()
      onBlockFormClose?.()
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
  const blockFormElement = <form className="admin-card admin-facility-form admin-slot-form admin-calendar-block-form" onSubmit={addBlock}>
    <header><span><i className="fa-solid fa-calendar-xmark" aria-hidden="true" /></span><div><h3>Block time for maintenance or an event</h3><p>The reason and description are shown with the blocked time to booking users.</p></div></header>
    <label className="admin-field"><span>Blocked date</span><input type="date" value={blockForm.scheduleDate} onChange={e => setBlockForm(x => ({ ...x, scheduleDate: e.target.value }))} required disabled={saving || !selectedFacilityId} /></label>
    <div className="admin-facility-form-row"><label className="admin-field"><span>Start time</span><TimeInput12Hour value={blockForm.startTime} onChange={value => setBlockForm(x => ({ ...x, startTime: value }))} required disabled={saving} /></label><label className="admin-field"><span>End time</span><TimeInput12Hour value={blockForm.endTime} onChange={value => setBlockForm(x => ({ ...x, endTime: value }))} required disabled={saving} /></label></div>
    <label className="admin-field"><span>Reason visible to users</span><input value={blockForm.publicReason} onChange={e => setBlockForm(x => ({ ...x, publicReason: e.target.value }))} maxLength={200} required disabled={saving} /></label>
    <label className="admin-field"><span>Description <small>Optional</small></span><textarea value={blockForm.publicDescription} onChange={e => setBlockForm(x => ({ ...x, publicDescription: e.target.value }))} maxLength={1000} disabled={saving} /></label>
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}
    <button className="admin-primary-button" type="submit" disabled={saving || !selectedFacilityId}>{saving ? 'Saving…' : 'Block this time'}</button>
  </form>

  return <>
  <div className={`admin-facility-setup-page ${embedded ? 'is-embedded' : ''} ${hideBlockForm ? 'is-block-form-hidden' : ''}`}>
    {!embedded && <header className="admin-facility-setup-intro"><div><p className="workspace-eyebrow">BOOKING SETUP</p><h2>KALAMPUSAN Gym schedule</h2><p>Availability is calculated from the gym’s opening hours, bookings, and active maintenance blocks.</p></div><span className="admin-facility-count"><strong>{loading ? '…' : facilities.length ? 'Ready' : 'Setup needed'}</strong><small>one gym</small></span></header>}
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}{notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    <section className="admin-facility-setup-grid">
      <section className="admin-card admin-facility-form">
        <header><span><i className="fa-solid fa-building" aria-hidden="true" /></span><div><h3>KALAMPUSAN Gym · CTU Argao</h3><p>The gym record is created by the database setup. Availability is managed here.</p></div></header>
        {loading ? <p className="admin-empty-message">Loading the gym record…</p>
          : selectedFacility ? <><p className="admin-facility-capacity-note">{selectedFacility.buildingOrArea} · {selectedFacility.facilityStatus}</p><form className="admin-facility-form-row" onSubmit={saveCapacity}><label className="admin-field"><span>Maximum attendees (provisional)</span><input type="number" min="1" max="1000" value={capacityForm} onChange={e => setCapacityForm(e.target.value)} required disabled={saving} /></label><button className="admin-primary-button" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save capacity'}</button></form></>
            : <p className="admin-empty-message">Gym setup is missing. Run <code>SetupKalampusanGym.sql</code> in SSMS once against KalampusanDB, then refresh this page.</p>}
        {facilities.length > 1 && <p className="admin-organization-message is-error" role="alert">More than one gym record exists in the database. Resolve duplicate records before accepting bookings.</p>}
      </section>
      <div className="admin-facility-slot-column">
        <form className="admin-card admin-facility-form admin-slot-form admin-hours-form" onSubmit={addHours}>
          <header><span><i className="fa-solid fa-clock" aria-hidden="true" /></span><div><h3>Set weekly hours</h3><p>Use the actual approved opening and closing time. Add one row for each day the gym opens.</p></div></header>
          <p className="admin-facility-capacity-note">Gym: <strong>{selectedFacility?.facilityName || (loading ? 'Loading…' : 'Set up the gym first')}</strong></p>
          {selectedFacility && <p className="admin-facility-capacity-note">Capacity: <strong>{selectedFacility.capacity}</strong> attendees</p>}
          <label className="admin-field"><span>Day of week</span><select value={hoursForm.dayOfWeek} onChange={e => { const dayOfWeek = e.target.value; const configured = hours.find(row => Number(row.dayOfWeek) === Number(dayOfWeek)); setHoursForm({ dayOfWeek, openingTime: configured ? String(configured.openingTime).slice(0, 5) : '06:00', closingTime: configured ? String(configured.closingTime).slice(0, 5) : '22:00' }) }} disabled={saving || !selectedFacilityId}>{days.map((day, i) => <option key={day} value={i}>{day}</option>)}</select></label>
          <div className="admin-facility-form-row"><label className="admin-field"><span>Opening time</span><TimeInput12Hour value={hoursForm.openingTime} onChange={value => setHoursForm(x => ({ ...x, openingTime: value }))} required disabled={saving || !selectedFacilityId} /></label><label className="admin-field"><span>Closing time</span><TimeInput12Hour value={hoursForm.closingTime} onChange={value => setHoursForm(x => ({ ...x, closingTime: value }))} required disabled={saving || !selectedFacilityId} /></label></div>
          <button className="admin-primary-button" type="submit" disabled={saving || !selectedFacilityId}>{saving ? 'Saving…' : hours.some(row => Number(row.dayOfWeek) === Number(hoursForm.dayOfWeek)) ? 'Update weekly hours' : 'Save weekly hours'}</button>
        </form>
        {!hideBlockForm && blockFormElement}
        <section className="admin-card admin-facility-slots-card admin-configured-hours"><header className="admin-card-heading"><div><h2>Configured hours</h2><p>{selectedFacility?.facilityName || 'Select a facility'}</p></div><RefreshIconButton label="Refresh configured hours" onClick={loadHours} disabled={!selectedFacilityId} /></header>
          {loading ? <p className="admin-empty-message">Loading operating hours…</p> : !facilities.length ? <p className="admin-empty-message is-empty-state">Set up KALAMPUSAN Gym first.</p> : hours.length ? <div className="admin-facility-slot-list">{hours.map(row => <article className="admin-facility-slot-row" key={row.operatingHoursId}><span><strong>{days[row.dayOfWeek]}</strong><small>{formatTime12Hour(row.openingTime)}–{formatTime12Hour(row.closingTime)}</small></span><button type="button" className="admin-link-button" onClick={() => removeHours(row)} disabled={saving}>Remove</button></article>)}</div> : <p className="admin-empty-message is-empty-state">No weekly hours set. Users will see no open times until hours are configured.</p>}
        </section>
        <section className="admin-card admin-facility-slots-card admin-active-blocks"><header className="admin-card-heading"><div><h2>Active calendar blocks</h2><p>{selectedFacility?.facilityName || 'Select a facility'}</p></div><RefreshIconButton label="Refresh active blocks" onClick={loadBlocks} disabled={!selectedFacilityId} /></header>
          {blocks.length ? <div className="admin-facility-slot-list">{blocks.map(block => { const start = new Date(block.scheduledStartAt); const end = new Date(block.scheduledEndAt); return <article className="admin-facility-slot-row" key={block.maintenanceId}><span><strong>{block.publicReason}</strong><small>{start.toLocaleDateString()} · {formatTime12Hour(start)}–{formatTime12Hour(end)}</small>{block.publicDescription && <small>{block.publicDescription}</small>}</span><button type="button" className="admin-link-button" onClick={() => cancelBlock(block)} disabled={saving}>Remove block</button></article> })}</div> : <p className="admin-empty-message is-empty-state">No active blocks are scheduled for this facility.</p>}
        </section>
      </div>
    </section>
  </div>
  {hideBlockForm && blockFormOpen && <div className="admin-calendar-block-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) onBlockFormClose?.() }}>
    <section className="admin-calendar-block-dialog" role="dialog" aria-modal="true" aria-label="Block calendar time">
      <button className="admin-calendar-block-close" type="button" aria-label="Close block time form" onClick={onBlockFormClose} disabled={saving}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
      {blockFormElement}
    </section>
  </div>}
  </>
}
