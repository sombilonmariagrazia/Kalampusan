import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest, fetchApiAsset } from '../../services/authApi'
import RefreshIconButton from '../../components/RefreshIconButton'
import ProfilePhotoViewer from '../../components/ProfilePhotoViewer'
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
const tabForStatus = status => status === 'Confirmed' ? 'Confirmed'
  : status === 'AwaitingDeposit' ? 'Awaiting Deposit'
    : status === 'Rejected' ? 'Rejected Log'
      : ['Approved', 'Ready'].includes(status) ? 'Approved Slots'
        : tabStatuses.Completed.includes(status) ? 'Completed'
          : tabStatuses.Cancelled.includes(status) ? 'Cancelled'
            : tabStatuses.Expired.includes(status) ? 'Expired'
              : 'Pending Requests'

function parseGcashReceipt(text) {
  const lines = String(text || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean)
  const readField = pattern => {
    for (let index = 0; index < lines.length; index += 1) {
      const match = lines[index].match(pattern)
      if (!match) continue
      const sameLineValue = match[1]?.trim().replace(/^[：:#\-\s]+/, '')
      if (sameLineValue) return sameLineValue
      const nextLine = lines[index + 1]
      if (nextLine && !/^(?:gcash\s*(?:number|no\.?|mobile)|sent\s+via|from|to|total\s+amount|amount|reference\s*(?:number|no\.?|#)?|ref\.?\s*(?:number|no\.?|#)?|date(?:\s*(?:&|and)?\s*time)?)\b/i.test(nextLine)) return nextLine
    }
    return ''
  }
  const gcashNumber = readField(/^(?:gcash\s*(?:number|no\.?|mobile(?:\s*number)?)|mobile\s*(?:number|no\.?))\s*[:#-]?\s*(.*)$/i)
  const sentVia = readField(/^(?:sent\s+via|from|sender)\s*[:#-]?\s*(.*)$/i)
  const amount = readField(/^(?:total\s*amount|amount\s*(?:sent|paid)?|total)\s*[:#-]?\s*(.*)$/i)
    || String(text).match(/(?:₱|PHP\s*)\s*[\d,]+(?:\.\d{1,2})?/i)?.[0]?.trim()
  const referenceNumber = readField(/^(?:reference\s*(?:number|no\.?|#)?|ref\.?\s*(?:number|no\.?|#)?)\s*[:#-]?\s*(.*)$/i)
  const dateTime = readField(/^(?:date(?:\s*(?:&|and)?\s*time)?|transaction\s*date)\s*[:#-]?\s*(.*)$/i)
    || String(text).match(/\b(?:\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\w{3,9}\s+\d{1,2},?\s+\d{4})(?:[, ]+\d{1,2}:\d{2}(?:\s*[AP]M)?)?/i)?.[0]?.trim()
  return [
    ['GCash number', gcashNumber],
    ['Sent via', sentVia],
    ['Total amount', amount],
    ['Reference number', referenceNumber],
    ['Date & time', dateTime],
  ]
}

function DepositProofPreview({ paymentId, expectedAmount }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [ocrText, setOcrText] = useState('')
  const [ocrError, setOcrError] = useState('')
  const [scanning, setScanning] = useState(false)
  useEffect(() => {
    let active = true
    let objectUrl = ''
    fetchApiAsset(`/admin/payments/${paymentId}/proof`).then(value => {
      if (!active) { URL.revokeObjectURL(value); return }
      objectUrl = value
      setUrl(value)
    }).catch(problem => { if (active) setError(problem.message || 'Could not load receipt photo.') })
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl) }
  }, [paymentId])
  useEffect(() => {
    if (!url) return undefined
    let active = true
    let worker
    setScanning(true)
    setOcrError('')
    setOcrText('')
    const scan = async () => {
      try {
        const { createWorker } = await import('tesseract.js')
        if (!active) return
        worker = await createWorker('eng')
        if (!active) { await worker.terminate(); return }
        const result = await worker.recognize(url)
        const text = result.data.text?.trim() || ''
        if (active) {
          setOcrText(text)
          if (!text) setOcrError('No readable text found. Check the original receipt image manually.')
        }
      } catch {
        if (active) setOcrError('Could not scan this image. Admin can still verify it from the original photo.')
      } finally {
        if (active) {
          if (worker) await worker.terminate().catch(() => {})
          setScanning(false)
        }
      }
    }
    scan()
    return () => { active = false; if (worker) void worker.terminate().catch(() => {}) }
  }, [url])
  if (error) return <p role="alert">{error}</p>
  const receiptFields = ocrText ? parseGcashReceipt(ocrText) : []
  const amountText = receiptFields.find(([label]) => label === 'Total amount')?.[1] || ''
  const detectedAmount = Number(amountText.replace(/[^\d.]/g, ''))
  const amountMatches = Number.isFinite(detectedAmount) && Math.round(detectedAmount * 100) === Math.round(Number(expectedAmount) * 100)
  return url ? <div className="admin-payment-proof"><ProfilePhotoViewer src={url} alt="Uploaded payment receipt" className="admin-receipt-photo-viewer" />{scanning && <p className="admin-payment-ocr-note" role="status">Scanning receipt…</p>}{ocrError && <p role="status" className="admin-payment-ocr-note">{ocrError}</p>}{ocrText && <section className="admin-payment-ocr-result" aria-label="Unverified receipt scan results"><header><div><strong>Receipt details</strong><span>OCR scan · unverified</span></div><span className="admin-payment-ocr-badge">Review required</span></header><dl>{receiptFields.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || <span className="is-not-detected">Not detected</span>}</dd></div>)}</dl>{amountText && <p className={`admin-payment-ocr-note ${amountMatches ? 'is-match' : 'is-mismatch'}`} role="status">{amountMatches ? 'OCR amount matches the amount due. Check the image before confirming.' : `OCR amount does not match the expected ₱${Number(expectedAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}. Check the image and entered amount.`}</p>}<small>OCR can misread values; the administrator must compare the original proof with the payment record.</small></section>}</div> : <p>Loading receipt photo…</p>
}

export default function LiveBookingRequestsPage({ query = '', onBookingsChange, initialBookingId = null }) {
  const [bookings, setBookings] = useState([])
  const [selectedId, setSelectedId] = useState(null)
  const [activeTab, setActiveTab] = useState('Pending Requests')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [decisionNote, setDecisionNote] = useState('')
  const [receiptNumber, setReceiptNumber] = useState('')
  const [verifiedAmount, setVerifiedAmount] = useState('')
  const [receiptRejectionReason, setReceiptRejectionReason] = useState('')
  const [cancellationReason, setCancellationReason] = useState('')
  const [actionModal, setActionModal] = useState(null)
  const actionModalCloseRef = useRef(null)
  const actionTriggerRef = useRef(null)
  const initialSelectionApplied = useRef(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const items = await apiRequest('/operator/bookings')
      const rows = Array.isArray(items) ? items : []
      setBookings(rows)
      onBookingsChange?.(rows)
    } catch (problem) {
      setError(problem.message || 'Could not load booking requests.')
    } finally {
      setLoading(false)
    }
  }, [onBookingsChange])

  useEffect(() => { load() }, [load])

  useEffect(() => {
    if (initialBookingId == null || loading || initialSelectionApplied.current) return
    initialSelectionApplied.current = true
    const target = bookings.find(booking => String(booking.bookingId) === String(initialBookingId))
    if (!target) {
      setNotice('That booking is no longer available in the live requests list. Refresh and try again.')
      return
    }
    setActiveTab(tabForStatus(target.bookingStatus))
    setSelectedId(target.bookingId)
  }, [initialBookingId, loading, bookings])

  const counts = useMemo(() => Object.fromEntries(Object.entries(tabStatuses).map(([tab, statuses]) => [tab, bookings.filter(item => statuses.includes(item.bookingStatus)).length])), [bookings])
  const filtered = bookings.filter(booking => tabStatuses[activeTab].includes(booking.bookingStatus)
    && `${requestCode(booking)} ${booking.bookingTitle} ${booking.requester} ${booking.organizationDepartment || ''} ${booking.schedule?.facilityName || ''} ${booking.bookingStatus}`.toLowerCase().includes(query.toLowerCase()))
  const selected = bookings.find(booking => booking.bookingId === selectedId)
  useEffect(() => { setReceiptNumber(selected?.depositPayment?.receiptNumber || '') }, [selectedId, selected?.depositPayment?.receiptNumber])
  useEffect(() => {
    const payment = actionModal === 'deposit' ? selected?.depositPayment : actionModal === 'balance' ? selected?.balancePayment : actionModal === 'refund' ? selected?.refundPayment : null
    if (payment) setVerifiedAmount(String(payment.amountDue ?? ''))
  }, [actionModal, selectedId])
  useEffect(() => {
    if (!actionModal) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    actionModalCloseRef.current?.focus()
    const closeOnEscape = event => {
      if (event.key === 'Escape') {
        if (document.querySelector('.profile-photo-viewer-backdrop')) return
        event.preventDefault(); setActionModal(null)
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', closeOnEscape)
      requestAnimationFrame(() => actionTriggerRef.current?.focus())
    }
  }, [actionModal])

  const openActionModal = (event, modal) => {
    actionTriggerRef.current = event.currentTarget
    setActionModal(modal)
    setError('')
  }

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
    if (!paymentId || !receiptNumber.trim() || Number(verifiedAmount) !== Number(payment.amountDue) || saving) return
    setSaving(true); setError(''); setNotice('')
    try {
      const result = await apiRequest(`/admin/payments/${paymentId}/verify`, { method: 'PUT', body: { receiptNumber: receiptNumber.trim(), verifiedAmount: Number(verifiedAmount) } })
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

  const rejectDepositReceipt = async payment => {
    if (!payment?.paymentId || receiptRejectionReason.trim().length < 3 || saving) return
    setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest(`/admin/payments/${payment.paymentId}/reject`, { method: 'PUT', body: { reason: receiptRejectionReason.trim() } })
      setNotice(`${requestCode(selected)} receipt was rejected. The user was notified and may submit a correction before the deadline.`)
      setReceiptRejectionReason('')
      await load()
    } catch (problem) { setError(problem.message || 'Could not reject this receipt.') }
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
    <button className="admin-back-link" type="button" onClick={() => { setSelectedId(null); setError(''); setDecisionNote(''); setOutsiderReviewChecks([]) }}><i className="fa-solid fa-arrow-left" aria-hidden="true" /> Back</button>
    <header className="admin-live-booking-title"><div><p>{requestCode(selected)} · {selected.bookingStatus}</p><h2>{selected.bookingTitle}</h2><span>{selected.bookingFor}{selected.organizationDepartment ? ` · ${selected.organizationDepartment}` : ''}</span></div><span className={`admin-status ${statusTone(selected.bookingStatus)}`}>{selected.bookingStatus}</span></header>
    {error && !actionModal && <p className="admin-organization-message is-error" role="alert">{error}</p>}
    <div className="admin-live-booking-detail-grid">
      <section className="admin-card admin-live-booking-info"><h3>Request details</h3><dl>
        <dt>Requested by</dt><dd>{selected.requester || 'Account user'} · {selected.requesterEmail}{selected.requesterContactNumber ? <><br />{selected.requesterContactNumber}</> : null}{selected.requesterAddress ? <><br />{selected.requesterAddress}</> : null}</dd>
        <dt>Activity purpose</dt><dd>{selected.purpose}</dd>
        {selected.requesterCorrectionResponse && <><dt>User correction response</dt><dd>{selected.requesterCorrectionResponse.replace(/^Requester updated booking details and responded:\s*/, '')}</dd></>}
        <dt>Participants</dt><dd>{selected.numberOfAttendees}</dd>
        <dt>Facility</dt><dd>{selected.schedule?.facilityName}</dd>
        <dt>Schedule</dt><dd>{(selected.schedules?.length ? selected.schedules : [selected.schedule]).filter(Boolean).map((schedule, index) => <div key={`${schedule.scheduleDate}-${index}`}>{dateLabel(schedule.scheduleDate)} · {schedule.rangePurpose || 'Event'} · {timeLabel(schedule.startTime)}–{timeLabel(schedule.endTime)}{schedule.facilityName ? ` · ${schedule.facilityName}` : ''}</div>)}</dd>
        {selected.equipment?.length > 0 && <><dt>Gym equipment</dt><dd>{selected.equipment.map((item, index) => <div key={`${item.equipmentName}-${index}`}>{item.equipmentName} · {item.quantityRequested} requested</div>)}</dd></>}
        {selected.requiresAfterHoursApproval && <><dt>After-hours</dt><dd>Requested. Remind the requester to secure Campus Director approval; the app does not collect a letter.</dd></>}
        <dt>Submitted</dt><dd>{selected.dateSubmitted ? new Date(selected.dateSubmitted).toLocaleString() : '—'}</dd>
        {selected.correctionDeadlineAt && <><dt>Correction deadline</dt><dd>{new Date(selected.correctionDeadlineAt).toLocaleString()}</dd></>}
        {selected.depositDeadlineAt && <><dt>Deposit deadline</dt><dd>{new Date(selected.depositDeadlineAt).toLocaleString()}</dd></>}
        {selected.cancellationReason && <><dt>Cancellation reason</dt><dd>{selected.cancellationReason}</dd></>}
        {Number(selected.totalFeeAmount) > 0 && <><dt>Fee / deposit</dt><dd>₱{Number(selected.totalFeeAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })} total · ₱{Number(selected.depositRequiredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })} deposit</dd></>}
      </dl></section>
    </div>
    <div className="admin-live-booking-actions" aria-label="Booking actions">
      {pendingStatuses.includes(selected.bookingStatus) && <button type="button" className="admin-approve-button" onClick={event => openActionModal(event, 'review')}>Review</button>}
      {selected.bookingStatus === 'AwaitingDeposit' && <button type="button" className="admin-approve-button" onClick={event => openActionModal(event, 'deposit')}>Verify deposit</button>}
      {selected.bookingStatus === 'Completed' && selected.balancePayment?.paymentStatus === 'PendingVerification' && <button type="button" className="admin-approve-button" onClick={event => openActionModal(event, 'balance')}>Record balance</button>}
      {selected.bookingStatus === 'Cancelled' && selected.refundPayment?.paymentStatus === 'PendingVerification' && <button type="button" className="admin-approve-button" onClick={event => openActionModal(event, 'refund')}>Record refund</button>}
      {['Confirmed', 'Ready'].includes(selected.bookingStatus) && <button type="button" className="admin-approve-button" onClick={event => openActionModal(event, 'closeout')}>Mark as complete</button>}
      {['Approved', 'AwaitingDeposit', 'Confirmed', 'Ready'].includes(selected.bookingStatus) && <button type="button" className="admin-reject-button" onClick={event => openActionModal(event, 'cancel')}>Cancel booking</button>}
      {!pendingStatuses.includes(selected.bookingStatus) && !['AwaitingDeposit', 'Confirmed', 'Ready', 'Completed', 'Cancelled'].includes(selected.bookingStatus) && <p className="admin-live-booking-recorded">This request has already been reviewed. Current status: <strong>{selected.bookingStatus}</strong>.</p>}
    </div>
    {actionModal && <div className="admin-live-booking-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setActionModal(null) }}>
      <section className="admin-live-booking-modal" role="dialog" aria-modal="true" aria-labelledby="admin-live-booking-modal-title">
        <header><div><span>{requestCode(selected)} · {selected.bookingTitle}</span><h2 id="admin-live-booking-modal-title">{{ review: 'Review request', deposit: 'Verify deposit payment', balance: 'Record remaining balance', refund: 'Record cheque refund', closeout: 'Event closeout', cancel: 'Cancel approved booking' }[actionModal]}</h2></div><button ref={actionModalCloseRef} type="button" aria-label="Close dialog" onClick={() => !saving && setActionModal(null)}>×</button></header>
        <div className="admin-live-booking-modal-body">
          {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}
          {actionModal === 'review' && <><p>Approval reserves the slot. If a fee applies, payment still needs to be verified before confirmation. A correction request keeps the slot held while the requester replies; rejection releases it.</p><label className="admin-field"><span>Decision note <small>Required for rejection or corrections</small></span><textarea value={decisionNote} onChange={event => setDecisionNote(event.target.value)} maxLength={500} placeholder="Explain what needs to change, or why the request is rejected" disabled={saving} /></label></>}
          {actionModal === 'deposit' && <><p>Check the receipt amount against the deposit due. OCR helps read the image; review the original proof before confirming.</p><div className="admin-live-booking-payment-summary"><span>Payment method<strong>{selected.depositPayment?.paymentMethod === 'GCash' ? 'GCash' : 'In person at campus cashier'}</strong></span><span>Amount due<strong>₱{Number(selected.depositPayment?.amountDue || selected.depositRequiredAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></span></div>{selected.depositPayment?.receiptProofAvailable && <><p><strong>Submitted reference:</strong> {selected.depositPayment.receiptNumber || 'Not entered'}{selected.depositPayment.submittedAt ? ` · ${new Date(selected.depositPayment.submittedAt).toLocaleString()}` : ''}</p><DepositProofPreview paymentId={selected.depositPayment.paymentId} expectedAmount={selected.depositPayment.amountDue || selected.depositRequiredAmount} /></>}{selected.depositPayment?.paymentStatus === 'Rejected' && <p role="status">Previous proof was rejected: {selected.depositPayment.remarks || 'The user may submit corrected proof before the deadline.'}</p>}<label className="admin-field"><span>Amount shown on receipt</span><input type="number" min="0.01" step="0.01" value={verifiedAmount} onChange={event => setVerifiedAmount(event.target.value)} required /></label><label className="admin-field"><span>{selected.depositPayment?.paymentMethod === 'GCash' ? 'Verified GCash transaction reference' : 'Verified cashier receipt number'}</span><input value={receiptNumber} onChange={event => setReceiptNumber(event.target.value)} maxLength={100} placeholder={selected.depositPayment?.paymentMethod === 'GCash' ? 'Enter the reference from the GCash record' : ''} required /></label>{selected.depositPayment?.paymentStatus === 'PendingVerification' && selected.depositPayment?.receiptProofAvailable && <label className="admin-field"><span>Reason to request corrected proof</span><textarea value={receiptRejectionReason} onChange={event => setReceiptRejectionReason(event.target.value)} maxLength={500} placeholder="Explain what does not match the payment record." /></label>}</>}
          {actionModal === 'balance' && <><p>Check the amount on the cashier receipt against the remaining balance due.</p><label className="admin-field"><span>Amount shown on receipt</span><input type="number" min="0.01" step="0.01" value={verifiedAmount} onChange={event => setVerifiedAmount(event.target.value)} required /></label><label className="admin-field"><span>Cashier receipt number</span><input value={receiptNumber} onChange={event => setReceiptNumber(event.target.value)} maxLength={100} required /></label></>}
          {actionModal === 'refund' && <><p>Confirm the cheque amount matches the refund due.</p><label className="admin-field"><span>Amount on cheque</span><input type="number" min="0.01" step="0.01" value={verifiedAmount} onChange={event => setVerifiedAmount(event.target.value)} required /></label><label className="admin-field"><span>Cheque number</span><input value={receiptNumber} onChange={event => setReceiptNumber(event.target.value)} maxLength={100} required /></label></>}
          {actionModal === 'closeout' && <p>Confirm the event has ended and Operator cleanup/equipment work is complete before closing this booking.</p>}
          {actionModal === 'cancel' && <><p>Use this when an approved booking must be withdrawn. Pending requests should be rejected instead.</p><label className="admin-field"><span>Cancellation reason</span><textarea value={cancellationReason} onChange={event => setCancellationReason(event.target.value)} maxLength={1000} placeholder="Enter the reason for cancelling this approved booking." /></label></>}
        </div>
        <footer className={actionModal === 'deposit' ? 'is-deposit' : ''}>
          {actionModal === 'review' && <><button type="button" className="admin-reject-button" onClick={() => decide('needs-correction')} disabled={saving || decisionNote.trim().length < 3}>{saving ? 'Saving…' : 'Request changes'}</button><button type="button" className="admin-reject-button" onClick={() => decide('reject')} disabled={saving || decisionNote.trim().length < 3}>{saving ? 'Saving…' : 'Reject'}</button><button type="button" className="admin-approve-button" onClick={() => decide('approve')} disabled={saving}>{saving ? 'Saving…' : 'Approve'}</button></>}
          {actionModal === 'deposit' && <><button type="button" className="admin-approve-button" onClick={() => recordPayment({ ...selected.depositPayment, paymentType: 'Deposit' })} disabled={saving || !(receiptNumber.trim() || selected.depositPayment?.receiptNumber) || !selected.depositPayment?.paymentId}>{saving ? 'Saving…' : 'Confirm'}</button>{selected.depositPayment?.paymentStatus === 'PendingVerification' && selected.depositPayment?.receiptProofAvailable && <button type="button" className="admin-reject-button" onClick={() => rejectDepositReceipt(selected.depositPayment)} disabled={saving || receiptRejectionReason.trim().length < 3}>{saving ? 'Saving…' : 'Reject'}</button>}</>}
          {actionModal === 'balance' && <button type="button" className="admin-approve-button" onClick={() => recordPayment({ ...selected.balancePayment, paymentType: 'Balance' })} disabled={saving || !receiptNumber.trim()}>{saving ? 'Saving…' : 'Record balance'}</button>}
          {actionModal === 'refund' && <button type="button" className="admin-approve-button" onClick={() => recordPayment({ ...selected.refundPayment, paymentType: 'Refund' })} disabled={saving || !receiptNumber.trim()}>{saving ? 'Saving…' : 'Record refund'}</button>}
          {actionModal === 'closeout' && <button type="button" className="admin-approve-button" onClick={completeBooking} disabled={saving}>{saving ? 'Saving…' : 'Mark as complete'}</button>}
          {actionModal === 'cancel' && <button type="button" className="admin-reject-button" onClick={cancelBooking} disabled={saving || cancellationReason.trim().length < 5}>{saving ? 'Saving…' : 'Cancel booking'}</button>}
        </footer>
      </section>
    </div>}
  </section>

  return <section className="admin-live-bookings-page">
    <header className="admin-card-heading"><div><h2>Booking requests</h2><p>Live submissions from campus users, ordered oldest first for review.</p></div><RefreshIconButton label="Refresh booking requests" onClick={load} disabled={loading} /></header>
    {notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}
    <div className="admin-live-booking-tabs">{Object.keys(tabStatuses).map(tab => <button key={tab} type="button" className={activeTab === tab ? 'is-active' : ''} onClick={() => setActiveTab(tab)}>{tab}<span>{counts[tab]}</span></button>)}</div>
    <section className="admin-card admin-live-booking-table-card">
      {loading ? <p className="admin-empty-message">Loading booking requests…</p> : filtered.length ? <div className="admin-table-scroll"><table className="admin-live-booking-table"><thead><tr><th>Request</th><th>Requester</th><th>Schedule</th><th>Participants</th><th>Status</th><th /></tr></thead><tbody>{filtered.map(booking => <tr key={booking.bookingId}><td><strong>{booking.bookingTitle}</strong><small>{requestCode(booking)} · {booking.organizationDepartment || booking.bookingFor}</small></td><td>{booking.requester || 'Account user'}</td><td>{dateLabel(booking.schedule?.scheduleDate)}<small>{timeLabel(booking.schedule?.startTime)}–{timeLabel(booking.schedule?.endTime)} · {booking.schedule?.facilityName}</small></td><td>{booking.numberOfAttendees}</td><td><span className={`admin-status ${statusTone(booking.bookingStatus)}`}>{booking.bookingStatus}</span></td><td><button className="admin-review-button" type="button" onClick={() => { setError(''); setNotice(''); setSelectedId(booking.bookingId) }}>Review</button></td></tr>)}</tbody></table></div> : <p className="admin-empty-message is-empty-state">{bookings.length ? 'No booking requests match this tab or search.' : 'No booking requests have been submitted yet.'}</p>}
    </section>
  </section>
}
