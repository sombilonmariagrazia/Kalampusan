import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

const previewOrganizations = [
  { organizationId: 'p-1', organizationName: 'Campus Sports Club', adviserUserId: 'preview-1', adviserName: 'Faculty adviser assigned', hasActiveAdviser: true },
  { organizationId: 'p-2', organizationName: 'Student Council', adviserUserId: 'preview-2', adviserName: 'Faculty adviser assigned', hasActiveAdviser: true },
]

export default function OrganizationsPage({ preview }) {
  const [organizations, setOrganizations] = useState(() => preview ? previewOrganizations : [])
  const [advisers, setAdvisers] = useState([])
  const [organizationName, setOrganizationName] = useState('')
  const [loading, setLoading] = useState(!preview)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    if (preview) return
    setLoading(true)
    setError('')
    try {
      const [catalog, users] = await Promise.all([
        apiRequest('/admin/organizations'),
        apiRequest('/admin/users'),
      ])
      setOrganizations(Array.isArray(catalog) ? catalog : [])
      setAdvisers((Array.isArray(users) ? users : []).filter(user => user.accountType === 'FacultyStaff' && user.accountStatus === 'Active'))
    } catch (problem) {
      setError(problem.message || 'Could not load the organization catalog.')
    } finally {
      setLoading(false)
    }
  }, [preview])

  useEffect(() => { load() }, [load])

  const addOrganization = async event => {
    event.preventDefault()
    if (preview || saving || !organizationName.trim()) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest('/admin/organizations', { method: 'POST', body: { organizationName: organizationName.trim() } })
      setOrganizationName('')
      setNotice('Organization added. Assign an active faculty adviser so students can request a leadership role.')
      await load()
    } catch (problem) {
      setError(problem.message || 'Could not add this organization.')
    } finally {
      setSaving(false)
    }
  }

  const assignAdviser = async (organizationId, adviserUserId) => {
    if (preview || !adviserUserId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/admin/organizations/${organizationId}/adviser`, { method: 'PUT', body: { adviserUserId: Number(adviserUserId) } })
      setNotice('Faculty adviser assigned. Students can now request this organization’s President or Vice President role.')
      await load()
    } catch (problem) {
      setError(problem.message || 'Could not assign the faculty adviser.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="admin-organizations-page">
    <header className="admin-organizations-intro">
      <div><p className="workspace-eyebrow">BOOKING ACCESS</p><h2>Organizations & advisers</h2><p>Add the real organizations using the gym and assign an active faculty / staff adviser to each one.</p></div>
      <span className="admin-organizations-count"><strong>{loading ? '…' : organizations.length}</strong><small>organizations</small></span>
    </header>

    {notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}

    <section className="admin-card admin-organization-add-card">
      <div><h3>Add an organization</h3><p>Names are managed here, so this list is not limited to example groups or one college.</p></div>
      <form onSubmit={addOrganization}>
        <label className="admin-field"><span>Organization name</span><input value={organizationName} onChange={event => setOrganizationName(event.target.value)} placeholder="e.g. Campus Sports Club" minLength={2} maxLength={150} required disabled={preview || saving} /></label>
        <button className="admin-primary-button" type="submit" disabled={preview || saving || !organizationName.trim()}>{saving ? 'Saving…' : 'Add organization'}</button>
      </form>
    </section>

    <section className="admin-card admin-organization-list-card">
      <header className="admin-card-heading"><div><h2>Organization catalog</h2><p>Every organization needs an active faculty / staff adviser before students can apply.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading || preview}>Refresh</button></header>
      {loading ? <p className="admin-empty-message">Loading organizations…</p> : organizations.length ? <div className="admin-organization-list">
        {organizations.map(organization => <article className="admin-organization-row" key={organization.organizationId}>
          <span className="admin-organization-icon"><i className="fa-solid fa-people-group" aria-hidden="true" /></span>
          <span className="admin-organization-name"><strong>{organization.organizationName}</strong><small>{organization.adviserName || 'No adviser assigned yet'}</small></span>
          <label className="admin-field"><span>{organization.hasActiveAdviser ? 'Change adviser' : 'Assign active adviser'}</span><select value="" onChange={event => assignAdviser(organization.organizationId, event.target.value)} disabled={preview || saving || !advisers.length}><option value="">{advisers.length ? 'Choose active faculty / staff' : 'No active faculty / staff accounts'}</option>{advisers.map(adviser => <option key={adviser.userId} value={adviser.userId}>{adviser.fullName} · {adviser.programDepartment || 'Faculty / Staff'}</option>)}</select></label>
          <span className={`admin-organization-status ${organization.hasActiveAdviser ? 'has-adviser' : ''}`}>{organization.hasActiveAdviser ? 'Ready for applications' : 'Needs active adviser'}</span>
        </article>)}
      </div> : <p className="admin-empty-message">No organizations have been added yet. Add the organizations that will use the gym.</p>}
      {preview && <p className="admin-section-note">Preview entries are examples only. Create the real organization list after leaving preview mode.</p>}
    </section>

    <aside className="admin-organization-rules"><strong>Booking access rules</strong><span>Students can have one pending request or one active organization membership at a time. An adviser may approve one President and one Vice President per organization. Only an active, approved President or Vice President can submit an organization booking.</span></aside>
  </div>
}
