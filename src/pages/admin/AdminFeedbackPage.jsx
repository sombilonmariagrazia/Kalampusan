import { useCallback, useEffect, useRef, useState } from 'react'
import { apiRequest, fetchApiAsset } from '../../services/authApi'
import ProfilePhotoViewer from '../../components/ProfilePhotoViewer'

export default function AdminFeedbackPage({ query = '' }) {
  const [feedback, setFeedback] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [savingId, setSavingId] = useState(null)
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
      await apiRequest(`/admin/feedback/${item.feedbackId}/response`, { method: 'PUT', body: { response, status: 'Reviewed' } })
      setNotice('Feedback response saved and visible to the user.')
      await load()
      return true
    } catch (problem) {
      setError(problem.message || 'Could not save the feedback response.')
      return false
    } finally {
      setSavingId(null)
    }
  }

  const visible = feedback.filter(item => `${item.userName} ${item.bookingTitle} ${item.feedbackType} ${item.message} ${item.feedbackStatus}`.toLowerCase().includes(query.toLowerCase()))
  return <div className="admin-feedback-page">
    <section className="admin-card admin-feedback-report-card">
      <header className="admin-card-heading">
        <div><h2>Feedback reports</h2><p>Review user ratings, facility comments, and uploaded photos. Respond here; create maintenance work separately when a repair is needed.</p></div>
        <button className="admin-link-button" type="button" onClick={load} disabled={loading}>Refresh</button>
      </header>
      {error && <p className="admin-feedback-message is-error" role="alert">{error}</p>}
      {notice && <p className="admin-feedback-message is-success" role="status">{notice}</p>}
      {loading ? <p className="admin-empty-message">Loading feedback reports…</p> : visible.length ? <div className="admin-feedback-list">{visible.map(item => <FeedbackReport key={item.feedbackId} item={item} onSave={saveResponse} saving={savingId === item.feedbackId} />)}</div> : <p className="admin-empty-message">{query ? 'No feedback reports match your search.' : 'No user feedback has been submitted.'}</p>}
    </section>
  </div>
}

function FeedbackReport({ item, onSave, saving }) {
  const [response, setResponse] = useState('')
  const save = async () => {
    if (await onSave(item, response)) setResponse('')
  }
  return <article className="admin-feedback-card">
    <header className="admin-feedback-card-heading">
      <div><strong>{item.userName || 'User'}</strong><small>{item.bookingTitle || (item.bookingId ? `Booking #${item.bookingId}` : 'Facility feedback')}</small></div>
      <div className="admin-feedback-badges"><span>{item.rating}/5</span><span>{item.feedbackStatus}</span></div>
    </header>
    <div className="admin-feedback-card-content">
      <strong>{item.feedbackType}</strong><p>{item.message}</p>
      {item.photoPaths?.length > 0 && <div className="admin-feedback-photos">{item.photoPaths.map((path, index) => <ProfilePhotoViewer key={`${path}-${index}`} src={path} alt={`Feedback attachment ${index + 1}`} className="admin-feedback-photo-viewer" />)}</div>}
    </div>
    {item.adminResponse && <p className="admin-feedback-saved-response"><strong>Previous response:</strong> {item.adminResponse}</p>}
    <div className="admin-feedback-response">
      <label htmlFor={`feedback-response-${item.feedbackId}`}>Admin response</label>
      <textarea id={`feedback-response-${item.feedbackId}`} rows="3" value={response} onChange={event => setResponse(event.target.value)} placeholder="Write a response visible to the user" />
      <button className="admin-review-button" type="button" onClick={save} disabled={saving || !response.trim()}>{saving ? 'Saving…' : item.adminResponse ? 'Update response' : 'Save response'}</button>
    </div>
  </article>
}
