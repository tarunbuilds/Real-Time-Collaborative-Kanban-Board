import { useBoard } from '../contexts/BoardContext'
import './PresenceBar.css'

export default function PresenceBar() {
  const { presence } = useBoard()

  if (!presence || presence.length === 0) return null

  return (
    <div className="presence-bar">
      {presence.slice(0, 6).map((p, i) => (
        <div
          key={p.userId}
          className="presence-avatar"
          style={{
            background: p.avatarColor || '#7c3aed',
            marginLeft: i > 0 ? -8 : 0,
            zIndex: presence.length - i,
            outline: p.cardId ? '2px solid #7c3aed' : 'none'
          }}
          title={`${p.displayName}${p.cardId ? ' (editing a card)' : ''}`}
        >
          {(p.displayName || '?').split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)}
        </div>
      ))}
      {presence.length > 6 && (
        <div
          className="presence-avatar"
          style={{ background: '#374151', marginLeft: -8 }}
        >
          +{presence.length - 6}
        </div>
      )}
    </div>
  )
}
