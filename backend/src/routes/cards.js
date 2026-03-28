const express = require('express');
const { body, validationResult } = require('express-validator');
const Card = require('../models/Card');
const Column = require('../models/Column');
const Board = require('../models/Board');
const Activity = require('../models/Activity');
const Workspace = require('../models/Workspace');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

const checkCardAccess = async (req, res, next) => {
  try {
    const card = await Card.findById(req.params.id);
    if (!card) {
      return res.status(404).json({ error: 'Card not found' });
    }

    const board = await Board.findById(card.boardId);
    const workspace = await Workspace.findById(board.workspaceId);
    const role = workspace.getMemberRole(req.user._id);

    if (!role) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    req.card = card;
    req.board = board;
    req.workspace = workspace;
    req.userRole = role;
    next();
  } catch (err) {
    next(err);
  }
};

router.post('/', authenticate, [
  body('columnId').notEmpty(),
  body('title').trim().isLength({ min: 1 })
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { columnId, title, description, labels, assignees, dueDate } = req.body;

    const column = await Column.findById(columnId);
    if (!column) {
      return res.status(404).json({ error: 'Column not found' });
    }

    const board = await Board.findById(column.boardId);
    const workspace = await Workspace.findById(board.workspaceId);
    const role = workspace.getMemberRole(req.user._id);

    if (!role || role === 'viewer') {
      return res.status(403).json({ error: 'Not authorized to create cards' });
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
      createdBy: req.user._id
    });

    column.cardOrder.push(card._id);
    await column.save();

    await card.populate('assignees', 'displayName email avatarColor');
    await card.populate('createdBy', 'displayName avatarColor');

    await Activity.create({
      boardId: column.boardId,
      actorId: req.user._id,
      action: 'card.created',
      payload: { cardId: card._id, title, columnId }
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`board:${column.boardId}`).emit('card:created', { card });
    }

    res.status(201).json({ card });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create card' });
  }
});

router.patch('/:id', authenticate, checkCardAccess, async (req, res) => {
  try {
    if (req.userRole === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot edit cards' });
    }

    const allowedFields = ['title', 'description', 'labels', 'assignees', 'dueDate'];
    const patch = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) patch[field] = req.body[field];
    });

    const card = await Card.findByIdAndUpdate(
      req.params.id,
      { $set: patch, $inc: { version: 1 } },
      { new: true }
    ).populate('assignees', 'displayName email avatarColor')
      .populate('createdBy', 'displayName avatarColor');

    await Activity.create({
      boardId: req.board._id,
      actorId: req.user._id,
      action: 'card.updated',
      payload: { cardId: card._id, patch }
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`board:${req.board._id}`).emit('card:updated', { card });
    }

    res.json({ card });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update card' });
  }
});

router.delete('/:id', authenticate, checkCardAccess, async (req, res) => {
  try {
    if (req.userRole === 'viewer') {
      return res.status(403).json({ error: 'Viewers cannot delete cards' });
    }

    await Card.findByIdAndDelete(req.params.id);

    await Column.findByIdAndUpdate(req.card.columnId, {
      $pull: { cardOrder: req.card._id }
    });

    await Activity.create({
      boardId: req.board._id,
      actorId: req.user._id,
      action: 'card.deleted',
      payload: { cardId: req.params.id, title: req.card.title }
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`board:${req.board._id}`).emit('card:deleted', { cardId: req.params.id, columnId: req.card.columnId });
    }

    res.json({ message: 'Card deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete card' });
  }
});

module.exports = router;
