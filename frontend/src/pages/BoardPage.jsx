import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { BoardProvider, useBoard } from '../contexts/BoardContext'
import { useAuth } from '../contexts/AuthContext'
import {
  DndContext,
  DragOverlay,
  closestCorners,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors
} from '@dnd-kit/core'
import {
  SortableContext,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates
} from '@dnd-kit/sortable'
import KanbanColumn from '../components/KanbanColumn'
import CardItem from '../components/CardItem'
import CardModal from '../components/CardModal'
import PresenceBar from '../components/PresenceBar'
import SearchBar from '../components/SearchBar'
import './BoardPage.css'

function BoardContent() {
  const { board, columns, setColumns, loading, moveCard, createCard, connected } = useBoard()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [activeCard, setActiveCard] = useState(null)
  const [activeCardColumn, setActiveCardColumn] = useState(null)
  const [selectedCard, setSelectedCard] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearch, setShowSearch] = useState(false)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const handleDragStart = (event) => {
    const { active } = event
    for (const col of columns) {
      const card = (col.cards || []).find(c => c._id === active.id)
      if (card) {
        setActiveCard(card)
        setActiveCardColumn(col)
        break
      }
    }
  }

  const handleDragOver = (event) => {
    const { active, over } = event
    if (!over || active.id === over.id) return

    const activeColIdx = columns.findIndex(c => (c.cards || []).some(card => card._id === active.id))
    const overColIdx = columns.findIndex(c =>
      c._id === over.id || (c.cards || []).some(card => card._id === over.id)
    )

    if (activeColIdx === -1 || overColIdx === -1) return
    if (activeColIdx === overColIdx) return

    setColumns(prev => {
      const next = prev.map(col => ({ ...col, cards: [...(col.cards || [])] }))
      const fromCol = next[activeColIdx]
      const toCol = next[overColIdx]

      const cardIdx = fromCol.cards.findIndex(c => c._id === active.id)
      if (cardIdx === -1) return prev
      const [card] = fromCol.cards.splice(cardIdx, 1)

      const overCardIdx = toCol.cards.findIndex(c => c._id === over.id)
      if (overCardIdx === -1) {
        toCol.cards.push(card)
      } else {
        toCol.cards.splice(overCardIdx, 0, card)
      }

      return next
    })
  }

  const handleDragEnd = (event) => {
    const { active, over } = event
    setActiveCard(null)
    setActiveCardColumn(null)

    if (!over || active.id === over.id) return

    const toColIdx = columns.findIndex(c =>
      c._id === over.id || (c.cards || []).some(card => card._id === over.id)
    )
    const fromColIdx = columns.findIndex(c => (c.cards || []).some(card => card._id === active.id))

    if (toColIdx === -1 || fromColIdx === -1) return

    const toCol = columns[toColIdx]
    const cardInCol = (toCol.cards || []).find(c => c._id === active.id)
    if (!cardInCol) return

    const newPosition = (toCol.cards || []).findIndex(c => c._id === active.id)
    const fromCol = activeCardColumn || columns[fromColIdx]

    moveCard({
      cardId: active.id,
      fromColumnId: fromCol._id,
      toColumnId: toCol._id,
      newPosition,
      currentVersion: cardInCol.version !== undefined ? cardInCol.version : 0
    })
  }

  const getInitials = (name) => name?.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?'

  if (loading) {
    return (
      <div className="page-loading">
        <div className="spinner" style={{ width: 40, height: 40 }} />
        <p className="text-muted">Loading board...</p>
      </div>
    )
  }

  const filteredColumns = searchQuery
    ? columns.map(col => ({
        ...col,
        cards: (col.cards || []).filter(c =>
          c.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (c.description || '').toLowerCase().includes(searchQuery.toLowerCase())
        )
      }))
    : columns

  return (
    <div className="board-page">
      <header className="board-header">
        <div className="board-header-left">
          <button className="btn-icon" onClick={() => navigate('/')} title="Back to dashboard">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 18 9 12 15 6"/></svg>
          </button>
          <h1 className="board-title">{board?.title || 'Board'}</h1>
          <div className={`connection-dot ${connected ? 'connected' : 'disconnected'}`} title={connected ? 'Connected' : 'Reconnecting...'} />
        </div>
        <div className="board-header-right">
          <button className="btn-icon" onClick={() => setShowSearch(!showSearch)} title="Search cards">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </button>
          <PresenceBar />
          <div className="avatar" style={{ background: user?.avatarColor }}>
            {getInitials(user?.displayName)}
          </div>
        </div>
      </header>

      {showSearch && (
        <SearchBar
          query={searchQuery}
          onChange={setSearchQuery}
          onClose={() => { setShowSearch(false); setSearchQuery('') }}
        />
      )}

      <div className="board-content">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragOver={handleDragOver}
          onDragEnd={handleDragEnd}
        >
          <div className="columns-wrapper">
            <SortableContext
              items={filteredColumns.map(c => c._id)}
              strategy={horizontalListSortingStrategy}
            >
              {filteredColumns.map(column => (
                <KanbanColumn
                  key={column._id}
                  column={column}
                  searchQuery={searchQuery}
                  onCardClick={setSelectedCard}
                />
              ))}
            </SortableContext>
            <AddColumnButton boardId={board?._id} />
          </div>

          <DragOverlay>
            {activeCard ? (
              <div className="drag-overlay-card">
                <CardItem card={activeCard} isDragging />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>
      </div>

      {selectedCard && (
        <CardModal
          card={selectedCard}
          onClose={() => setSelectedCard(null)}
          onUpdate={(updatedCard) => {
            setSelectedCard(updatedCard)
          }}
        />
      )}
    </div>
  )
}

function AddColumnButton({ boardId }) {
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [loading, setLoading] = useState(false)

  const handleAdd = async () => {
    if (!title.trim() || !boardId) return
    setLoading(true)
    try {
      const api = (await import('../lib/api')).default
      await api.post(`/boards/${boardId}/columns`, { title: title.trim() })
      setTitle('')
      setAdding(false)
    } catch (err) {
      const toast = (await import('react-hot-toast')).default
      toast.error('Failed to add column')
    } finally {
      setLoading(false)
    }
  }

  if (adding) {
    return (
      <div className="add-column-form">
        <input
          autoFocus
          className="form-input"
          placeholder="Column name"
          value={title}
          onChange={e => setTitle(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') handleAdd()
            if (e.key === 'Escape') setAdding(false)
          }}
        />
        <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          <button className="btn btn-primary btn-sm" onClick={handleAdd} disabled={loading}>
            {loading ? <span className="spinner" /> : 'Add'}
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => setAdding(false)}>Cancel</button>
        </div>
      </div>
    )
  }

  return (
    <button className="add-column-btn" onClick={() => setAdding(true)}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      Add Column
    </button>
  )
}

export default function BoardPage() {
  const { boardId } = useParams()
  return (
    <BoardProvider boardId={boardId}>
      <BoardContent />
    </BoardProvider>
  )
}
