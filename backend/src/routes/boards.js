const express = require('express');
const { body, validationResult } = require('express-validator');
const Board = require('../models/Board');
const Column = require('../models/Column');
const Card = require('../models/Card');
const Activity = require('../models/Activity');
const Workspace = require('../models/Workspace');
const { authenticate } = require('../middleware/auth');



const router = express.Router();

const checkBoardAccess = async (req, res, next) => {
  try {
    const board = await Board.findById(req.params.id);
    if (!board) {
      return res.status(404).json({ error: 'Board not found' });
    }

    const workspace = await Workspace.findById(board.workspaceId);
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const role = workspace.getMemberRole(req.user._id);
    if (!role) {
      return res.status(403).json({ error: 'Not authorized to access this board' });
    }

    req.board = board;
    req.workspace = workspace;
    req.userRole = role;
    next();
  } catch (err) {
    next(err);
  }
};

router.get('/', authenticate, async (req, res) => {
  try {
    const { workspaceId } = req.query;
    if (!workspaceId) {
      return res.status(400).json({ error: 'workspaceId query param required' });
    }

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const role = workspace.getMemberRole(req.user._id);
    if (!role) {
      return res.status(403).json({ error: 'Not a member of this workspace' });
    }

    const boards = await Board.find({ workspaceId }).sort('-createdAt');
    res.json({ boards });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch boards' });
  }
});

router.get('/:id', authenticate, checkBoardAccess, async (req, res) => {
  try {
    const columns = await Column.find({ boardId: req.board._id }).sort('position');
    const cards = await Card.find({ boardId: req.board._id })
      .populate('assignees', 'displayName email avatarColor')
      .populate('createdBy', 'displayName avatarColor');

    const cardsByColumn = {};
    cards.forEach(card => {
      if (!cardsByColumn[card.columnId]) cardsByColumn[card.columnId] = [];
      cardsByColumn[card.columnId].push(card);
    });

    const columnsWithCards = columns.map(col => ({
      ...col.toObject(),
      cards: (cardsByColumn[col._id] || []).sort((a, b) => a.position - b.position)
    }));

    await req.board.populate('createdBy', 'displayName avatarColor');

    res.json({
      board: req.board,
      columns: columnsWithCards,
      members: req.workspace.members
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch board' });
  }
});

router.post('/', authenticate, [
  body('title').trim().isLength({ min: 1 }).withMessage('Title required'),
  body('workspaceId').notEmpty().withMessage('WorkspaceId required')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { title, workspaceId } = req.body;

    const workspace = await Workspace.findById(workspaceId);
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const role = workspace.getMemberRole(req.user._id);
    if (!role || role === 'viewer') {
      return res.status(403).json({ error: 'Not authorized to create boards' });
    }

    const board = await Board.create({
      title,
      workspaceId,
      createdBy: req.user._id,
      columnOrder: []
    });

    const defaultColumns = ['To Do', 'In Progress', 'Done'];
    const createdColumns = [];

    for (let i = 0; i < defaultColumns.length; i++) {
      const col = await Column.create({
        boardId: board._id,
        title: defaultColumns[i],
        position: i,
        cardOrder: []
      });
      createdColumns.push(col._id);
    }

    board.columnOrder = createdColumns;
    await board.save();

    await Activity.create({
      boardId: board._id,
      actorId: req.user._id,
      action: 'board.created',
      payload: { title }
    });

    res.status(201).json({ board });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create board' });
  }
});

router.get('/:id/activity', authenticate, checkBoardAccess, async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const activities = await Activity.find({ boardId: req.params.id })
      .populate('actorId', 'displayName avatarColor')
      .sort({ timestamp: -1 })
      .skip(skip)
      .limit(limit);

    const total = await Activity.countDocuments({ boardId: req.params.id });

    res.json({
      activities,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) }
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
});

router.post('/:id/columns', authenticate, checkBoardAccess, [
  body('title').trim().isLength({ min: 1 })
], async (req, res) => {
  try {
    if (req.userRole === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot create columns' });
    }

    const { title } = req.body;
    const position = req.board.columnOrder.length;

    const column = await Column.create({
      boardId: req.board._id,
      title,
      position,
      cardOrder: []
    });

    req.board.columnOrder.push(column._id);
    await req.board.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`board:${req.board._id}`).emit('column:created', { column });
    }

    res.status(201).json({ column });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create column' });
  }
});

router.patch('/:id/columns/:columnId', authenticate, checkBoardAccess, async (req, res) => {
  try {
    if (req.userRole === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot edit columns' });
    }

    const column = await Column.findOneAndUpdate(
      { _id: req.params.columnId, boardId: req.board._id },
      { $set: { title: req.body.title } },
      { new: true }
    );

    if (!column) {
      return res.status(404).json({ error: 'Column not found' });
    }

    const io = req.app.get('io');
    if (io) {
      io.to(`board:${req.board._id}`).emit('column:updated', { column });
    }

    res.json({ column });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update column' });
  }
});

router.delete('/:id/columns/:columnId', authenticate, checkBoardAccess, async (req, res) => {
  try {
    if (req.userRole === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot delete columns' });
    }

    const column = await Column.findOneAndDelete({
      _id: req.params.columnId,
      boardId: req.board._id
    });

    if (!column) {
      return res.status(404).json({ error: 'Column not found' });
    }

    await Card.deleteMany({ columnId: column._id });

    req.board.columnOrder = req.board.columnOrder.filter(
      id => id.toString() !== req.params.columnId
    );
    await req.board.save();

    const io = req.app.get('io');
    if (io) {
      io.to(`board:${req.board._id}`).emit('column:deleted', { columnId: req.params.columnId });
    }

    res.json({ message: 'Column deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete column' });
  }
});

module.exports = router;
