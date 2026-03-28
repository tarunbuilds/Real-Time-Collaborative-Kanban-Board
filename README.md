# KanFlow - Real-Time Collaborative Kanban Board

A full-stack collaborative Kanban board where multiple users can create, move, and edit cards in real time. Built with conflict detection using optimistic versioning so concurrent edits never corrupt board state.

---

## Setup Instructions

### Prerequisites

- Node.js 18+
- MongoDB running locally on port 27017
- npm

### Backend

```bash
cd backend  
npm install
cp .env.example .env
# Edit .env - update JWT secrets for production
npm run dev
``

The backend starts on `http://localhost:5000`

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The frontend starts on `http://localhost:5173`

### Environment Variables (backend/.env)

| Variable | Description | Example |
|---|---|---|
| PORT | Server port | 5000 |
| MONGODB_URI | MongoDB connection string | mongodb://localhost:27017/kanban_board |
| JWT_SECRET | Secret for access tokens | some-long-random-string |
| JWT_REFRESH_SECRET | Secret for refresh tokens | another-long-random-string |
| JWT_ACCESS_EXPIRY | Access token lifetime | 15m |
| JWT_REFRESH_EXPIRY | Refresh token lifetime | 7d |
| NODE_ENV | Environment | development |
| CLIENT_URL | Frontend origin for CORS | http://localhost:5173 |

---

## Architecture Overview

```
kanban-board/
  backend/
    src/
      config/       database connection
      models/       Mongoose schemas (User, Workspace, Board, Column, Card, Activity)
      routes/       Express REST handlers (auth, workspaces, boards, cards)
      middleware/   JWT auth + role guards
      utils/        JWT helpers, conflict detection
      socket.js     Socket.io server - all real-time logic
      app.js        Express setup
      server.js     HTTP server entry point
    tests/
      unit/         Conflict detection logic tests
      integration/  Auth + board REST tests, socket tests
  frontend/
    src/
      contexts/     React context (AuthContext, BoardContext)
      pages/        LoginPage, RegisterPage, DashboardPage, BoardPage
      components/   KanbanColumn, CardItem, CardModal, PresenceBar, SearchBar
      lib/          Axios client, Socket.io client factory
```

### Library Choices

| Library | Reason |
|---|---|
| Express | Minimal, well-understood HTTP framework |
| Mongoose | Schema validation + middleware hooks for MongoDB |
| Socket.io | Rooms, namespaces, built-in reconnection, broad browser support |
| React | Component model fits board UI well |
| @dnd-kit/core | Modern drag-and-drop, fully accessible, no jQuery dependency |
| bcryptjs | Pure JS bcrypt for password hashing (no native modules) |
| jsonwebtoken | Standard JWT implementation |
| react-markdown | Renders card descriptions as Markdown safely |
| date-fns | Lightweight date formatting without locale baggage |

---

## Data Model / ERD

```
User
  _id, email, passwordHash, displayName, avatarColor, workspaces[], refreshToken

Workspace
  _id, name, slug, members[{userId, role: owner|editor|viewer}], createdAt

Board
  _id, workspaceId --> Workspace, title, columnOrder[], createdBy --> User, updatedAt

Column
  _id, boardId --> Board, title, cardOrder[], position

Card
  _id, columnId --> Column, boardId --> Board, title, description, labels[{text,color}],
  assignees[] --> User, dueDate, position, version (optimistic lock counter),
  createdBy --> User, updatedAt

Activity
  _id, boardId --> Board, actorId --> User, action, payload, timestamp
```

Relationships:

- Workspace owns many Boards
- Board contains many Columns (ordered by columnOrder array)
- Column contains many Cards (ordered by cardOrder array)
- Card has an integer version field used for optimistic locking

---

## Core Feature Explanation - Conflict Detection

The trickiest architectural decision was how to handle two users dragging the same card at the same time.

### The Problem

When User A and User B both drag Card X simultaneously:
1. Both clients send `card:move` with the version they read from state
2. If both arrive at different times, the second move is based on stale data

### The Solution - Last-Write-Wins with Version Counter

Every Card has a `version` integer starting at 0. Each successful write increments it by 1.

Server-side logic in `socket.js`:

```js
if (card.version !== clientVersion) {
  socket.emit('card:rejected', {
    cardId,
    code: 'VERSION_MISMATCH',
    serverVersion: card.version,
    clientVersion
  })
  return  // reject the stale move
}

// Accept: increment version, persist, broadcast
card.version += 1
await card.save()
io.to(roomName).emit('card:moved', { ..., version: card.version })
```

Client-side optimistic UI:
1. User drags a card - it moves instantly in the local React state
2. Socket emits `card:move` with the client's known version
3. If the server accepts, all clients receive `card:moved` and sync their state
4. If the server rejects with `card:rejected`, we show a toast and re-sync by rejoining the board room (which sends back the authoritative `board:state`)

