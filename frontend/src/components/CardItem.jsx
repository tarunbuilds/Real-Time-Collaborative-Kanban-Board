import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { format, isPast, isToday } from 'date-fns'
import './CardItem.css'

function highlightText(text, query) {
  if (!query || !text) return text
  const idx = text.toLowerCase().indexOf(query.toLowerCase())
  if (idx === -1) return text
  return (
    <>
      {text.slice(0, idx)}
      <mark className="search-highlight">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  )
}

export default function CardItem({ card, onClick, searchQuery, isDragging }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging: isSortableDragging
  } = useSortable({ id: card._id })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isSortableDragging ? 0.3 : 1
  }

  const hasDueDate = !!card.dueDate
  const dueDate = hasDueDate ? new Date(card.dueDate) : null
  const isOverdue = hasDueDate && isPast(dueDate) && !isToday(dueDate)
  const isDueToday = hasDueDate && isToday(dueDate)

  const assignees = card.assignees || []

  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`card-item ${isDragging ? 'card-dragging' : ''}`}
      onClick={onClick}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && onClick?.()}
    >
      {card.labels && card.labels.length > 0 && (
        <div className="card-labels">
          {card.labels.slice(0, 4).map((label, i) => (
            <span
              key={i}
              className="card-label"
              style={{
                background: (label.color || '#7c3aed') + '25',
                borderColor: label.color || '#7c3aed',
                color: label.color || '#7c3aed'
              }}
            >
              {label.text}
            </span>
          ))}
        </div>
      )}

      <p className="card-title">{highlightText(card.title, searchQuery)}</p>

      {card.description && (
        <p className="card-desc">
          {highlightText(
            card.description.replace(/#+\s/g, '').slice(0, 80) + (card.description.length > 80 ? '...' : ''),
            searchQuery
          )}
        </p>
      )}

      <div className="card-footer">
        <div className="card-meta">
          {hasDueDate && (
            <span className={`card-due ${isOverdue ? 'due-overdue' : isDueToday ? 'due-today' : ''}`}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              {format(dueDate, 'MMM d')}
            </span>
          )}
          {card.description && (
            <span className="card-has-desc" title="Has description">
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/></svg>
            </span>
          )}
        </div>

        {assignees.length > 0 && (
          <div className="card-assignees">
            {assignees.slice(0, 3).map((user, i) => (
              <div
                key={user._id || i}
                className="avatar avatar-sm card-assignee-avatar"
                style={{
                  background: user.avatarColor || '#7c3aed',
                  marginLeft: i > 0 ? -8 : 0,
                  zIndex: assignees.length - i
                }}
                title={user.displayName}
              >
                {(user.displayName || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
              </div>
            ))}
            {assignees.length > 3 && (
              <div className="avatar avatar-sm card-assignee-avatar" style={{ background: '#374151', marginLeft: -8 }}>
                +{assignees.length - 3}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
