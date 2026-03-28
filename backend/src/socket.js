const { Server } = require('socket.io');
const { verifyAccessToken } = require('./utils/jwt');
const User = require('./models/User');
const Board = require('./models/Board');
const Column = require('./models/Column');
const Card = require('./models/Card');
const Activity = require('./models/Activity');
const Workspace = require('./models/Workspace');

const boardPresence = new Map();

const initSocket = (server) => {
  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }
      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.userId).select('-passwordHash -refreshToken');
      if (!user) {
        return next(new Error('User not found'));
      }
      socket.user = user;
      next();
    } catch (err) {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.user.displayName} (${socket.id})`);

    socket.on('board:join', async ({ boardId }) => {
      try {
        const board = await Board.findById(boardId);
        if (!board) {
          socket.emit('error', { code: 'BOARD_NOT_FOUND', message: 'Board not found' });
          return;
        }

        const workspace = await Workspace.findById(board.workspaceId);
        const role = workspace.getMemberRole(socket.user._id);
        if (!role) {
          socket.emit('error', { code: 'UNAUTHORIZED', message: 'Not authorized to view this board' });
          return;
        }

        const roomName = `board:${boardId}`;
        socket.join(roomName);

        if (!boardPresence.has(boardId)) {
          boardPresence.set(boardId, new Map());
        }
        const presence = boardPresence.get(boardId);
        presence.set(socket.id, {
          userId: socket.user._id.toString(),
          displayName: socket.user.displayName,
          avatarColor: socket.user.avatarColor,
          cardId: null
        });

        const columns = await Column.find({ boardId }).sort('position');
        const cards = await Card.find({ boardId })
          .populate('assignees', 'displayName email avatarColor')
          .populate('createdBy', 'displayName avatarColor');

        const cardsByColumn = {};
        cards.forEach(card => {
          const colId = card.columnId.toString();
          if (!cardsByColumn[colId]) cardsByColumn[colId] = [];
          cardsByColumn[colId].push(card);
        });

        const columnsWithCards = columns.map(col => ({
          ...col.toObject(),
          cards: (cardsByColumn[col._id.toString()] || []).sort((a, b) => a.position - b.position)
        }));

        socket.emit('board:state', {
          board,
          columns: columnsWithCards,
          presence: Array.from(presence.values())
        });

        socket.to(roomName).emit('presence:update', {
          userId: socket.user._id.toString(),
          displayName: socket.user.displayName,
          avatarColor: socket.user.avatarColor,
          cardId: null,
          joined: true
        });

        await Activity.create({
          boardId,
          actorId: socket.user._id,
          action: 'member.joined',
          payload: { displayName: socket.user.displayName }
        });

        socket.boardId = boardId;
      } catch (err) {
        console.error('board:join error:', err);
        socket.emit('error', { code: 'SERVER_ERROR', message: 'Failed to join board' });
      }
    });

    socket.on('card:move', async ({ cardId, fromColumnId, toColumnId, newPosition, clientVersion }) => {
      try {
        const card = await Card.findById(cardId);
        if (!card) {
          socket.emit('error', { code: 'CARD_NOT_FOUND', message: 'Card not found' });
          return;
        }

        if (card.version !== clientVersion) {
          socket.emit('card:rejected', {
            cardId,
            reason: 'Version conflict',
            code: 'VERSION_MISMATCH',
            serverVersion: card.version,
            clientVersion
          });
          return;
        }

        const fromColumn = await Column.findById(fromColumnId);
        const toColumn = await Column.findById(toColumnId);

        if (!fromColumn || !toColumn) {
          socket.emit('error', { code: 'COLUMN_NOT_FOUND', message: 'Column not found' });
          return;
        }

        fromColumn.cardOrder = fromColumn.cardOrder.filter(id => id.toString() !== cardId);
        await fromColumn.save();

        const toCardOrder = toColumn.cardOrder.filter(id => id.toString() !== cardId);
        const clampedPos = Math.min(Math.max(newPosition, 0), toCardOrder.length);
        toCardOrder.splice(clampedPos, 0, card._id);
        toColumn.cardOrder = toCardOrder;
        await toColumn.save();

        card.columnId = toColumnId;
        card.position = clampedPos;
        card.version += 1;
        await card.save();

        await Activity.create({
          boardId: card.boardId,
          actorId: socket.user._id,
          action: 'card.moved',
          payload: { cardId, fromColumnId, toColumnId, newPosition }
        });

        const roomName = `board:${card.boardId}`;
        io.to(roomName).emit('card:moved', {
          cardId,
          fromColumnId,
          toColumnId,
          newPosition: clampedPos,
          version: card.version,
          movedBy: socket.user._id.toString()
        });
      } catch (err) {
        console.error('card:move error:', err);
        socket.emit('error', { code: 'SERVER_ERROR', message: 'Failed to move card' });
      }
    });

    socket.on('card:update', async ({ cardId, patch, clientVersion }) => {
      try {
        const card = await Card.findById(cardId);
        if (!card) {
          socket.emit('error', { code: 'CARD_NOT_FOUND', message: 'Card not found' });
          return;
        }

        if (card.version !== clientVersion) {
          socket.emit('card:rejected', {
            cardId,
            reason: 'Version conflict',
            code: 'VERSION_MISMATCH',
            serverVersion: card.version,
            clientVersion
          });
          return;
        }

        const allowedFields = ['title', 'description', 'labels', 'assignees', 'dueDate'];
        const safePatch = {};
        allowedFields.forEach(field => {
          if (patch[field] !== undefined) safePatch[field] = patch[field];
        });

        Object.assign(card, safePatch);
        card.version += 1;
        await card.save();

        await card.populate('assignees', 'displayName email avatarColor');
        await card.populate('createdBy', 'displayName avatarColor');

        await Activity.create({
          boardId: card.boardId,
          actorId: socket.user._id,
          action: 'card.updated',
          payload: { cardId, patch: safePatch }
        });

        const roomName = `board:${card.boardId}`;
        io.to(roomName).emit('card:updated', { card });
      } catch (err) {
        console.error('card:update error:', err);
        socket.emit('error', { code: 'SERVER_ERROR', message: 'Failed to update card' });
      }
    });

    socket.on('card:create', async ({ columnId, title, description, labels, assignees, dueDate }) => {
      try {
        const column = await Column.findById(columnId);
        if (!column) {
          socket.emit('error', { code: 'COLUMN_NOT_FOUND', message: 'Column not found' });
          return;
        }

        const position = column.cardOrder.length;
        const card = await Card.create({
          columnId,
          boardId: column.boardId,
          title,
          description: description || '',
          labels: labels || [],
          assignees: assignees || [],
          dueDate: dueDate || null,
          position,
          version: 0,
          createdBy: socket.user._id
        });

        column.cardOrder.push(card._id);
        await column.save();

        await card.populate('assignees', 'displayName email avatarColor');
        await card.populate('createdBy', 'displayName avatarColor');

        await Activity.create({
          boardId: column.boardId,
          actorId: socket.user._id,
          action: 'card.created',
          payload: { cardId: card._id, title, columnId }
        });

        const roomName = `board:${column.boardId}`;
        io.to(roomName).emit('card:created', { card });
      } catch (err) {
        console.error('card:create error:', err);
        socket.emit('error', { code: 'SERVER_ERROR', message: 'Failed to create card' });
      }
    });

    socket.on('card:delete', async ({ cardId }) => {
      try {
        const card = await Card.findById(cardId);
        if (!card) {
          socket.emit('error', { code: 'CARD_NOT_FOUND', message: 'Card not found' });
          return;
        }

        await Card.findByIdAndDelete(cardId);
        await Column.findByIdAndUpdate(card.columnId, {
          $pull: { cardOrder: card._id }
        });

        await Activity.create({
          boardId: card.boardId,
          actorId: socket.user._id,
          action: 'card.deleted',
          payload: { cardId, title: card.title }
        });

        const roomName = `board:${card.boardId}`;
        io.to(roomName).emit('card:deleted', {
          cardId,
          columnId: card.columnId.toString()
        });
      } catch (err) {
        console.error('card:delete error:', err);
        socket.emit('error', { code: 'SERVER_ERROR', message: 'Failed to delete card' });
      }
    });

    socket.on('user:typing', ({ cardId }) => {
      if (!socket.boardId) return;

      const presence = boardPresence.get(socket.boardId);
      if (presence && presence.has(socket.id)) {
        presence.get(socket.id).cardId = cardId || null;
      }

      const roomName = `board:${socket.boardId}`;
      socket.to(roomName).emit('presence:update', {
        userId: socket.user._id.toString(),
        displayName: socket.user.displayName,
        avatarColor: socket.user.avatarColor,
        cardId: cardId || null
      });
    });

    socket.on('disconnect', () => {
      console.log(`Socket disconnected: ${socket.user.displayName}`);

      if (socket.boardId) {
        const presence = boardPresence.get(socket.boardId);
        if (presence) {
          presence.delete(socket.id);
          if (presence.size === 0) {
            boardPresence.delete(socket.boardId);
          }
        }

        const roomName = `board:${socket.boardId}`;
        socket.to(roomName).emit('presence:update', {
          userId: socket.user._id.toString(),
          displayName: socket.user.displayName,
          avatarColor: socket.user.avatarColor,
          cardId: null,
          left: true
        });
      }
    });
  });

  return io;
};

module.exports = initSocket;
