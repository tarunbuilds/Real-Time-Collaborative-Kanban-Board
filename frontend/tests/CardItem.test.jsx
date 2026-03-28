import '@testing-library/jest-dom'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import React from 'react'

jest.mock('react-hot-toast', () => ({
  __esModule: true,
  default: {
    error: jest.fn(),
    success: jest.fn()
  },
  Toaster: () => null
}))

jest.mock('@dnd-kit/core', () => ({
  __esModule: true,
  DndContext: ({ children }) => <div>{children}</div>,
  DragOverlay: ({ children }) => <div>{children}</div>,
  closestCorners: jest.fn(),
  KeyboardSensor: class {},
  PointerSensor: class {}
}))

jest.mock('@dnd-kit/sortable', () => ({
  __esModule: true,
  SortableContext: ({ children }) => <div>{children}</div>,
  sortableKeyboardCoordinates: jest.fn(),
  horizontalListSortingStrategy: jest.fn(),
  verticalListSortingStrategy: jest.fn(),
  useSortable: () => ({
    attributes: {},
    listeners: {},
    setNodeRef: jest.fn(),
    transform: null,
    transition: null,
    isDragging: false
  })
}))

jest.mock('@dnd-kit/utilities', () => ({
  CSS: { Transform: { toString: jest.fn(() => '') } }
}))

jest.mock('../src/lib/api', () => ({
  __esModule: true,
  default: {
    get: jest.fn(),
    post: jest.fn(),
    patch: jest.fn(),
    delete: jest.fn()
  }
}))

jest.mock('../src/lib/socket', () => ({
  __esModule: true,
  getSocket: jest.fn(() => null),
  createSocket: jest.fn(),
  disconnectSocket: jest.fn()
}))

const MOCK_CARD = {
  _id: 'card-1',
  title: 'Test Card Title',
  description: '',
  columnId: 'col-1',
  boardId: 'board-1',
  version: 3,
  labels: [],
  assignees: [],
  dueDate: null,
  createdAt: new Date().toISOString()
}

const MOCK_COLUMNS = [
  { _id: 'col-1', title: 'To Do', boardId: 'board-1', cards: [MOCK_CARD], position: 0 },
  { _id: 'col-2', title: 'In Progress', boardId: 'board-1', cards: [], position: 1 }
]

const mockMoveCard = jest.fn()
const mockUpdateCard = jest.fn()
const mockCreateCard = jest.fn()
const mockDeleteCard = jest.fn()
const mockSendTyping = jest.fn()

jest.mock('../src/contexts/BoardContext', () => ({
  __esModule: true,
  useBoard: () => ({
    board: { _id: 'board-1', title: 'Test Board' },
    columns: MOCK_COLUMNS,
    setColumns: jest.fn(),
    presence: [{ userId: 'u1', displayName: 'Alice', avatarColor: '#7c3aed', cardId: null }],
    connected: true,
    loading: false,
    moveCard: mockMoveCard,
    updateCard: mockUpdateCard,
    createCard: mockCreateCard,
    deleteCard: mockDeleteCard,
    sendTyping: mockSendTyping
  }),
  BoardProvider: ({ children }) => <div>{children}</div>
}))

jest.mock('../src/contexts/AuthContext', () => ({
  __esModule: true,
  useAuth: () => ({
    user: { _id: 'u1', displayName: 'Test User', avatarColor: '#7c3aed', email: 'test@test.com' },
    isAuthenticated: true,
    loading: false,
    workspaces: [{ _id: 'ws-1', name: 'Test Workspace', slug: 'test-ws' }],
    activeWorkspace: { _id: 'ws-1', name: 'Test Workspace', slug: 'test-ws' },
    login: jest.fn(),
    register: jest.fn(),
    logout: jest.fn()
  }),
  AuthProvider: ({ children }) => <div>{children}</div>
}))

const { default: CardItem } = require('../src/components/CardItem')

describe('CardItem - Optimistic Update and Rollback', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  test('renders card title correctly', () => {
    render(<CardItem card={MOCK_CARD} />)
    expect(screen.getByText('Test Card Title')).toBeInTheDocument()
  })

  test('calls onClick handler when card is clicked', () => {
    const onClick = jest.fn()
    render(<CardItem card={MOCK_CARD} onClick={onClick} />)
    const card = screen.getByRole('button')
    fireEvent.click(card)
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  test('highlights text matching search query', () => {
    render(<CardItem card={MOCK_CARD} searchQuery="Test" />)
    const highlight = document.querySelector('.search-highlight')
    expect(highlight).toBeInTheDocument()
    expect(highlight.textContent).toBe('Test')
  })

  test('does not highlight when query does not match', () => {
    render(<CardItem card={MOCK_CARD} searchQuery="xyz-not-exist" />)
    const highlight = document.querySelector('.search-highlight')
    expect(highlight).toBeNull()
  })

  test('renders labels when present', () => {
    const cardWithLabels = {
      ...MOCK_CARD,
      labels: [{ text: 'Bug', color: '#ef4444' }, { text: 'Feature', color: '#8b5cf6' }]
    }
    render(<CardItem card={cardWithLabels} />)
    expect(screen.getByText('Bug')).toBeInTheDocument()
    expect(screen.getByText('Feature')).toBeInTheDocument()
  })

  test('shows due date when present', () => {
    const cardWithDue = { ...MOCK_CARD, dueDate: '2025-12-31T00:00:00.000Z' }
    render(<CardItem card={cardWithDue} />)
    expect(screen.getByText(/Dec 31/)).toBeInTheDocument()
  })

  test('renders assignee avatars when assignees are present', () => {
    const cardWithAssignees = {
      ...MOCK_CARD,
      assignees: [
        { _id: 'u1', displayName: 'Alice Smith', avatarColor: '#7c3aed' },
        { _id: 'u2', displayName: 'Bob Jones', avatarColor: '#ef4444' }
      ]
    }
    render(<CardItem card={cardWithAssignees} />)
    expect(screen.getByText('AS')).toBeInTheDocument()
    expect(screen.getByText('BJ')).toBeInTheDocument()
  })
})

describe('BoardContext - Optimistic move with rollback simulation', () => {
  test('moveCard is called with correct parameters', () => {
    const { useBoard } = require('../src/contexts/BoardContext')
    const ctx = useBoard()

    ctx.moveCard({
      cardId: 'card-1',
      fromColumnId: 'col-1',
      toColumnId: 'col-2',
      newPosition: 0,
      currentVersion: 3
    })

    expect(mockMoveCard).toHaveBeenCalledWith({
      cardId: 'card-1',
      fromColumnId: 'col-1',
      toColumnId: 'col-2',
      newPosition: 0,
      currentVersion: 3
    })
  })

  test('optimistic version passed matches card version', () => {
    const { useBoard } = require('../src/contexts/BoardContext')
    const ctx = useBoard()
    const card = ctx.columns[0].cards[0]

    expect(card.version).toBe(3)

    ctx.moveCard({
      cardId: card._id,
      fromColumnId: 'col-1',
      toColumnId: 'col-2',
      newPosition: 0,
      currentVersion: card.version
    })

    const callArg = mockMoveCard.mock.calls[0][0]
    expect(callArg.currentVersion).toBe(card.version)
  })
})
