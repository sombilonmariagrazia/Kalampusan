import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest, fetchApiAsset } from '../../services/authApi'
import ProfilePhotoViewer from '../../components/ProfilePhotoViewer'
import RefreshIconButton from '../../components/RefreshIconButton'

export default function AdminFeedbackPage({ query = '' }) {
  const [feedback, setFeedback] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingId, setSavingId] = useState(null)
  const [replyDrafts, setReplyDrafts] = useState({})
  const [feedbackFilter, setFeedbackFilter] = useState('all')
  const photoUrls = useRef([])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const rows = await apiRequest('/admin/feedback')
      const newPhotoUrls = []
      const rowsWithPhotos = await Promise.all((Array.isArray(rows) ? rows : []).map(async item => ({
        ...item,
        photoPaths: (await Promise.all((item.photoIds || []).map(async id => {
          try {
            const url = await fetchApiAsset(`/admin/feedback/photos/${id}`)
            newPhotoUrls.push(url)
            return url
          } catch { return '' }
        }))).filter(Boolean),
      })))
      photoUrls.current.forEach(URL.revokeObjectURL)
      photoUrls.current = newPhotoUrls
      setFeedback(rowsWithPhotos)
    } catch (problem) {
      setError(problem.message || 'Could not load feedback reports.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
    return () => photoUrls.current.forEach(URL.revokeObjectURL)
  }, [load])

  const saveResponse = async (item, response) => {
    setSavingId(item.feedbackId)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/admin/feedback/${item.feedbackId}/response`, { method: 'PUT', body: { response } })
      setFeedback(current => current.map(feedbackItem => feedbackItem.feedbackId === item.feedbackId
        ? { ...feedbackItem, adminResponse: result.adminResponse ?? response, feedbackStatus: result.feedbackStatus || 'AwaitingUser', messages: [...(feedbackItem.messages || legacyThread(feedbackItem)), result.message].filter(Boolean) }
        : feedbackItem))
      setReplyDrafts(current => ({ ...current, [item.feedbackId]: '' }))
      setNotice('Reply sent. The conversation is now awaiting the user.')
      return true
    } catch (problem) {
      setError(problem.message || 'Could not save the feedback response.')
      return false
    } finally {
      setSavingId(null)
    }
  }

  const completeFeedback = async item => {
    setSavingId(item.feedbackId)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest(`/admin/feedback/${item.feedbackId}/complete`, { method: 'PUT' })
      setFeedback(current => current.map(row => row.feedbackId === item.feedbackId ? { ...row, feedbackStatus: result.feedbackStatus || 'Completed' } : row))
      setNotice('Feedback conversation marked completed.')
    } catch (problem) {
      setError(problem.message || 'Could not complete this feedback conversation.')
    } finally { setSavingId(null) }
  }

  const searched = feedback.filter(item => `${item.userName} ${item.bookingTitle} ${item.feedbackType} ${item.message} ${item.feedbackStatus}`.toLowerCase().includes(query.toLowerCase()))
  const needsAdminReply = item => ['Visible', 'AwaitingAdmin', 'Reviewed'].includes(item.feedbackStatus)
  const counts = {
    all: searched.length,
    needsResponse: searched.filter(needsAdminReply).length,
    responded: searched.filter(item => !needsAdminReply(item)).length,
  }
  const visible = searched.filter(item => feedbackFilter === 'all'
    || (feedbackFilter === 'needs-response' && needsAdminReply(item))
    || (feedbackFilter === 'responded' && !needsAdminReply(item)))
  return <div className="admin-feedback-page">
    <section className="admin-card admin-feedback-report-card">
      <header className="admin-card-heading admin-feedback-report-heading">
        <div><h2>Feedback reports</h2><p>Review user ratings, facility comments, and uploaded photos. Respond here; create maintenance work separately when a repair is needed.</p></div>
        <RefreshIconButton label="Refresh feedback" onClick={load} disabled={loading} />
      </header>
      {error && <p className="admin-feedback-message is-error" role="alert">{error}</p>}
      {notice && <p className="admin-feedback-message is-success" role="status">{notice}</p>}
      <div className="admin-feedback-filters" role="tablist" aria-label="Filter feedback reports">
        <button type="button" role="tab" aria-selected={feedbackFilter === 'all'} className={feedbackFilter === 'all' ? 'is-active' : ''} onClick={() => setFeedbackFilter('all')}>All <span>{counts.all}</span></button>
        <button type="button" role="tab" aria-selected={feedbackFilter === 'needs-response'} className={feedbackFilter === 'needs-response' ? 'is-active' : ''} onClick={() => setFeedbackFilter('needs-response')}>Needs response <span>{counts.needsResponse}</span></button>
        <button type="button" role="tab" aria-selected={feedbackFilter === 'responded'} className={feedbackFilter === 'responded' ? 'is-active' : ''} onClick={() => setFeedbackFilter('responded')}>Responded <span>{counts.responded}</span></button>
      </div>
      {loading ? <p className="admin-empty-message">Loading feedback reports…</p> : visible.length ? <div className="admin-feedback-list">{visible.map(item => <FeedbackReport key={item.feedbackId} item={item} onSave={saveResponse} onComplete={completeFeedback} response={replyDrafts[item.feedbackId] || ''} setResponse={value => setReplyDrafts(current => ({ ...current, [item.feedbackId]: value }))} saving={savingId === item.feedbackId} />)}</div> : <p className="admin-empty-message is-empty-state">{searched.length === 0 ? (query ? 'No feedback reports match your search.' : 'No user feedback has been submitted.') : 'No feedback reports in this filter.'}</p>}
    </section>
  </div>
}

function legacyThread(item) {
  return item.adminResponse?.trim() ? [{ senderRole: 'Admin', senderName: 'Admin', message: item.adminResponse, sentAt: item.respondedAt || item.dateSubmitted }] : []
}

function FeedbackReport({ item, onSave, onComplete, response, setResponse, saving }) {
  const thread = item.messages?.length ? item.messages : legacyThread(item)
  const canComplete = item.feedbackStatus === 'AwaitingUser' && thread.at(-1)?.senderRole === 'Admin'
  const messageLines = (item.message || '').split('\n')
  const experienceLine = messageLines.find(line => /^Overall experience:\s*/i.test(line))
  const cleanlinessLine = messageLines.find(line => /^Cleanliness:\s*/i.test(line))
  const comment = messageLines.filter(line => !/^Overall experience:\s*/i.test(line) && !/^Cleanliness:\s*/i.test(line)).join('\n').trim()
  return <article className="admin-feedback-card">
    <header className="admin-feedback-card-heading">
      <div><strong>{item.userName || 'User'}</strong><small>{item.bookingTitle || (item.bookingId ? `Booking #${item.bookingId}` : 'Facility feedback')}</small></div>
      <div className="admin-feedback-badges"><span>{item.rating}/5</span><span>{feedbackStatusLabel(item.feedbackStatus)}</span></div>
    </header>
    <div className="admin-feedback-card-body">
      <div className="admin-feedback-card-content">
        <strong>{item.feedbackType}</strong>
        {(experienceLine || cleanlinessLine) && <dl className="admin-feedback-ratings">
          {experienceLine && <div><dt>Overall experience</dt><dd>{experienceLine.replace(/^Overall experience:\s*/i, '')}</dd></div>}
          {cleanlinessLine && <div><dt>Cleanliness</dt><dd>{cleanlinessLine.replace(/^Cleanliness:\s*/i, '')}</dd></div>}
        </dl>}
        {comment && <p className="admin-feedback-comment">{comment}</p>}
        {item.photoPaths?.length > 0 && <div className="admin-feedback-photos">{item.photoPaths.map((path, index) => <ProfilePhotoViewer key={`${path}-${index}`} src={path} alt={`Feedback attachment ${index + 1}`} className="admin-feedback-photo-viewer" />)}</div>}
      </div>
      <div className="admin-feedback-response">
        <div className="admin-feedback-response-heading"><strong>Conversation</strong><span>{feedbackStatusHint(item.feedbackStatus)}</span></div>
        <div className="admin-feedback-thread" aria-label="Feedback conversation">
          <div className="admin-feedback-thread-message is-submitter"><strong>{item.userName || 'User'} <small>Feedback</small></strong><p>{comment || item.message}</p><time>{formatFeedbackDate(item.dateSubmitted)}</time></div>
          {thread.map((message, index) => <div key={message.feedbackMessageId || `${message.senderRole}-${index}`} className={`admin-feedback-thread-message ${message.senderRole === 'Admin' ? 'is-admin' : 'is-submitter'}`}><strong>{message.senderName || (message.senderRole === 'Admin' ? 'Admin' : item.userName || 'User')} <small>{message.senderRole === 'Admin' ? 'Admin' : 'User'}</small></strong><p>{message.message}</p><time>{formatFeedbackDate(message.sentAt)}</time></div>)}
        </div>
        {item.feedbackStatus === 'Completed' && <p className="admin-feedback-response-hint">This conversation is completed. Sending another reply reopens it.</p>}
          <label className="admin-feedback-response-label" htmlFor={`feedback-response-${item.feedbackId}`}>Send a reply</label>
          <textarea id={`feedback-response-${item.feedbackId}`} rows="3" maxLength={4000} value={response} onChange={event => setResponse(event.target.value)} placeholder="Write a reply to the user" />
          <div className="admin-feedback-thread-actions"><button className="admin-review-button" type="button" onClick={() => onSave(item, response)} disabled={saving || !response.trim()}>{saving ? 'Sending…' : 'Send reply'}</button>{canComplete && <button className="admin-review-button is-secondary" type="button" onClick={() => onComplete(item)} disabled={saving}>Mark completed</button>}</div>
      </div>
    </div>
  </article>
}

function feedbackStatusLabel(status) {
  return ({ Visible: 'New', Reviewed: 'Needs admin reply', AwaitingAdmin: 'Needs admin reply', AwaitingUser: 'Awaiting user', Completed: 'Completed' })[status] || status
}
function feedbackStatusHint(status) {
  return ({ Visible: 'Needs admin reply', Reviewed: 'Needs admin reply', AwaitingAdmin: 'Your reply is needed', AwaitingUser: 'Waiting for the user', Completed: 'Completed' })[status] || status
}
function formatFeedbackDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString()
}
