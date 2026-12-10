import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'
import RefreshIconButton from '../../components/RefreshIconButton'

export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState([])
  const [colleges, setColleges] = useState([])
  const [advisers, setAdvisers] = useState([])
  const [adviserApplications, setAdviserApplications] = useState([])
  const [approvedAdviserApplications, setApprovedAdviserApplications] = useState([])
  const [organizationName, setOrganizationName] = useState('')
  const [organizationScope, setOrganizationScope] = useState('CollegeBased')
  const [collegeName, setCollegeName] = useState('')
  const [selectedCollegeId, setSelectedCollegeId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [editingAdviserOrganizationId, setEditingAdviserOrganizationId] = useState(null)
  const [adviserSelection, setAdviserSelection] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [catalog, users, collegeRows, pendingApplications, approvedApplications] = await Promise.all([
        apiRequest('/admin/organizations'),
        apiRequest('/admin/users'),
        apiRequest('/admin/colleges'),
        apiRequest('/admin/organizations/adviser-requests'),
        apiRequest('/admin/organizations/approved-adviser-applications'),
      ])
      setOrganizations(Array.isArray(catalog) ? catalog : [])
      setAdviserApplications(Array.isArray(pendingApplications) ? pendingApplications : [])
      setApprovedAdviserApplications(Array.isArray(approvedApplications) ? approvedApplications : [])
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
    if (saving || !organizationName.trim() || (organizationScope === 'CollegeBased' && !selectedCollegeId)) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest('/admin/organizations', { method: 'POST', body: { organizationName: organizationName.trim(), organizationScope, collegeId: organizationScope === 'CollegeBased' ? Number(selectedCollegeId) : null } })
      setOrganizationName('')
      setOrganizationScope('CollegeBased')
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
    if (!Array.isArray(adviserUserId)) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest(`/admin/organizations/${organizationId}/advisers`, { method: 'PUT', body: { adviserUserIds: adviserUserId } })
      setEditingAdviserOrganizationId(null)
      setAdviserSelection([])
      setNotice('Faculty adviser assignments updated. Students can request this organization’s President or Vice President role when at least one active adviser is assigned.')
      await load()
    } catch (problem) {
      setError(problem.message || 'Could not assign the faculty adviser.')
    } finally {
      setSaving(false)
    }
  }

  const decideAdviserApplication = async (application, decision) => {
    setSaving(true); setError(''); setNotice('')
    try {
      await apiRequest(`/admin/organizations/adviser-requests/${application.membershipRequestId}/decision`, { method: 'POST', body: { decision } })
      setNotice(decision === 'approve' ? 'Faculty application approved. The applicant is now listed for adviser assignment in this organization.' : 'Faculty adviser application rejected.')
      await load()
    } catch (problem) { setError(problem.message || 'Could not review this faculty adviser application.') }
    finally { setSaving(false) }
  }

  const editAdviser = organization => {
    setEditingAdviserOrganizationId(organization.organizationId)
    setAdviserSelection((organization.adviserUserIds || []).map(Number))
    setError('')
    setNotice('')
  }

  return <div className="admin-organizations-page">
    <header className="admin-organizations-intro">
      <div><p className="workspace-eyebrow">BOOKING ACCESS</p><h2>Organizations & advisers</h2><p>Add the real organizations using the gym and assign up to five approved, active faculty / staff advisers to each one.</p></div>
      <span className="admin-organizations-count"><strong>{loading ? '…' : organizations.length}</strong><small>organizations</small></span>
    </header>

    {notice && <p className="admin-organization-message is-success" role="status">{notice}</p>}
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}

    <section className="admin-organization-add-grid">
      <form className="admin-card admin-college-add-card" onSubmit={addCollege}>
        <div className="admin-organization-card-intro"><h3>Add a college</h3><p>Colleges are managed separately so organizations can be linked to the right one.</p></div>
        <div className="admin-organization-form-fields is-single-field"><label className="admin-field"><span>College name</span><input value={collegeName} onChange={event => setCollegeName(event.target.value)} placeholder="e.g. College of Technology" minLength={2} maxLength={150} required disabled={saving} /></label></div>
        <button className="admin-primary-button" type="submit" disabled={saving || !collegeName.trim()}>{saving ? 'Saving…' : 'Add college'}</button>
      </form>
      <form className="admin-card admin-organization-add-card" onSubmit={addOrganization}>
        <div className="admin-organization-card-intro"><h3>Add an organization</h3><p>Choose whether it belongs to one college or is open across the campus.</p></div>
        <div className={`admin-organization-form-fields ${organizationScope === 'CampusWide' ? 'is-campus-wide' : ''}`}>
          <label className="admin-field is-wide"><span>Organization scope</span><select value={organizationScope} onChange={event => setOrganizationScope(event.target.value)} disabled={saving}><option value="CollegeBased">College-based</option><option value="CampusWide">Campus-wide</option></select></label>
          {organizationScope === 'CollegeBased' && <label className="admin-field"><span>College</span><select value={selectedCollegeId} onChange={event => setSelectedCollegeId(event.target.value)} required disabled={saving || !colleges.length}><option value="">{colleges.length ? 'Choose a college' : 'Add a college first'}</option>{colleges.map(college => <option key={college.collegeId} value={college.collegeId}>{college.collegeName}</option>)}</select></label>}
          <label className={`admin-field ${organizationScope === 'CampusWide' ? 'is-wide' : ''}`}><span>Organization name</span><input value={organizationName} onChange={event => setOrganizationName(event.target.value)} placeholder="e.g. Supreme Student Government" minLength={2} maxLength={150} required disabled={saving} /></label>
        </div>
        <button className="admin-primary-button" type="submit" disabled={saving || !organizationName.trim() || (organizationScope === 'CollegeBased' && !selectedCollegeId)}>{saving ? 'Saving…' : 'Add organization'}</button>
      </form>
    </section>

    <section className="admin-card admin-organization-list-card">
      <header className="admin-card-heading"><div><h2>Faculty adviser applications</h2><p>Review faculty and staff requests to become an adviser for an organization.</p></div></header>
      {loading ? <p className="admin-empty-message">Loading adviser applications…</p> : adviserApplications.length ? <div className="admin-organization-list">
        {adviserApplications.map(application => <article className="admin-organization-row admin-adviser-application-row" key={application.membershipRequestId}>
          <span className="admin-organization-icon"><i className="fa-solid fa-user-tie" aria-hidden="true" /></span>
          <span className="admin-organization-name"><strong>{application.facultyName}</strong><small>{application.email} · {application.programDepartment || 'Faculty / Staff'}</small></span>
          <span className="admin-organization-name"><strong>{application.organizationName}</strong><small>Requested {new Date(application.requestedAtUtc).toLocaleDateString()}</small></span>
          <div className="admin-organization-adviser-actions"><button type="button" className="admin-primary-button" onClick={() => decideAdviserApplication(application, 'approve')} disabled={saving}>{saving ? 'Saving…' : 'Approve'}</button><button type="button" className="admin-organization-cancel-button" onClick={() => decideAdviserApplication(application, 'reject')} disabled={saving}>Reject</button></div>
        </article>)}
      </div> : <p className="admin-empty-message is-empty-state">No faculty adviser applications are waiting for review.</p>}
    </section>

    <section className="admin-card admin-organization-list-card">
      <header className="admin-card-heading"><div><h2>Organization catalog</h2><p>Every organization needs at least one active faculty / staff adviser before students can apply. Assign up to five approved applicants.</p></div><RefreshIconButton label="Refresh organizations" onClick={load} disabled={loading} /></header>
      {loading ? <p className="admin-empty-message">Loading organizations…</p> : organizations.length ? <div className="admin-organization-list">
        {organizations.map(organization => {
          const editingAdviser = editingAdviserOrganizationId === organization.organizationId
          const approvedApplicants = approvedAdviserApplications.filter(application => application.organizationId === organization.organizationId)
          const availableAdvisers = [...approvedApplicants.map(application => ({ userId: application.facultyUserId, fullName: application.facultyName, programDepartment: application.programDepartment })), ...(organization.advisers || []).filter(adviser => !approvedApplicants.some(application => application.facultyUserId === adviser.userId))]
          return <article className={`admin-organization-row ${editingAdviser ? 'is-editing-adviser' : ''}`} key={organization.organizationId}>
            <span className="admin-organization-icon"><i className="fa-solid fa-people-group" aria-hidden="true" /></span>
            <span className="admin-organization-name"><strong>{organization.organizationName}</strong><small>{organization.organizationScope === 'CampusWide' ? 'Campus-wide · students from any college may apply' : organization.collegeName || 'College-based'}</small><small>{organization.advisers?.length ? organization.advisers.map(adviser => adviser.fullName).join(', ') : 'No adviser assigned yet'}</small>{approvedApplicants.filter(application => !organization.adviserUserIds?.includes(application.facultyUserId)).map(application => <small key={application.membershipRequestId}>Approved applicant: {application.facultyName} · {application.programDepartment || 'Faculty / Staff'}</small>)}</span>
            {editingAdviser ? <div className="admin-organization-adviser-control is-editing">
              <fieldset className="admin-field admin-organization-adviser-checkboxes" aria-label="Active advisers"><div className="admin-organization-adviser-heading"><strong>Active advisers</strong><small>Choose up to 5</small></div>{availableAdvisers.length ? availableAdvisers.map(adviser => {
                const selectedHere = adviserSelection.includes(adviser.userId)
                const assignedElsewhere = organizations.some(other => other.organizationId !== organization.organizationId && (other.adviserUserIds || []).some(id => Number(id) === Number(adviser.userId)))
                return <label key={adviser.userId} title={assignedElsewhere ? 'Assigned to another organization. Remove and save that assignment before transferring this adviser.' : undefined}><input type="checkbox" checked={selectedHere} onChange={event => setAdviserSelection(current => event.target.checked ? current.length < 5 ? [...current, adviser.userId] : current : current.filter(id => id !== adviser.userId))} disabled={saving || (!selectedHere && (adviserSelection.length >= 5 || assignedElsewhere))} /><span>{adviser.fullName}<small>{adviser.programDepartment || 'Faculty / Staff'}{assignedElsewhere && !selectedHere ? ' · Assigned elsewhere' : ''}</small></span></label>
              }) : <small>No approved applications are available for assignment yet.</small>}<small>Each adviser can be assigned to one organization at a time. To transfer one, remove them from the current organization and save first.</small></fieldset>
              <div className="admin-organization-adviser-actions"><button type="button" className="admin-primary-button" onClick={() => assignAdviser(organization.organizationId, adviserSelection)} disabled={saving || adviserSelection.length > 5}>{saving ? 'Saving…' : 'Save assignments'}</button><button type="button" className="admin-organization-cancel-button" onClick={() => { setEditingAdviserOrganizationId(null); setAdviserSelection([]) }} disabled={saving}>Cancel</button></div>
            </div> : <button type="button" className="admin-organization-adviser-button" onClick={() => editAdviser(organization)} disabled={!advisers.length}>{organization.hasActiveAdviser ? 'Edit adviser' : 'Assign adviser'}</button>}
            <span className={`admin-organization-status ${organization.hasActiveAdviser ? 'has-adviser' : ''}`}>
              <strong>{organization.hasActiveAdviser ? 'Student applications open' : 'Applications paused'}</strong>
              <small>{organization.hasActiveAdviser ? 'Active adviser assigned' : 'Assign an active adviser to open applications'}</small>
            </span>
          </article>
        })}
      </div> : <p className="admin-empty-message is-empty-state">No organizations have been added yet. Add the organizations that will use the gym.</p>}
    </section>

    <aside className="admin-organization-rules"><strong>Booking access rules</strong><span>Students can have one pending request or one active organization membership at a time. An adviser may approve one President and one Vice President per organization. Only an active, approved President or Vice President can submit an organization booking.</span></aside>
  </div>
}
