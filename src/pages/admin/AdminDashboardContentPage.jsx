import { useCallback, useEffect, useMemo, useState } from 'react'
import { apiRequest, fetchApiAsset } from '../../services/authApi'
import RefreshIconButton from '../../components/RefreshIconButton'
import ProfilePhotoViewer from '../../components/ProfilePhotoViewer'
import '../../styles/AdminDashboardContent.css'

const blankForm = () => ({ title: '', description: '', altText: '', targetAudience: 'All', displayOrder: 0, startsAtUtc: '', expiresAtUtc: '', isActive: true, imageDataUrl: '', imageName: '' })
const audienceNames = { All: 'All users', Student: 'Students', FacultyStaff: 'Faculty / Staff', Outsider: 'Outsiders' }
const localDateTime = value => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const utcDateTime = value => value ? new Date(value).toISOString() : null

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Could not read that image. Please choose it again.'))
    reader.readAsDataURL(file)
  })
}

export default function AdminDashboardContentPage({ preview = false }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(!preview)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(blankForm)
  const [formError, setFormError] = useState('')

  const load = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setLoadError('')
    try {
      const records = await apiRequest('/admin/dashboard-highlights')
      const withImages = await Promise.all((Array.isArray(records) ? records : []).map(async item => {
        try { return { ...item, imageUrl: await fetchApiAsset(`/admin/dashboard-highlights/${item.dashboardHighlightId}/image`) } }
        catch { return { ...item, imageUrl: '' } }
      }))
      setItems(withImages)
    } catch (error) {
      setLoadError(error.message || 'Could not load dashboard content.')
    } finally { setLoading(false) }
  }, [preview])

  useEffect(() => { load() }, [load])
  useEffect(() => () => items.forEach(item => { if (item.imageUrl?.startsWith('blob:')) URL.revokeObjectURL(item.imageUrl) }), [items])

  const closeForm = () => { setFormOpen(false); setEditingId(null); setForm(blankForm); setFormError('') }
  useEffect(() => {
    if (!formOpen) return undefined
    const closeOnEscape = event => {
      if (event.key === 'Escape') {
        setFormOpen(false); setEditingId(null); setForm(blankForm); setFormError('')
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [formOpen])
  const beginCreate = () => { setEditingId(null); setForm(blankForm()); setFormError(''); setNotice(''); setFormOpen(true) }
  const beginEdit = item => {
    setEditingId(item.dashboardHighlightId)
    setForm({ title: item.title, description: item.description || '', altText: item.altText, targetAudience: item.targetAudience, displayOrder: item.displayOrder, startsAtUtc: localDateTime(item.startsAtUtc), expiresAtUtc: localDateTime(item.expiresAtUtc), isActive: item.isActive, imageDataUrl: '', imageName: '' })
    setFormError(''); setNotice(''); setFormOpen(true)
  }
  const submit = async event => {
    event.preventDefault()
    setFormError(''); setNotice('')
    if (!editingId && !form.imageDataUrl) { setFormError('Choose an image for this dashboard highlight.'); return }
    setSaving(true)
    try {
      const payload = { title: form.title.trim(), description: form.description.trim(), altText: form.altText.trim(), targetAudience: form.targetAudience, displayOrder: Number(form.displayOrder), startsAtUtc: utcDateTime(form.startsAtUtc), expiresAtUtc: utcDateTime(form.expiresAtUtc), isActive: form.isActive, imageDataUrl: form.imageDataUrl || null }
      await apiRequest(editingId ? `/admin/dashboard-highlights/${editingId}` : '/admin/dashboard-highlights', { method: editingId ? 'PUT' : 'POST', body: payload })
      closeForm()
      setNotice(editingId ? 'Dashboard content updated.' : 'Dashboard content added.')
      await load()
    } catch (error) { setFormError(error.message || 'Could not save dashboard content.') }
    finally { setSaving(false) }
  }
  const toggleActive = async item => {
    setNotice('')
    try {
      await apiRequest(`/admin/dashboard-highlights/${item.dashboardHighlightId}`, { method: 'PUT', body: { title: item.title, description: item.description || '', altText: item.altText, targetAudience: item.targetAudience, displayOrder: item.displayOrder, startsAtUtc: item.startsAtUtc, expiresAtUtc: item.expiresAtUtc, isActive: !item.isActive, imageDataUrl: null } })
      setNotice(item.isActive ? 'Dashboard content hidden from users.' : 'Dashboard content is active for its audience.')
      await load()
    } catch (error) { setNotice(error.message || 'Could not update dashboard content.') }
  }
  const orderedItems = useMemo(() => [...items].sort((a, b) => a.displayOrder - b.displayOrder || a.dashboardHighlightId - b.dashboardHighlightId), [items])
  const onImageChange = async event => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setFormError('Choose a PNG, JPG, or WebP image up to 8 MB.')
      event.target.value = ''
      return
    }
    try { const imageDataUrl = await readImage(file); setForm(current => ({ ...current, imageDataUrl, imageName: file.name })); setFormError('') }
    catch (error) { setFormError(error.message) }
  }

  return <div className="admin-highlights-page">
    <section className="admin-highlights-intro">
      <div><span className="admin-highlights-eyebrow">USER DASHBOARD</span><h2>Dashboard content</h2><p>Choose the photos and messages regular users see in the dashboard carousel.</p></div>
      <div className="admin-highlights-intro-actions"><RefreshIconButton label="Refresh dashboard content" onClick={load} disabled={loading || preview} /><button className="admin-highlights-primary" type="button" onClick={beginCreate} disabled={preview}><span aria-hidden="true">＋</span> Add content</button></div>
    </section>
    {notice && <p className="admin-highlights-notice" role="status">{notice}</p>}
    {preview && <div className="admin-highlights-empty">Dashboard content management is available in the live Admin workspace.</div>}
    {formOpen && <div className="admin-highlights-modal-backdrop" role="presentation">
      <form className="admin-highlights-form" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="admin-highlights-form-title">
      <div className="admin-highlights-form-heading"><div><h3 id="admin-highlights-form-title">{editingId ? 'Edit dashboard content' : 'Add dashboard content'}</h3><p>Images only · PNG, JPG, or WebP · Up to 8 MB</p></div><button type="button" className="admin-highlights-close" aria-label="Close form" onClick={closeForm}>×</button></div>
      {formError && <p className="admin-highlights-error" role="alert">{formError}</p>}
      <div className="admin-highlights-fields">
        <label>Title<input required maxLength="160" value={form.title} onChange={event => setForm(current => ({ ...current, title: event.target.value }))} /></label>
        <label>Short description<input maxLength="500" value={form.description} onChange={event => setForm(current => ({ ...current, description: event.target.value }))} /></label>
        <label className="is-wide">Image description for accessibility<input required maxLength="250" value={form.altText} onChange={event => setForm(current => ({ ...current, altText: event.target.value }))} /></label>
        <label>Show to<select value={form.targetAudience} onChange={event => setForm(current => ({ ...current, targetAudience: event.target.value }))}>{Object.entries(audienceNames).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Display order<input type="number" min="0" max="1000" value={form.displayOrder} onChange={event => setForm(current => ({ ...current, displayOrder: event.target.value }))} /></label>
        <label>Starts (optional)<input type="datetime-local" value={form.startsAtUtc} onChange={event => setForm(current => ({ ...current, startsAtUtc: event.target.value }))} /></label>
        <label>Expires (optional)<input type="datetime-local" value={form.expiresAtUtc} onChange={event => setForm(current => ({ ...current, expiresAtUtc: event.target.value }))} /></label>
        <label className="is-wide">Choose image<input required={!editingId} type="file" accept="image/png,image/jpeg,image/webp" onChange={onImageChange} />{form.imageName && <small>Selected: {form.imageName}</small>}</label>
        {(form.imageDataUrl || (editingId && items.find(item => item.dashboardHighlightId === editingId)?.imageUrl)) && <div className="admin-highlights-image-preview"><ProfilePhotoViewer src={form.imageDataUrl || items.find(item => item.dashboardHighlightId === editingId)?.imageUrl} alt={`${form.title || 'Dashboard content'} image preview`} className="admin-highlights-photo-viewer is-preview" /><span>{form.imageName || 'Current image'}</span></div>}
        <label className="admin-highlights-checkbox"><input type="checkbox" checked={form.isActive} onChange={event => setForm(current => ({ ...current, isActive: event.target.checked }))} /> Show this content to its selected audience</label>
      </div>
      <div className="admin-highlights-form-actions"><button type="button" className="admin-highlights-secondary" onClick={closeForm} disabled={saving}>Cancel</button><button type="submit" className="admin-highlights-primary" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Add content'}</button></div>
      </form>
    </div>}
    <section className="admin-highlights-list" aria-labelledby="admin-highlights-list-heading">
      <div className="admin-highlights-list-heading"><div><h3 id="admin-highlights-list-heading">Dashboard carousel</h3><p>Items appear in display order when they are active and within their date range.</p></div><span>{items.length} {items.length === 1 ? 'item' : 'items'}</span></div>
      {loadError && <div className="admin-highlights-error" role="alert">{loadError}<button type="button" onClick={load}>Try again</button></div>}
      {loading ? <div className="admin-highlights-empty">Loading dashboard content…</div> : !orderedItems.length ? <div className="admin-highlights-empty">No dashboard content yet. Add an image to get started.</div> : <div className="admin-highlights-items">{orderedItems.map(item => <article className="admin-highlights-item" key={item.dashboardHighlightId}>
        {item.imageUrl ? <ProfilePhotoViewer src={item.imageUrl} alt={item.altText || item.title || 'Dashboard content'} className="admin-highlights-photo-viewer" /> : <div className="admin-highlights-image-missing">Image unavailable</div>}
        <div className="admin-highlights-item-copy"><div className="admin-highlights-item-title"><h4>{item.title}</h4><span className={`admin-highlights-status${item.isActive && (!item.expiresAtUtc || new Date(item.expiresAtUtc) > new Date()) ? ' is-active' : ''}`}>{!item.isActive ? 'Hidden' : item.expiresAtUtc && new Date(item.expiresAtUtc) <= new Date() ? 'Expired' : 'Active'}</span></div><p>{item.description || 'No description'}</p><div className="admin-highlights-meta"><span>{audienceNames[item.targetAudience] || item.targetAudience}</span><span>Order {item.displayOrder}</span>{item.expiresAtUtc && <span>Ends {new Date(item.expiresAtUtc).toLocaleDateString()}</span>}</div></div>
        <div className="admin-highlights-item-actions"><button className="admin-highlights-secondary" type="button" onClick={() => beginEdit(item)}>Edit</button><button className="admin-highlights-secondary" type="button" onClick={() => toggleActive(item)}>{item.isActive ? 'Hide' : 'Show'}</button></div>
      </article>)}</div>}
    </section>
  </div>
}
