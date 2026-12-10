import { useEffect, useState } from 'react'
import { apiRequest } from '../../services/authApi'

function Metric({ title, value, note }) { return <article className="admin-metric-card metric-green"><span>{title}</span><strong>{value}</strong><small>{note}</small></article> }

export default function AdminAnalyticsPage({ query = '' }) {
  const [range, setRange] = useState('month')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    const now = new Date()
    const from = new Date(now)
    if (range === 'week') from.setDate(now.getDate() - 6)
    else if (range === 'semester') from.setMonth(now.getMonth() - 5, 1)
    else from.setDate(1)
    const date = value => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
    setLoading(true); setError('')
    apiRequest(`/admin/analytics?from=${date(from)}&to=${date(now)}`)
      .then(result => { if (active) setData(result) })
      .catch(problem => { if (active) setError(problem.message || 'Could not load reports.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [range])
  const maxMonthly = Math.max(1, ...(data?.monthly || []).map(row => row.count))
  return <div className="admin-analytics-page">
    <div className="admin-report-toolbar"><div className="admin-date-ranges"><button className={range === 'week' ? 'is-active' : ''} type="button" onClick={() => setRange('week')}>This Week</button><button className={range === 'month' ? 'is-active' : ''} type="button" onClick={() => setRange('month')}>This Month</button><button className={range === 'semester' ? 'is-active' : ''} type="button" onClick={() => setRange('semester')}>Last 6 Months</button></div><button className="admin-outline-button" type="button" onClick={() => window.print()}><i className="fa-solid fa-print" aria-hidden="true" /> Print report</button></div>
    {error && <p className="admin-organization-message is-error" role="alert">{error}</p>}
    <section className="admin-analytics-metrics"><Metric title="Bookings in range" value={loading ? '…' : (data?.totalBookings ?? 0)} note="Submitted booking records"/><Metric title="Approval rate" value={loading ? '…' : `${data?.approvalRate ?? 0}%`} note="Approved, confirmed, ready, or completed"/><Metric title="Awaiting decision" value={loading ? '…' : (data?.pendingCount ?? 0)} note="Submitted, under review, or correction requested"/><Metric title="Most active organization" value={loading ? '…' : data?.topOrganizations?.[0]?.organizationName || '—'} note={data?.topOrganizations?.[0] ? `${data.topOrganizations[0].count} booking(s) in range` : 'No organization bookings in range'}/></section>
    <div className="admin-analytics-charts"><section className="admin-card admin-monthly-chart"><header className="admin-card-heading"><div><h2>Bookings over time</h2><p>Live totals from KalampusanDB</p></div></header>{loading ? <p className="admin-empty-message">Loading report…</p> : data?.monthly?.length ? <div className="admin-month-bars">{data.monthly.map(row => <div key={`${row.year}-${row.month}`}><span>{row.count}</span><i style={{ height: `${Math.max(5, row.count / maxMonthly * 100)}%` }} /><small>{new Date(row.year, row.month - 1, 1).toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}</small></div>)}</div> : <p className="admin-empty-message is-empty-state">No bookings in this period.</p>}</section>
      <section className="admin-card admin-category-chart"><header className="admin-card-heading"><div><h2>Booking statuses</h2><p>Current decisions within the selected range</p></div></header>{loading ? <p className="admin-empty-message">Loading report…</p> : data?.statusCounts?.length ? <ul className="admin-status-report">{data.statusCounts.filter(row => `${row.status}`.toLowerCase().includes(query.toLowerCase())).map(row => <li key={row.status}><span>{row.status}</span><strong>{row.count}</strong></li>)}</ul> : <p className="admin-empty-message is-empty-state">No booking status data.</p>}</section></div>
    <section className="admin-card admin-top-slots-card"><header className="admin-card-heading"><div><h2>Most active organizations</h2><p>Ranked by submitted bookings in the selected range.</p></div></header>{loading ? <p className="admin-empty-message">Loading report…</p> : data?.topOrganizations?.length ? <div className="admin-table-scroll"><table className="admin-top-slots-table"><thead><tr><th>Rank</th><th>Organization</th><th>Bookings</th></tr></thead><tbody>{data.topOrganizations.filter(row => row.organizationName.toLowerCase().includes(query.toLowerCase())).map((row, index) => <tr key={row.organizationName}><td>{index + 1}</td><td>{row.organizationName}</td><td>{row.count}</td></tr>)}</tbody></table></div> : <p className="admin-empty-message is-empty-state">No organization bookings in this period.</p>}</section>
  </div>
}