This gives instant feedback while guaranteeing server-side consistency. The last write from the first-arriving client wins; the conflicting client gets a rollback.

---

## API Documentation

### Auth

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /api/auth/register | None | Create account |
| POST | /api/auth/login | None | Login, get JWT + refresh |
| POST | /api/auth/refresh | Refresh token | Rotate access JWT |
| POST | /api/auth/logout | JWT | Invalidate refresh token |
| GET | /api/auth/me | JWT | Get current user |

**Register request:**
```json
{ "email": "alice@example.com", "password": "password123", "displayName": "Alice" }
```
**Register response:**
```json
{
  "user": { "id": "...", "email": "alice@example.com", "displayName": "Alice", "avatarColor": "#6366f1" },
  "accessToken": "eyJ...",
  "refreshToken": "eyJ...",
  "workspace": { "id": "...", "name": "Alice's Workspace", "slug": "workspace-abc123" }
}
```

### Workspaces

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | /api/workspaces | JWT | List my workspaces |
| POST | /api/workspaces | JWT | Create workspace |
| GET | /api/workspaces/:id | JWT+member | Get workspace details |
| POST | /api/workspaces/:id/invite | JWT+owner | Invite a member |

### Boards

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | /api/boards?workspaceId= | JWT+member | List boards in workspace |
| POST | /api/boards | JWT+editor | Create board |
| GET | /api/boards/:id | JWT+member | Full board state |
| GET | /api/boards/:id/activity | JWT+member | Paginated activity log |
| POST | /api/boards/:id/columns | JWT+editor | Add column |
| PATCH | /api/boards/:id/columns/:colId | JWT+editor | Rename column |
| DELETE | /api/boards/:id/columns/:colId | JWT+editor | Delete column |

### Cards

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /api/cards | JWT+editor | Create card |
| PATCH | /api/cards/:id | JWT+editor | Update card fields |
| DELETE | /api/cards/:id | JWT+editor | Delete card |

**Create card:**
```json
{ "columnId": "...", "title": "Fix login bug", "description": "## Steps\n1. ...", "labels": [{"text":"Bug","color":"#ef4444"}], "dueDate": "2025-12-31" }
```

### WebSocket Events

**Client to Server:**
```
board:join     { boardId }
card:move      { cardId, fromColumnId, toColumnId, newPosition, clientVersion }
card:update    { cardId, patch, clientVersion }
card:create    { columnId, title, description, labels, assignees, dueDate }
card:delete    { cardId }
user:typing    { cardId }
```

**Server to Client:**
```
board:state    Full board snapshot on join
card:moved     Confirmed move broadcast to all room members
card:rejected  Sent only to originator on version conflict
card:created   New card broadcast
card:updated   Patch broadcast
card:deleted   Deletion broadcast
column:created New column broadcast
column:updated Column rename broadcast
column:deleted Column removal broadcast
presence:update { userId, displayName, avatarColor, cardId, joined?, left? }
error          { code, message }
```

---

## Testing

### Run backend tests

```bash
cd backend
npm test
```

Covers:
- Unit: `conflictDetection` - version mismatch detection, position clamping, patch sanitization (8 cases)
- Integration: Auth endpoints - register, login, token refresh, protected routes
- Integration: Board + card creation and retrieval
- Integration: Socket.io - card:rejected fires on version mismatch, succeeds on match

### Run frontend tests

```bash
cd frontend
npm install --save-dev @babel/core @babel/preset-env @babel/preset-react
npm test
```

Covers:
- CardItem renders correctly (title, labels, due date, assignees)
- Search highlight renders for matching query
- Optimistic move sends correct version to moveCard

### What is specifically tested

The critical path for conflict detection:
1. Card has `version: 5` in the database
2. Client sends `card:move` with `clientVersion: 2` (stale)
3. Server compares and emits `card:rejected` with `VERSION_MISMATCH` code
4. Client receives rejection, shows toast, re-syncs board state

---

## Future Considerations

- **Undo/redo stack**: Maintain a local history of card moves for Ctrl+Z support
- **Card attachments**: File uploads via S3 / presigned URLs
- **Rich text editor**: Replace textarea with a ProseMirror or Slate editor for richer descriptions
- **Webhook notifications**: Notify external services on card state changes
- **Board templates**: Save a board layout as a reusable template
- **Offline support**: Queue operations locally when disconnected, replay on reconnect
- **End-to-end encryption**: Encrypt card content for sensitive workspaces
- **Operational transform**: Replace last-write-wins with OT for true simultaneous editing without rejections
- **Kubernetes deployment**: Stateless backend with Redis pub/sub adapter for multi-instance Socket.io
