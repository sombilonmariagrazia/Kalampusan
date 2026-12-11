import { useEffect, useMemo, useRef, useState } from 'react'
import { apiRequest } from '../services/authApi'

export default function WorkspaceSearch({ role, sections, onNavigate, value = '', onChange, preview = false, className = '' }) {
  const [matches, setMatches] = useState([])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [loading, setLoading] = useState(false)
  const wrapRef = useRef(null)
  const inputRef = useRef(null)
  const normalized = value.trim()

  useEffect(() => {
    if (preview || normalized.length < 2) { setMatches([]); setLoading(false); return undefined }
    let active = true
    setMatches([])
    setLoading(true)
    const timer = window.setTimeout(() => {
      apiRequest(`/search?q=${encodeURIComponent(normalized)}`)
        .then(rows => { if (active) setMatches(Array.isArray(rows) ? rows : []) })
        .catch(() => { if (active) setMatches([]) })
        .finally(() => { if (active) setLoading(false) })
    }, 220)
    return () => { active = false; window.clearTimeout(timer) }
  }, [normalized, preview])

  const suggestions = useMemo(() => {
    if (!normalized) return []
    const term = normalized.toLocaleLowerCase()
    const pageMatches = (sections || []).filter(section => section.label.toLocaleLowerCase().includes(term))
      .map(section => ({ title: section.label, detail: `Open ${section.label}`, section: section.id, category: 'Page' }))
    const seen = new Set()
    return [...matches, ...pageMatches].filter(item => {
      const key = `${item.section}:${item.entityId || item.title}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }).slice(0, 8)
  }, [matches, normalized, sections])

  const choose = item => {
    setOpen(false)
    onNavigate?.(item.section)
    inputRef.current?.blur()
  }

  const handleKeyDown = event => {
    if (event.key === 'Escape') { setOpen(false); return }
    if (!suggestions.length) return
    if (event.key === 'ArrowDown') { event.preventDefault(); setActiveIndex(index => (index + 1) % suggestions.length) }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActiveIndex(index => (index - 1 + suggestions.length) % suggestions.length) }
    if (event.key === 'Enter') { event.preventDefault(); choose(suggestions[activeIndex]) }
  }

  return <div className="workspace-search-container" ref={wrapRef}>
    <label className={`workspace-global-search ${className}`}>
      <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
      <input ref={inputRef} id="workspace-global-search" name="workspaceSearch" role="combobox" aria-autocomplete="list" aria-expanded={open && suggestions.length > 0} aria-controls="workspace-search-suggestions" aria-activedescendant={suggestions[activeIndex] ? `workspace-search-option-${activeIndex}` : undefined} aria-label="Search bookings, codes, and pages" value={value} onChange={event => { onChange?.(event.target.value); setOpen(true); setActiveIndex(0) }} onFocus={() => setOpen(true)} onBlur={() => window.setTimeout(() => setOpen(false), 120)} onKeyDown={handleKeyDown} placeholder="Search bookings, codes, pages..." />
    </label>
    {open && normalized.length > 0 && <div className="workspace-search-suggestions" id="workspace-search-suggestions" role="listbox" aria-label="Search suggestions">
      {suggestions.length ? suggestions.map((item, index) => <button id={`workspace-search-option-${index}`} type="button" role="option" aria-selected={activeIndex === index} key={`${item.category}-${item.section}-${item.entityId || item.title}`} onMouseDown={event => event.preventDefault()} onClick={() => choose(item)} onMouseEnter={() => setActiveIndex(index)}><span className="workspace-search-result-icon"><i className={`fa-solid ${item.category === 'Page' ? 'fa-arrow-right' : item.category === 'Booking' ? 'fa-calendar-check' : item.category === 'Account' ? 'fa-user' : item.category === 'Maintenance' ? 'fa-screwdriver-wrench' : item.category === 'Equipment' ? 'fa-volleyball' : 'fa-bell'}`} aria-hidden="true" /></span><span><strong>{item.title}</strong><small>{item.detail}</small></span><em>{item.category}</em></button>) : <p role="status">{loading ? 'Searching…' : preview ? 'No matching pages in preview.' : normalized.length < 2 ? 'Type at least 2 characters to search.' : 'No matching results.'}</p>}
    </div>}
  </div>
}
