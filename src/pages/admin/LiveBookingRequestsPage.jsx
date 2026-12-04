import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import { formatTime12Hour } from '../../utils/timeFormat'

const pendingStatuses = ['Submitted', 'UnderReview', 'NeedsCorrection']
const tabStatuses = {
  'Pending Requests': pendingStatuses,
  'Approved Slots': ['Approved', 'Confirmed', 'Ready'],
  'Awaiting Deposit': ['AwaitingDeposit'],
  Confirmed: ['Confirmed'],
  'Rejected Log': ['Rejected'],
  Cancelled: ['Cancelled'],
  Expired: ['Expired'],
  Completed: ['Completed'],
}

function dateLabel(value) {
  if (!value) return 'Date unavailable'
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`)
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

function timeLabel(value) {
  return formatTime12Hour(value, '')
}

const requestCode = booking => `BK-${String(booking.bookingId).padStart(5, '0')}`
const statusTone = status => ({ Approved: 'is-success', Confirmed: 'is-success', Ready: 'is-success', Rejected: 'is-neutral', Cancelled: 'is-neutral', Completed: 'is-success', AwaitingDeposit: 'is-warning', NeedsCorrection: 'is-warning', UnderReview: 'is-warning', Submitted: 'is-warning' }[status] || 'is-neutral')

export default function LiveBookingRequestsPage({ query = '' }) {
  const [bookings, setBookings] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [activeTab, setActiveTab] = useState('Pending Requests')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [decisionNote, setDecisionNote] = useState('')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [cancellationReason, setCancellationReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const items = await apiRequest('/operator/bookings')
      setBookings(Array.isArray(items) ? items : [])
    } catch (problem) {
      setError(problem.message || 'Could not load booking requests.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const counts = useMemo(() => Object.fromEntries(Object.entries(tabStatuses).map(([tab, statuses]) => [tab, bookings.filter(item => statuses.includes(item.bookingStatus)).length])), [bookings])
  const filtered = bookings.filter(booking => tabStatuses[activeTab].includes(booking.bookingStatus)
    && `${requestCode(booking)} ${booking.bookingTitle} ${booking.requester} ${booking.organizationDepartment || ''} ${booking.schedule?.facilityName || ''} ${booking.bookingStatus}`.toLowerCase().includes(query.toLowerCase()))
  const selected = bookings.find(booking => booking.bookingId === selectedId)

  const decide = async decision => {
    if (!selected || saving) return
    if (decision !== 'approve' && decisionNote.trim().length < 3) {
      setError('Add a short reason before rejecting a request or asking for corrections.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/operator/bookings/${selected.bookingId}/decision`, {
        method: 'POST',
        body: { decision, note: decisionNote.trim() || null },
      })
      setNotice(result.bookingStatus === 'AwaitingDeposit'
        ? `${requestCode(selected)} was approved and is waiting for its deposit.`
        : result.bookingStatus === 'Confirmed'
          ? result.confirmationEmailSent ? `${requestCode(selected)} was confirmed and the approved PDF was emailed to the requester.` : `${requestCode(selected)} was confirmed, but the email could not be sent. The PDF is available in My Bookings.`
          : `${requestCode(selected)} was ${result.bookingStatus.toLowerCase()}.`)
      setSelectedId(null)
      setDecisionNote('')
      await load()
    } catch (problem) {
      setError(problem.message || 'Could not save the booking decision.')
    } finally {
      setSaving(false)
    }
  }

  const recordPayment = async payment => {
    const paymentId = payment?.paymentId
    if (!paymentId || !receiptNumber.trim() || saving) return
    setSaving(true); setError(''); setNotice('')
    try {
      const result = await apiRequest(`/admin/payments/${paymentId}/verify`, { method: 'PUT', body: { receiptNumber: receiptNumber.trim() } })
      setNotice(result.confirmationEmailSent
        ? `${requestCode(selected)} deposit was recorded, the booking was confirmed, and the approved PDF was emailed to the requester.`
        : payment.paymentType === 'Deposit'
          ? `${requestCode(selected)} deposit was recorded and the booking was confirmed, but the email could not be sent. The PDF is available in My Bookings.`
          : `${requestCode(selected)} ${payment.paymentType || 'payment'} was recorded.`)
      setSelectedId(null); setReceiptNumber('')
      await load()
    } catch (problem) { setError(problem.message || 'Could not record this cashier payment.') }
    finally { setSaving(false) }
  }

  const cancelBooking = async () => {
    if (!selected || cancellationReason.trim().length < 5 || saving) return
    setSaving(true); setError(''); setNotice('')
    try {
      const result = await apiRequest(`/operator/bookings/${selected.bookingId}/cancel`, { method: 'POST', body: { reason: cancellationReason.trim() } })
      setNotice(`${requestCode(selected)} was cancelled${result.refundAmount ? `; PHP ${Number(result.refundAmount).toLocaleString()} refund is due` : ''}.`)
      setCancellationReason(''); setSelectedId(null); await load()
    } catch (problem) { setError(problem.message || 'Could not cancel this booking.') }
    finally { setSaving(false) }
  }

  const completeBooking = async () => {
    if (!selected || saving) return
    setSaving(true); setError(''); setNotice('')
    try {
      const result = await apiRequest(`/operator/bookings/${selected.bookingId}/complete`, { method: 'POST' })
      setNotice(`${requestCode(selected)} marked complete${result.balanceDue ? `; PHP ${Number(result.balanceDue).toLocaleString()} balance is due` : ''}.`)
      setSelectedId(null); await load()
    } catch (problem) { setError(problem.message || 'Could not complete this booking.') }
    finally { setSaving(false) }
  }

  if (selected) return <section className="admin-live-booking-detail">
    <button className="admin-back-link" type="button" onClick={() => { setSelectedId(null); setError(''); setDecisionNote('') }}><i className="fa-solid fa-arrow-left" aria-hidden="true" /> Back to requests</button>
    <header className="admin-live-booking-title"><div><p>{requestCode(selected)} · {selected.bookingStatus}</p><h2>{selected.bookingTitle}</h2><span>{selected.bookingFor}{selected.organizationDepartment ? ` · ${selected.organizationDepartment}` : ''}</span></div><span className={`admin-status ${statusTone(selected.bookingStatus)}`}>{selected.bookingStatus}</span></header>
    <div className="admin-live-booking-detail-grid">
      <section className="admin-card admin-live-booking-info"><h3>Request details</h3><dl>
        <dt>Requested by</dt><dd>{selected.requester || 'Account user'} · {selected.requesterEmail}{selected.requesterContactNumber ? <><br />{selected.requesterContactNumber}</> : null}{selected.requesterAddress ? <><br />{selected.requesterAddress}</> : null}</dd>
        <dt>Activity purpose</dt><dd>{selected.purpose}</dd>
        {selected.requesterCorrectionResponse && <><dt>User correction response</dt><dd>{selected.requesterCorrectionResponse.replace(/^Requester updated booking details and responded:\s*/, '')}</dd></>}
        <dt>Participants</dt><dd>{selected.numberOfAttendees}</dd>
        <dt>Facility</dt><dd>{selected.schedule?.facilityName}</dd>
        <dt>Schedule</dt><dd>{(selected.schedules?.length ? selected.schedules : [selected.schedule]).filter(Boolean).map((schedule, index) => <div key={`${schedule.scheduleDate}-${index}`}>{dateLabel(schedule.scheduleDate)} · {schedule.rangePurpose || 'Event'} · {timeLabel(schedule.startTime)}–{timeLabel(schedule.endTime)}{schedule.facilityName ? ` · ${schedule.facilityName}` : ''}</div>)}</dd>
        {selected.equipment?.length > 0 && <><dt>Gym equipment</dt><dd>{selected.equipment.map((item, index) => <div key={`${item.equipmentName}-${index}`}>{item.equipmentName} · {item.quantityRequested} requested</div>)}</dd></>}
        {selected.requiresAfterHoursApproval && <><dt>After-hours</dt><dd>Requested; administrator approval is required.</dd></>}
        <dt>Submitted</dt><dd>{selected.dateSubmitted ? new Date(selected.dateSubmitted).toLocaleString() : '—'}</dd>
        {selected.correctionDeadlineAt && <><dt>Correction deadline</dt><dd>{new Date(selected.correctionDeadlineAt).toLocaleString()}</dd></>}
        {selected.depositDeadlineAt && <><dt>Deposit deadline</dt><dd>{new Date(selected.depositDeadlineAt).toLocaleString()}</dd></>}
        {selected.cancellationReason && <><dt>Cancellation reason</dt><dd>{selected.cancellationReason}</dd></>}
        {Number(selected.totalFeeAmount) > 0 && <><dt>Fee / deposit</dt><dd>₱{Number(selected.totalFeeAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })} total · ₱{Number(selected.depositRequiredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })} deposit</dd></>}
      </dl></section>
      <div className="admin-live-booking-actions">
      {pendingStatuses.includes(selected.bookingStatus) && <section className="admin-card admin-live-booking-decision"><h3>Review request</h3><p>Approval reserves the slot. If a fee applies, payment still needs to be verified before confirmation. A correction request keeps the slot held while the requester replies; rejection releases it.</p><label className="admin-field"><span>Decision note <small>Required for rejection or corrections</small></span><textarea value={decisionNote} onChange={event => setDecisionNote(event.target.value)} maxLength={500} placeholder="Explain what needs to change, or why the request is rejected" disabled={saving} /></label><div><button type="button" className="admin-reject-button" onClick={() => decide('needs-correction')} disabled={saving}>{saving ? 'Saving…' : 'Request corrections'}</button><button type="button" className="admin-reject-button" onClick={() => decide('reject')} disabled={saving}>{saving ? 'Saving…' : 'Reject'}</button><button type="button" className="admin-approve-button" onClick={() => decide('approve')} disabled={saving}>{saving ? 'Saving…' : 'Approve request'}</button></div></section>}
      {selected.bookingStatus === 'AwaitingDeposit' && <section className="admin-card admin-live-booking-decision"><h3>Record campus cashier deposit</h3><p>Confirm the receipt before the deadline. The booking becomes confirmed after the deposit is recorded.</p><p>Amount due: <strong>₱{Number(selected.depositPayment?.amountDue || selected.depositRequiredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></p><label className="admin-field"><span>Cashier receipt number</span><input value={receiptNumber} onChange={event => setReceiptNumber(event.target.value)} maxLength={100} required /></label><button type="button" className="admin-approve-button" onClick={() => recordPayment({ ...selected.depositPayment, paymentType: 'Deposit' })} disabled={saving || !receiptNumber.trim() || !selected.depositPayment?.paymentId}>{saving ? 'Saving…' : 'Record deposit & confirm booking'}</button></section>}
      {selected.bookingStatus === 'Completed' && selected.balancePayment?.paymentStatus === 'PendingVerification' && <section className="admin-card admin-live-booking-decision"><h3>Record remaining balance</h3><p>Amount due: <strong>₱{Number(selected.balancePayment.amountDue).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></p><label className="admin-field"><span>Cashier receipt number</span><input value={receiptNumber} onChange={event => setReceiptNumber(event.target.value)} maxLength={100} required /></label><button type="button" className="admin-approve-button" onClick={() => recordPayment({ ...selected.balancePayment, paymentType: 'Balance' })} disabled={saving || !receiptNumber.trim()}>{saving ? 'Saving…' : 'Record balance'}</button></section>}
      {selected.bookingStatus === 'Cancelled' && selected.refundPayment?.paymentStatus === 'PendingVerification' && <section className="admin-card admin-live-booking-decision"><h3>Record eligible refund</h3><p>Refund due: <strong>₱{Number(selected.refundPayment.amountDue).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></p><label className="admin-field"><span>Cashier refund receipt</span><input value={receiptNumber} onChange={event => setReceiptNumber(event.target.value)} maxLength={100} required /></label><button type="button" className="admin-approve-button" onClick={() => recordPayment({ ...selected.refundPayment, paymentType: 'Refund' })} disabled={saving || !receiptNumber.trim()}>{saving ? 'Saving…' : 'Record refund'}</button></section>}
      {['Confirmed', 'Ready'].includes(selected.bookingStatus) && <section className="admin-card admin-live-booking-decision"><h3>Event closeout</h3><p>Confirm the event has ended and Operator cleanup/equipment work is complete before closing the booking.</p><button type="button" className="admin-approve-button" onClick={completeBooking} disabled={saving}>{saving ? 'Saving…' : 'Mark booking completed'}</button></section>}
      {['Approved', 'AwaitingDeposit', 'Confirmed', 'Ready'].includes(selected.bookingStatus) && <section className="admin-card admin-live-booking-decision admin-live-booking-cancel"><h3>Cancel approved booking</h3><p>Use this when an approved booking must be withdrawn. Pending requests should be rejected instead.</p><label className="admin-field"><span>Cancellation reason</span><textarea value={cancellationReason} onChange={event => setCancellationReason(event.target.value)} maxLength={1000} placeholder="Enter the reason for cancelling this approved booking." /></label><button type="button" className="admin-reject-button" onClick={cancelBooking} disabled={saving || cancellationReason.trim().length < 5}>{saving ? 'Saving…' : 'Cancel booking'}</button></section>}
      {!pendingStatuses.includes(selected.bookingStatus) && !['AwaitingDeposit', 'Confirmed', 'Ready', 'Completed', 'Cancelled'].includes(selected.bookingStatus) && <section className="admin-card admin-live-booking-decision"><h3>Decision recorded</h3><p>This request has already been reviewed. Current status: <strong>{selected.bookingStatus}</strong>.</p></section>}
      </div>
    </div>
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}
  </section>

  return <section className="admin-live-bookings-page">
    <header className="admin-card-heading"><div><h2>Booking requests</h2><p>Live submissions from campus users, ordered oldest first for review.</p></div><button type="button" className="admin-link-button" onClick={load} disabled={loading}>Refresh</button></header>
    {notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}
    <div className="admin-live-booking-tabs">{Object.keys(tabStatuses).map(tab => <button key={tab} type="button" className={activeTab === tab ? 'is-active' : ''} onClick={() => setActiveTab(tab)}>{tab}<span>{counts[tab]}</span></button>)}</div>
    <section className="admin-card admin-live-booking-table-card">
      {loading ? <p className="admin-empty-message">Loading booking requests…</p> : filtered.length ? <div className="admin-table-scroll"><table className="admin-live-booking-table"><thead><tr><th>Request</th><th>Requester</th><th>Schedule</th><th>Participants</th><th>Status</th><th /></tr></thead><tbody>{filtered.map(booking => <tr key={booking.bookingId}><td><strong>{booking.bookingTitle}</strong><small>{requestCode(booking)} · {booking.organizationDepartment || booking.bookingFor}</small></td><td>{booking.requester || 'Account user'}</td><td>{dateLabel(booking.schedule?.scheduleDate)}<small>{timeLabel(booking.schedule?.startTime)}–{timeLabel(booking.schedule?.endTime)} · {booking.schedule?.facilityName}</small></td><td>{booking.numberOfAttendees}</td><td><span className={`admin-status ${statusTone(booking.bookingStatus)}`}>{booking.bookingStatus}</span></td><td><button className="admin-review-button" type="button" onClick={() => { setError(''); setNotice(''); setSelectedId(booking.bookingId) }}>Review</button></td></tr>)}</tbody></table></div> : <p className="admin-empty-message">{bookings.length ? 'No booking requests match this tab or search.' : 'No booking requests have been submitted yet.'}</p>}
    </section>
  </section>
}
