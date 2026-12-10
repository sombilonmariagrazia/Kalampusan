export default function AdminSectionNav({ label = 'Page sections', items }) {
  const jumpTo = id => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return <nav className="admin-page-jump-nav" aria-label={label}>
    <span>Jump to</span>
    {items.map(item => <button key={item.id} type="button" onClick={() => jumpTo(item.id)}>{item.label}</button>)}
  </nav>
}
