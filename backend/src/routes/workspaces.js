const express = require('express');
const { body, validationResult } = require('express-validator');
const Workspace = require('../models/Workspace');
const User = require('../models/User');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticate, async (req, res) => {
  try {
    const workspaces = await Workspace.find({
      'members.userId': req.user._id
    }).populate('members.userId', 'displayName email avatarColor');

    res.json({ workspaces });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch workspaces' });
  }
});

router.post('/', authenticate, [
  body('name').trim().isLength({ min: 2 }).withMessage('Name must be at least 2 characters')
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const { name } = req.body;
    const slug = name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') + '-' + Date.now().toString(36);

    const workspace = await Workspace.create({
      name,
      slug,
      members: [{ userId: req.user._id, role: 'owner' }]
    });

    await User.findByIdAndUpdate(req.user._id, {
      $push: { workspaces: workspace._id }
    });

    res.status(201).json({ workspace });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create workspace' });
  }
});

router.post('/:id/invite', authenticate, [
  body('email').isEmail().normalizeEmail(),
  body('role').optional().isIn(['editor', 'viewer'])
], async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ errors: errors.array() });
  }

  try {
    const workspace = await Workspace.findById(req.params.id);
    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const requesterRole = workspace.getMemberRole(req.user._id);
    if (requesterRole !== 'owner') {
      return res.status(403).json({ error: 'Only owners can invite members' });
    }

    const { email, role = 'editor' } = req.body;
    const invitee = await User.findOne({ email });
    if (!invitee) {
      return res.status(404).json({ error: 'User not found with that email' });
    }

    const alreadyMember = workspace.members.some(m => m.userId.toString() === invitee._id.toString());
    if (alreadyMember) {
      return res.status(409).json({ error: 'User is already a member' });
    }

    workspace.members.push({ userId: invitee._id, role });
    await workspace.save();

    await User.findByIdAndUpdate(invitee._id, {
      $addToSet: { workspaces: workspace._id }
    });

    res.json({ message: 'Member invited successfully', workspace });
  } catch (err) {
    res.status(500).json({ error: 'Failed to invite member' });
  }
});

router.get('/:id', authenticate, async (req, res) => {
  try {
    const workspace = await Workspace.findById(req.params.id)
      .populate('members.userId', 'displayName email avatarColor');

    if (!workspace) {
      return res.status(404).json({ error: 'Workspace not found' });
    }

    const role = workspace.getMemberRole(req.user._id);
    if (!role) {
      return res.status(403).json({ error: 'Not a member of this workspace' });
    }

    res.json({ workspace });
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch workspace' });
  }
});

module.exports = router;
