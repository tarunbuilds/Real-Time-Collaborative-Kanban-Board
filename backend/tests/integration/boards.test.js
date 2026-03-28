const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../../src/app');
const User = require('../../src/models/User');
const Workspace = require('../../src/models/Workspace');
const Board = require('../../src/models/Board');
const Column = require('../../src/models/Column');
const Card = require('../../src/models/Card');
const bcrypt = require('bcryptjs');

const TEST_DB = 'mongodb://localhost:27017/kanban_test_boards';

let accessToken;
let workspaceId;
let boardId;

beforeAll(async () => {
  await mongoose.connect(TEST_DB);

  const passwordHash = await bcrypt.hash('password123', 12);
  const user = await User.create({
    email: 'board-test@example.com',
    passwordHash,
    displayName: 'Board Tester'
  });

  const workspace = await Workspace.create({
    name: 'Test Workspace',
    slug: 'test-workspace-' + Date.now(),
    members: [{ userId: user._id, role: 'owner' }]
  });

  user.workspaces.push(workspace._id);
  await user.save();

  workspaceId = workspace._id.toString();

  const loginRes = await request(app)
    .post('/api/auth/login')
    .send({ email: 'board-test@example.com', password: 'password123' });

  accessToken = loginRes.body.accessToken;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

describe('POST /api/boards', () => {
  test('creates a board with default columns', async () => {
    const res = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'My Test Board', workspaceId });

    expect(res.status).toBe(201);
    expect(res.body.board).toHaveProperty('title', 'My Test Board');
    expect(res.body.board.columnOrder).toHaveLength(3);

    boardId = res.body.board._id;
  });

  test('rejects board creation without a title', async () => {
    const res = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ workspaceId });

    expect(res.status).toBe(400);
  });

  test('rejects board creation without auth', async () => {
    const res = await request(app)
      .post('/api/boards')
      .send({ title: 'Unauth Board', workspaceId });

    expect(res.status).toBe(401);
  });
});

describe('GET /api/boards/:id', () => {
  beforeAll(async () => {
    const res = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'Get Board Test', workspaceId });

    boardId = res.body.board._id;
  });

  test('returns full board with columns and cards', async () => {
    const res = await request(app)
      .get(`/api/boards/${boardId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('board');
    expect(res.body).toHaveProperty('columns');
    expect(Array.isArray(res.body.columns)).toBe(true);
    expect(res.body.columns).toHaveLength(3);
    expect(res.body.columns[0]).toHaveProperty('title', 'To Do');
  });

  test('returns 404 for non-existent board', async () => {
    const fakeId = new mongoose.Types.ObjectId();
    const res = await request(app)
      .get(`/api/boards/${fakeId}`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(404);
  });
});

describe('POST /api/cards', () => {
  let columnId;

  beforeAll(async () => {
    const res = await request(app)
      .post('/api/boards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ title: 'Cards Test Board', workspaceId });

    boardId = res.body.board._id;
    const board = await Board.findById(boardId);
    columnId = board.columnOrder[0].toString();
  });

  test('creates a card in a column', async () => {
    const res = await request(app)
      .post('/api/cards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ columnId, title: 'My New Card' });

    expect(res.status).toBe(201);
    expect(res.body.card).toHaveProperty('title', 'My New Card');
    expect(res.body.card).toHaveProperty('version', 0);
  });

  test('creates a card with labels and due date', async () => {
    const res = await request(app)
      .post('/api/cards')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({
        columnId,
        title: 'Card With Labels',
        labels: [{ text: 'Bug', color: '#ef4444' }],
        dueDate: '2025-12-31'
      });

    expect(res.status).toBe(201);
    expect(res.body.card.labels).toHaveLength(1);
    expect(res.body.card.labels[0].text).toBe('Bug');
  });
});
