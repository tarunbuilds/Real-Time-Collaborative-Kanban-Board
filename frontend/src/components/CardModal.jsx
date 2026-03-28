import { useState, useEffect, useRef } from 'react'
import ReactMarkdown from 'react-markdown'
import { format } from 'date-fns'
import { useBoard } from '../contexts/BoardContext'
import toast from 'react-hot-toast'
import api from '../lib/api'
import './CardModal.css'

const LABEL_PRESETS = [
  { text: 'Bug', color: '#ef4444' },
  { text: 'Feature', color: '#8b5cf6' },
  { text: 'Improvement', color: '#3b82f6' },
  { text: 'Documentation', color: '#10b981' },
  { text: 'Urgent', color: '#f97316' },
  { text: 'Design', color: '#ec4899' }
]

export default function CardModal({ card: initialCard, onClose, onUpdate }) {
  const { updateCard, deleteCard, sendTyping } = useBoard()
  const [card, setCard] = useState(initialCard)
  const [editingTitle, setEditingTitle] = useState(false)
  const [editingDesc, setEditingDesc] = useState(false)
  const [title, setTitle] = useState(initialCard.title)
  const [description, setDescription] = useState(initialCard.description || '')
  const [dueDate, setDueDate] = useState(initialCard.dueDate ? format(new Date(initialCard.dueDate), 'yyyy-MM-dd') : '')
  const [labels, setLabels] = useState(initialCard.labels || [])
  const [showLabelPicker, setShowLabelPicker] = useState(false)
  const [saving, setSaving] = useState(false)
  const typingTimer = useRef(null)

  useEffect(() => {
    setCard(initialCard)
    setTitle(initialCard.title)
    setDescription(initialCard.description || '')
    setDueDate(initialCard.dueDate ? format(new Date(initialCard.dueDate), 'yyyy-MM-dd') : '')
    setLabels(initialCard.labels || [])
  }, [initialCard._id])

  const savePatch = (patch) => {
    updateCard({ cardId: card._id, patch, currentVersion: card.version })
  }

  const handleTitleSave = () => {
    if (!title.trim()) { setTitle(card.title); setEditingTitle(false); return }
    if (title !== card.title) {
      savePatch({ title })
      setCard(prev => ({ ...prev, title, version: prev.version + 1 }))
    }
    setEditingTitle(false)
  }

  const handleDescSave = () => {
    if (description !== card.description) {
      savePatch({ description })
      setCard(prev => ({ ...prev, description, version: prev.version + 1 }))
    }
    setEditingDesc(false)
  }

  const handleDueDateChange = (val) => {
    setDueDate(val)
    const dueDateValue = val ? new Date(val).toISOString() : null
    savePatch({ dueDate: dueDateValue })
    setCard(prev => ({ ...prev, dueDate: dueDateValue, version: prev.version + 1 }))
  }

  const toggleLabel = (preset) => {
    const hasLabel = labels.some(l => l.text === preset.text)
    const newLabels = hasLabel
      ? labels.filter(l => l.text !== preset.text)
      : [...labels, preset]
    setLabels(newLabels)
    savePatch({ labels: newLabels })
    setCard(prev => ({ ...prev, labels: newLabels, version: prev.version + 1 }))
  }

  const handleDelete = () => {
    if (!window.confirm('Delete this card?')) return
    deleteCard({ cardId: card._id })
    onClose()
  }

  const handleDescTyping = () => {
    if (typingTimer.current) clearTimeout(typingTimer.current)
    sendTyping(card._id)
    typingTimer.current = setTimeout(() => sendTyping(null), 3000)
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal card-modal" onClick={e => e.stopPropagation()}>
        <div className="card-modal-header">
          <div className="card-modal-title-area">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
              <rect x="3" y="3" width="7" height="18" rx="2"/><rect x="14" y="3" width="7" height="11" rx="2"/>
            </svg>
            {editingTitle ? (
              <input
                autoFocus
                className="card-title-input"
                value={title}
                onChange={e => setTitle(e.target.value)}
                onBlur={handleTitleSave}
                onKeyDown={e => { if (e.key === 'Enter') handleTitleSave(); if (e.key === 'Escape') { setTitle(card.title); setEditingTitle(false) } }}
              />
            ) : (
              <h2 className="card-modal-title" onClick={() => setEditingTitle(true)}>{card.title}</h2>
            )}
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn-icon btn btn-danger btn-sm" onClick={handleDelete} title="Delete card">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
            </button>
            <button className="btn-icon" onClick={onClose}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>

        <div className="card-modal-body">
          <div className="card-modal-main">
            <div className="card-section">
              <h4 className="card-section-title">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/></svg>
                Description
              </h4>
              {editingDesc ? (
                <div>
                  <textarea
                    autoFocus
                    className="form-input desc-textarea"
                    value={description}
                    onChange={e => { setDescription(e.target.value); handleDescTyping() }}
                    onBlur={handleDescSave}
                    placeholder="Add a description (supports Markdown)..."
                    rows={6}
                  />
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button className="btn btn-primary btn-sm" onClick={handleDescSave}>Save</button>
                    <button className="btn btn-ghost btn-sm" onClick={() => { setDescription(card.description || ''); setEditingDesc(false) }}>Cancel</button>
                  </div>
                </div>
              ) : (
                <div
                  className={`desc-view ${!card.description ? 'desc-empty' : ''}`}
                  onClick={() => setEditingDesc(true)}
                >
                  {card.description ? (
                    <div className="markdown-body">
                      <ReactMarkdown>{card.description}</ReactMarkdown>
                    </div>
                  ) : (
                    <span>Add a detailed description...</span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="card-modal-sidebar">
            <div className="card-section">
              <h4 className="card-section-title">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>
                Labels
              </h4>
              <div className="labels-list">
                {labels.map((label, i) => (
                  <span
                    key={i}
                    className="label-chip"
                    style={{ background: (label.color || '#7c3aed') + '20', borderColor: label.color, color: label.color }}
                    onClick={() => toggleLabel(label)}
                  >
                    {label.text}
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                  </span>
                ))}
                <button className="add-label-btn" onClick={() => setShowLabelPicker(!showLabelPicker)}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  Add label
                </button>
              </div>
              {showLabelPicker && (
                <div className="label-picker">
                  {LABEL_PRESETS.map(preset => {
                    const active = labels.some(l => l.text === preset.text)
                    return (
                      <button
                        key={preset.text}
                        className={`label-preset ${active ? 'label-preset-active' : ''}`}
                        style={{ '--label-color': preset.color }}
                        onClick={() => toggleLabel(preset)}
                      >
                        <span className="label-dot" style={{ background: preset.color }} />
                        {preset.text}
                        {active && (
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" style={{ marginLeft: 'auto' }}><polyline points="20 6 9 17 4 12"/></svg>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="card-section">
              <h4 className="card-section-title">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                Due Date
              </h4>
              <input
                type="date"
                className="form-input"
                value={dueDate}
                onChange={e => handleDueDateChange(e.target.value)}
                style={{ fontSize: '0.85rem', padding: '8px 10px' }}
              />
              {dueDate && (
                <button
                  className="btn btn-ghost btn-sm"
                  style={{ marginTop: 6, width: '100%' }}
                  onClick={() => handleDueDateChange('')}
                >
                  Remove due date
                </button>
              )}
            </div>

            <div className="card-section">
              <h4 className="card-section-title" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Version: {card.version}
              </h4>
              <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Created {format(new Date(card.createdAt || Date.now()), 'MMM d, yyyy')}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
