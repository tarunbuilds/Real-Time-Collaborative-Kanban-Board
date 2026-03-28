import { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react'
import { getSocket } from '../lib/socket'
import toast from 'react-hot-toast'

const BoardContext = createContext(null)

export const BoardProvider = ({ boardId, children }) => {
  const [board, setBoard] = useState(null)
  const [columns, setColumns] = useState([])
  const [presence, setPresence] = useState([])
  const [connected, setConnected] = useState(false)
  const [loading, setLoading] = useState(true)
  const moveHistoryRef = useRef([])

  useEffect(() => {
    const socket = getSocket()
    if (!socket || !boardId) return

    socket.emit('board:join', { boardId })

    socket.on('board:state', ({ board, columns, presence }) => {
      setBoard(board)
      setColumns(columns)
      setPresence(presence || [])
      setConnected(true)
      setLoading(false)
    })

    socket.on('card:moved', ({ cardId, fromColumnId, toColumnId, newPosition, version }) => {
      setColumns(prev => {
        const next = prev.map(col => ({ ...col, cards: [...(col.cards || [])] }))

        const fromCol = next.find(c => c._id === fromColumnId)
        const toCol = next.find(c => c._id === toColumnId)
        if (!fromCol || !toCol) return prev

        let card = null
        fromCol.cards = fromCol.cards.filter(c => {
          if (c._id === cardId) { card = { ...c, version }; return false }
          return true
        })
        if (!card) {
          toCol.cards = toCol.cards.filter(c => c._id !== cardId)
          card = toCol.cards.find(c => c._id === cardId) || { _id: cardId, version }
        }
        card.columnId = toColumnId
        card.version = version
        toCol.cards.splice(Math.min(newPosition, toCol.cards.length), 0, card)

        return next
      })
    })

    socket.on('card:rejected', ({ cardId, reason, serverVersion }) => {
      toast.error(`Move rejected: ${reason}. Rolling back...`, { id: `reject-${cardId}` })
      socket.emit('board:join', { boardId })
    })

    socket.on('card:created', ({ card }) => {
      setColumns(prev =>
        prev.map(col =>
          col._id === card.columnId
            ? { ...col, cards: [...(col.cards || []), card] }
            : col
        )
      )
    })

    socket.on('card:updated', ({ card }) => {
      setColumns(prev =>
        prev.map(col => ({
          ...col,
          cards: (col.cards || []).map(c => c._id === card._id ? card : c)
        }))
      )
    })

    socket.on('card:deleted', ({ cardId, columnId }) => {
      setColumns(prev =>
        prev.map(col =>
          col._id === columnId
            ? { ...col, cards: (col.cards || []).filter(c => c._id !== cardId) }
            : col
        )
      )
    })

    socket.on('column:created', ({ column }) => {
      setColumns(prev => [...prev, { ...column, cards: [] }])
    })

    socket.on('column:updated', ({ column }) => {
      setColumns(prev =>
        prev.map(col => col._id === column._id ? { ...col, title: column.title } : col)
      )
    })

    socket.on('column:deleted', ({ columnId }) => {
      setColumns(prev => prev.filter(col => col._id !== columnId))
    })

    socket.on('presence:update', (data) => {
      setPresence(prev => {
        if (data.left) {
          return prev.filter(p => p.userId !== data.userId)
        }
        const exists = prev.find(p => p.userId === data.userId)
        if (exists) {
          return prev.map(p => p.userId === data.userId ? { ...p, cardId: data.cardId } : p)
        }
        return [...prev, data]
      })
    })

    socket.on('error', ({ code, message }) => {
      toast.error(message || 'Socket error')
    })

    return () => {
      socket.off('board:state')
      socket.off('card:moved')
      socket.off('card:rejected')
      socket.off('card:created')
      socket.off('card:updated')
      socket.off('card:deleted')
      socket.off('column:created')
      socket.off('column:updated')
      socket.off('column:deleted')
      socket.off('presence:update')
      socket.off('error')
    }
  }, [boardId])

  const moveCard = useCallback(({ cardId, fromColumnId, toColumnId, newPosition, currentVersion }) => {
    const socket = getSocket()
    if (!socket) return

    moveHistoryRef.current.push({ cardId, fromColumnId, toColumnId, newPosition, currentVersion })
    if (moveHistoryRef.current.length > 20) moveHistoryRef.current.shift()

    socket.emit('card:move', {
      cardId,
      fromColumnId,
      toColumnId,
      newPosition,
      clientVersion: currentVersion
    })
  }, [])

  const updateCard = useCallback(({ cardId, patch, currentVersion }) => {
    const socket = getSocket()
    if (!socket) return
    socket.emit('card:update', { cardId, patch, clientVersion: currentVersion })
  }, [])

  const createCard = useCallback(({ columnId, title, description, labels, assignees, dueDate }) => {
    const socket = getSocket()
    if (!socket) return
    socket.emit('card:create', { columnId, title, description, labels, assignees, dueDate })
  }, [])

  const deleteCard = useCallback(({ cardId }) => {
    const socket = getSocket()
    if (!socket) return
    socket.emit('card:delete', { cardId })
  }, [])

  const sendTyping = useCallback((cardId) => {
    const socket = getSocket()
    if (!socket || !socket.boardId) return
    socket.emit('user:typing', { cardId })
  }, [])

  return (
    <BoardContext.Provider value={{
      board,
      columns,
      setColumns,
      presence,
      connected,
      loading,
      moveCard,
      updateCard,
      createCard,
      deleteCard,
      sendTyping
    }}>
      {children}
    </BoardContext.Provider>
  )
}

export const useBoard = () => {
  const ctx = useContext(BoardContext)
  if (!ctx) throw new Error('useBoard must be used inside BoardProvider')
  return ctx
}
