import { useState } from 'react'
import {
  useDroppable
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import CardItem from './CardItem'
import api from '../lib/api'
import { useBoard } from '../contexts/BoardContext'
import toast from 'react-hot-toast'
import './KanbanColumn.css'

export default function KanbanColumn({ column, searchQuery, onCardClick }) {
  const { createCard } = useBoard()
  const [editingTitle, setEditingTitle] = useState(false)
  const [titleValue, setTitleValue] = useState(column.title)
  const [addingCard, setAddingCard] = useState(false)
  const [newCardTitle, setNewCardTitle] = useState('')
  const [showMenu, setShowMenu] = useState(false)

  const { setNodeRef, isOver } = useDroppable({ id: column._id })

  const cards = column.cards || []

  const handleTitleSave = async () => {
    if (!titleValue.trim() || titleValue === column.title) {
      setTitleValue(column.title)
      setEditingTitle(false)
      return
    }
    try {
      await api.patch(`/boards/${column.boardId}/columns/${column._id}`, { title: titleValue.trim() })
      setEditingTitle(false)
    } catch {
      toast.error('Failed to update column title')
      setTitleValue(column.title)
      setEditingTitle(false)
    }
  }

  const handleAddCard = () => {
    if (!newCardTitle.trim()) return
    createCard({ columnId: column._id, title: newCardTitle.trim() })
    setNewCardTitle('')
    setAddingCard(false)
  }

  const handleDeleteColumn = async () => {
    setShowMenu(false)
    if (!window.confirm(`Delete "${column.title}" and all its cards?`)) return
    try {
      await api.delete(`/boards/${column.boardId}/columns/${column._id}`)
    } catch {
      toast.error('Failed to delete column')
    }
  }

  const cardCount = cards.length

  return (
    <div className={`kanban-column ${isOver ? 'column-over' : ''}`}>
      <div className="column-header">
        <div className="column-header-left">
          {editingTitle ? (
            <input
              className="column-title-input"
              value={titleValue}
              autoFocus
              onChange={e => setTitleValue(e.target.value)}
              onBlur={handleTitleSave}
              onKeyDown={e => {
                if (e.key === 'Enter') handleTitleSave()
                if (e.key === 'Escape') { setTitleValue(column.title); setEditingTitle(false) }
              }}
            />
          ) : (
            <h3 className="column-title" onDoubleClick={() => setEditingTitle(true)}>
              {column.title}
            </h3>
          )}
          <span className="column-count">{cardCount}</span>
        </div>
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <button className="btn-icon" style={{ padding: 4 }} onClick={() => setAddingCard(true)} title="Add card">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          </button>
          <div className="relative">
            <button className="btn-icon" style={{ padding: 4 }} onClick={() => setShowMenu(!showMenu)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/></svg>
            </button>
            {showMenu && (
              <>
                <div className="menu-backdrop" onClick={() => setShowMenu(false)} />
                <div className="column-menu popover">
                  <button className="menu-item" onClick={() => { setEditingTitle(true); setShowMenu(false) }}>
                    Rename column
                  </button>
                  <button className="menu-item menu-item-danger" onClick={handleDeleteColumn}>
                    Delete column
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="column-body" ref={setNodeRef}>
        <SortableContext
          items={cards.map(c => c._id)}
          strategy={verticalListSortingStrategy}
        >
          {cards.map(card => (
            <CardItem
              key={card._id}
              card={card}
              searchQuery={searchQuery}
              onClick={() => onCardClick(card)}
            />
          ))}
        </SortableContext>

        {cards.length === 0 && (
          <div className="column-empty">
            Drop cards here
          </div>
        )}
      </div>

      {addingCard ? (
        <div className="add-card-form">
          <textarea
            autoFocus
            className="form-input card-textarea"
            placeholder="Card title..."
            value={newCardTitle}
            onChange={e => setNewCardTitle(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleAddCard() }
              if (e.key === 'Escape') { setAddingCard(false); setNewCardTitle('') }
            }}
            rows={2}
          />
          <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary btn-sm" onClick={handleAddCard}>Add card</button>
            <button className="btn btn-ghost btn-sm" onClick={() => { setAddingCard(false); setNewCardTitle('') }}>Cancel</button>
          </div>
        </div>
      ) : (
        <button className="add-card-btn" onClick={() => setAddingCard(true)}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          Add card
        </button>
      )}
    </div>
  )
}
