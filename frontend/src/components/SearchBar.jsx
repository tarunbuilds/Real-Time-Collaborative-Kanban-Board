import { useRef, useEffect } from 'react'
import './SearchBar.css'

export default function SearchBar({ query, onChange, onClose }) {
  const inputRef = useRef(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  return (
    <div className="search-bar">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
        <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
      </svg>
      <input
        ref={inputRef}
        type="text"
        className="search-input"
        placeholder="Search cards by title or description..."
        value={query}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => e.key === 'Escape' && onClose()}
      />
      {query && (
        <button className="search-clear" onClick={() => onChange('')}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      )}
      <button className="btn btn-ghost btn-sm" onClick={onClose}>Close</button>
    </div>
  )
}
