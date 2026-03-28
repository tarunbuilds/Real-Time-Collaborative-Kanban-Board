import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import api from '../lib/api'
import toast from 'react-hot-toast'
import './DashboardPage.css'

const BOARD_GRADIENTS = [
  'linear-gradient(135deg, #7c3aed, #4f46e5)',
  'linear-gradient(135deg, #ec4899, #7c3aed)',
  'linear-gradient(135deg, #3b82f6, #06b6d4)',
  'linear-gradient(135deg, #10b981, #3b82f6)',
  'linear-gradient(135deg, #f97316, #ec4899)',
  'linear-gradient(135deg, #eab308, #f97316)',
]

export default function DashboardPage() {
  const { user, workspaces, activeWorkspace, setActiveWorkspace, logout, refreshWorkspaces } = useAuth()
  const [boards, setBoards] = useState([])
  const [loading, setLoading] = useState(true)
  const [showNewBoard, setShowNewBoard] = useState(false)
  const [showNewWorkspace, setShowNewWorkspace] = useState(false)
  const [showInvite, setShowInvite] = useState(false)
  const [boardTitle, setBoardTitle] = useState('')
  const [wsName, setWsName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('editor')
  const [creating, setCreating] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    if (!activeWorkspace) return
    setLoading(true)
    api.get(`/workspaces/${activeWorkspace._id || activeWorkspace.id}`)
      .then(res => {
        const wsId = res.data.workspace._id || res.data.workspace.id
        return api.get('/boards/workspace/' + wsId).catch(() => ({ data: { boards: [] } }))
      })
      .catch(() => ({ data: { boards: [] } }))
      .finally(() => setLoading(false))

    api.get('/boards?workspaceId=' + (activeWorkspace._id || activeWorkspace.id))
      .then(res => setBoards(res.data.boards || []))
      .catch(() => setBoards([]))
      .finally(() => setLoading(false))
  }, [activeWorkspace])

  const handleCreateBoard = async () => {
    if (!boardTitle.trim()) return
    setCreating(true)
    try {
      const workspaceId = activeWorkspace._id || activeWorkspace.id
      const { data } = await api.post('/boards', { title: boardTitle.trim(), workspaceId })
      setBoards(prev => [...prev, data.board])
      setBoardTitle('')
      setShowNewBoard(false)
      toast.success('Board created!')
    } catch (err) {
      toast.error('Failed to create board')
    } finally {
      setCreating(false)
    }
  }

  const handleCreateWorkspace = async () => {
    if (!wsName.trim()) return
    setCreating(true)
    try {
      const { data } = await api.post('/workspaces', { name: wsName.trim() })
      await refreshWorkspaces()
      setActiveWorkspace(data.workspace)
      setWsName('')
      setShowNewWorkspace(false)
      toast.success('Workspace created!')
    } catch (err) {
      toast.error('Failed to create workspace')
    } finally {
      setCreating(false)
    }
  }

  const handleInvite = async () => {
    if (!inviteEmail.trim()) return
    setCreating(true)
    try {
      const wsId = activeWorkspace._id || activeWorkspace.id
      await api.post(`/workspaces/${wsId}/invite`, { email: inviteEmail.trim(), role: inviteRole })
      setInviteEmail('')
      setShowInvite(false)
      toast.success('Member invited!')
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to invite')
    } finally {
      setCreating(false)
    }
  }

  const getInitials = (name) => name?.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2) || '?'

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <svg width="30" height="30" viewBox="0 0 36 36" fill="none">
            <rect width="36" height="36" rx="10" fill="url(#sg)" />
            <rect x="8" y="8" width="8" height="20" rx="3" fill="white" opacity="0.9" />
            <rect x="20" y="8" width="8" height="12" rx="3" fill="white" opacity="0.7" />
            <rect x="20" y="24" width="8" height="4" rx="2" fill="white" opacity="0.5" />
            <defs>
              <linearGradient id="sg" x1="0" y1="0" x2="36" y2="36">
                <stop stopColor="#7c3aed" />
                <stop offset="1" stopColor="#4f46e5" />
              </linearGradient>
            </defs>
          </svg>
          <span className="sidebar-logo-text">KanFlow</span>
        </div>

        <div className="sidebar-section">
          <p className="sidebar-section-label">Workspaces</p>
          {workspaces.map(ws => (
            <button
              key={ws._id || ws.id}
              className={`sidebar-ws-item ${(activeWorkspace?._id || activeWorkspace?.id) === (ws._id || ws.id) ? 'active' : ''}`}
              onClick={() => setActiveWorkspace(ws)}
            >
              <div
                className="ws-icon"
                style={{ background: `hsl(${(ws.name.charCodeAt(0) * 47) % 360}, 65%, 45%)` }}
              >
                {ws.name[0].toUpperCase()}
              </div>
              <span className="truncate">{ws.name}</span>
            </button>
          ))}
          <button className="sidebar-add-btn" onClick={() => setShowNewWorkspace(true)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            New Workspace
          </button>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-user">
            <div className="avatar" style={{ background: user?.avatarColor }}>
              {getInitials(user?.displayName)}
            </div>
            <div className="sidebar-user-info">
              <p className="sidebar-user-name">{user?.displayName}</p>
              <p className="sidebar-user-email">{user?.email}</p>
            </div>
          </div>
          <button className="btn-icon" onClick={logout} title="Sign out">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <div className="dashboard-header">
          <div>
            <h1 className="dashboard-title">
              {activeWorkspace?.name || 'My Workspace'}
            </h1>
            <p className="dashboard-subtitle">Your collaborative boards</p>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setShowInvite(true)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/></svg>
              Invite
            </button>
            <button className="btn btn-primary btn-sm" onClick={() => setShowNewBoard(true)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              New Board
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex-center" style={{ height: 300 }}>
            <div className="spinner" style={{ width: 36, height: 36 }} />
          </div>
        ) : boards.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                <rect x="3" y="3" width="7" height="18" rx="2"/><rect x="14" y="3" width="7" height="11" rx="2"/><rect x="14" y="18" width="7" height="3" rx="1"/>
              </svg>
            </div>
            <h3>No boards yet</h3>
            <p>Create your first board to start organizing tasks</p>
            <button className="btn btn-primary" onClick={() => setShowNewBoard(true)}>
              Create Board
            </button>
          </div>
        ) : (
          <div className="boards-grid">
            {boards.map((board, i) => (
              <button
                key={board._id}
                className="board-card"
                onClick={() => navigate(`/board/${board._id}`)}
              >
                <div
                  className="board-card-cover"
                  style={{ background: BOARD_GRADIENTS[i % BOARD_GRADIENTS.length] }}
                />
                <div className="board-card-body">
                  <h3 className="board-card-title">{board.title}</h3>
                  <p className="board-card-meta">
                    {board.columnOrder?.length || 0} columns
                  </p>
                </div>
              </button>
            ))}
            <button className="board-card board-card-new" onClick={() => setShowNewBoard(true)}>
              <div className="board-new-icon">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </div>
              <p>Create Board</p>
            </button>
          </div>
        )}
      </main>

      {showNewBoard && (
        <div className="modal-overlay" onClick={() => setShowNewBoard(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Create New Board</h2>
              <button className="btn-icon" onClick={() => setShowNewBoard(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Board Title</label>
                <input
                  id="new-board-title"
                  autoFocus
                  type="text"
                  className="form-input"
                  placeholder="e.g. Product Roadmap"
                  value={boardTitle}
                  onChange={e => setBoardTitle(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreateBoard()}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <button className="btn btn-ghost" onClick={() => setShowNewBoard(false)}>Cancel</button>
                <button
                  id="create-board-submit"
                  className="btn btn-primary"
                  onClick={handleCreateBoard}
                  disabled={creating || !boardTitle.trim()}
                >
                  {creating ? <span className="spinner" /> : null}
                  Create Board
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showNewWorkspace && (
        <div className="modal-overlay" onClick={() => setShowNewWorkspace(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">New Workspace</h2>
              <button className="btn-icon" onClick={() => setShowNewWorkspace(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label className="form-label">Workspace Name</label>
                <input
                  autoFocus
                  type="text"
                  className="form-input"
                  placeholder="e.g. My Team"
                  value={wsName}
                  onChange={e => setWsName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleCreateWorkspace()}
                />
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <button className="btn btn-ghost" onClick={() => setShowNewWorkspace(false)}>Cancel</button>
                <button className="btn btn-primary" onClick={handleCreateWorkspace} disabled={creating}>
                  {creating ? <span className="spinner" /> : null}
                  Create
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showInvite && (
        <div className="modal-overlay" onClick={() => setShowInvite(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2 className="modal-title">Invite Member</h2>
              <button className="btn-icon" onClick={() => setShowInvite(false)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              </button>
            </div>
            <div className="modal-body">
              <div className="form-group" style={{ marginBottom: 14 }}>
                <label className="form-label">Email Address</label>
                <input
                  autoFocus
                  type="email"
                  className="form-input"
                  placeholder="teammate@example.com"
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Role</label>
                <select
                  className="form-input"
                  value={inviteRole}
                  onChange={e => setInviteRole(e.target.value)}
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <button className="btn btn-ghost" onClick={() => setShowInvite(false)}>Cancel</button>
                <button className="btn btn-primary" onClick={handleInvite} disabled={creating}>
                  {creating ? <span className="spinner" /> : null}
                  Send Invite
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
