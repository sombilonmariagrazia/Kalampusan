import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState([])
  const [colleges, setColleges] = useState([])
  const [advisers, setAdvisers] = useState([])
  const [organizationName, setOrganizationName] = useState('')
  const [collegeName, setCollegeName] = useState('')
  const [selectedCollegeId, setSelectedCollegeId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingAdviserOrganizationId, setEditingAdviserOrganizationId] = useState(null)
  const [adviserSelection, setAdviserSelection] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [catalog, users, collegeRows] = await Promise.all([
        apiRequest('/admin/organizations'),
        apiRequest('/admin/users'),
        apiRequest('/admin/colleges'),
      ])
      setOrganizations(Array.isArray(catalog) ? catalog : [])
      const collegeList = Array.isArray(collegeRows) ? collegeRows : []
      setColleges(collegeList)
      setSelectedCollegeId(current => collegeList.some(item => String(item.collegeId) === String(current)) ? current : String(collegeList[0]?.collegeId || ''))
      setAdvisers((Array.isArray(users) ? users : []).filter(user => user.accountType === 'FacultyStaff' && user.accountStatus === 'Active' && user.role === 'Member'))
    } catch (problem) {
      setError(problem.message || 'Could not load the organization catalog.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const addOrganization = async event => {
    event.preventDefault()
    if (saving || !organizationName.trim() || !selectedCollegeId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest('/admin/organizations', { method: 'POST', body: { organizationName: organizationName.trim(), collegeId: Number(selectedCollegeId) } })
      setOrganizationName('')
      setNotice('Organization added. Assign an active faculty adviser so students can request a leadership role.')
      await load()
    } catch (problem) {
      setError(problem.message || 'Could not add this organization.')
    } finally {
      setSaving(false)
    }
  }

  const addCollege = async event => {
    event.preventDefault()
    if (saving || !collegeName.trim()) return
    setSaving(true); setError(''); setNotice('')
    try {
      const college = await apiRequest('/admin/colleges', { method: 'POST', body: { collegeName: collegeName.trim() } })
      setCollegeName('')
      await load()
      setSelectedCollegeId(String(college.collegeId))
      setNotice('College added. You can now add organizations under it.')
    } catch (problem) { setError(problem.message || 'Could not add the college.') }
    finally { setSaving(false) }
  }

  const assignAdviser = async (organizationId, adviserUserId) => {
    if (!adviserUserId) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/admin/organizations/${organizationId}/adviser`, { method: 'PUT', body: { adviserUserId: Number(adviserUserId) } })
      setEditingAdviserOrganizationId(null)
      setAdviserSelection('')
      setNotice('Faculty adviser assigned. Students can now request this organization’s President or Vice President role.')
      await load()
    } catch (problem) {
      setError(problem.message || 'Could not assign the faculty adviser.')
    } finally {
      setSaving(false)
    }
  }

  const editAdviser = organization => {
    setEditingAdviserOrganizationId(organization.organizationId)
    setAdviserSelection(organization.hasActiveAdviser ? String(organization.adviserUserId) : '')
    setError('')
    setNotice('')
  }

  return <div className="admin-organizations-page">
    <header className="admin-organizations-intro">
      <div><p className="workspace-eyebrow">BOOKING ACCESS</p><h2>Organizations & advisers</h2><p>Add the real organizations using the gym and assign an active faculty / staff adviser to each one.</p></div>
      <span className="admin-organizations-count"><strong>{loading ? '…' : organizations.length}</strong><small>organizations</small></span>
    </header>

    {notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}

    <section className="admin-organization-add-grid">
      <form className="admin-card admin-college-add-card" onSubmit={addCollege}>
        <div className="admin-organization-card-intro"><h3>Add a college</h3><p>Colleges are managed separately so organizations can be linked to the right one.</p></div>
        <label className="admin-field"><span>College name</span><input value={collegeName} onChange={event => setCollegeName(event.target.value)} placeholder="e.g. College of Technology" minLength={2} maxLength={150} required disabled={saving} /></label>
        <button className="admin-primary-button" type="submit" disabled={saving || !collegeName.trim()}>{saving ? 'Saving…' : 'Add college'}</button>
      </form>
      <form className="admin-card admin-organization-add-card" onSubmit={addOrganization}>
        <div className="admin-organization-card-intro"><h3>Add an organization</h3><p>Select the college first, then enter the organization name.</p></div>
        <label className="admin-field"><span>College</span><select value={selectedCollegeId} onChange={event => setSelectedCollegeId(event.target.value)} required disabled={saving || !colleges.length}><option value="">{colleges.length ? 'Choose a college' : 'Add a college first'}</option>{colleges.map(college => <option key={college.collegeId} value={college.collegeId}>{college.collegeName}</option>)}</select></label>
        <label className="admin-field"><span>Organization name</span><input value={organizationName} onChange={event => setOrganizationName(event.target.value)} placeholder="e.g. Campus Sports Club" minLength={2} maxLength={150} required disabled={saving} /></label>
        <button className="admin-primary-button" type="submit" disabled={saving || !organizationName.trim() || !selectedCollegeId}>{saving ? 'Saving…' : 'Add organization'}</button>
      </form>
    </section>

    <section className="admin-card admin-organization-list-card">
      <header className="admin-card-heading"><div><h2>Organization catalog</h2><p>Every organization needs an active faculty / staff adviser before students can apply.</p></div><button className="admin-link-button" type="button" onClick={load} disabled={loading}>Refresh</button></header>
      {loading ? <p className="admin-empty-message">Loading organizations…</p> : organizations.length ? <div className="admin-organization-list">
        {organizations.map(organization => {
          const editingAdviser = editingAdviserOrganizationId === organization.organizationId
          return <article className={`admin-organization-row ${editingAdviser ? 'is-editing-adviser' : ''}`} key={organization.organizationId}>
            <span className="admin-organization-icon"><i className="fa-solid fa-people-group" aria-hidden="true" /></span>
            <span className="admin-organization-name"><strong>{organization.organizationName}</strong><small>{organization.adviserName || 'No adviser assigned yet'}</small></span>
            {editingAdviser ? <div className="admin-organization-adviser-control is-editing">
              <label className="admin-field"><span>Active faculty / staff adviser</span><select value={adviserSelection} onChange={event => setAdviserSelection(event.target.value)} disabled={saving || !advisers.length}><option value="">Choose an adviser</option>{advisers.map(adviser => <option key={adviser.userId} value={adviser.userId}>{adviser.fullName} · {adviser.programDepartment || 'Faculty / Staff'}</option>)}</select></label>
              <div className="admin-organization-adviser-actions"><button type="button" className="admin-primary-button" onClick={() => assignAdviser(organization.organizationId, adviserSelection)} disabled={saving || !adviserSelection}>{saving ? 'Saving…' : 'Save'}</button><button type="button" className="admin-organization-cancel-button" onClick={() => { setEditingAdviserOrganizationId(null); setAdviserSelection('') }} disabled={saving}>Cancel</button></div>
            </div> : <button type="button" className="admin-organization-adviser-button" onClick={() => editAdviser(organization)} disabled={!advisers.length}>{organization.hasActiveAdviser ? 'Edit adviser' : 'Assign adviser'}</button>}
            <span className={`admin-organization-status ${organization.hasActiveAdviser ? 'has-adviser' : ''}`}>{organization.hasActiveAdviser ? 'Ready for applications' : 'Needs active adviser'}</span>
          </article>
        })}
      </div> : <p className="admin-empty-message">No organizations have been added yet. Add the organizations that will use the gym.</p>}
    </section>

    <aside className="admin-organization-rules"><strong>Booking access rules</strong><span>Students can have one pending request or one active organization membership at a time. An adviser may approve one President and one Vice President per organization. Only an active, approved President or Vice President can submit an organization booking.</span></aside>
  </div>
}
