const http = require('http');
const { Server } = require('socket.io');
const { io: ClientIO } = require('socket.io-client');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const User = require('../../src/models/User');
const Board = require('../../src/models/Board');
const Column = require('../../src/models/Column');
const Card = require('../../src/models/Card');
const Workspace = require('../../src/models/Workspace');
const initSocket = require('../../src/socket');
const bcrypt = require('bcryptjs');

require('dotenv').config();

const TEST_DB = 'mongodb://localhost:27017/kanban_test_socket';
const PORT = 4999;

let server;
let clientA;
let clientB;
let testUser;
let testBoard;
let testColumn;
let testCard;
let serverToken;

beforeAll(async () => {
  await mongoose.connect(TEST_DB);

  const app = require('../../src/app');
  server = http.createServer(app);
  const io = initSocket(server);
  app.set('io', io);

  await new Promise(resolve => server.listen(PORT, resolve));

  const passwordHash = await bcrypt.hash('testpass', 12);
  testUser = await User.create({
    email: 'socket-test@example.com',
    passwordHash,
    displayName: 'Socket Tester'
  });

  const workspace = await Workspace.create({
    name: 'Socket Workspace',
    slug: 'socket-ws-' + Date.now(),
    members: [{ userId: testUser._id, role: 'editor' }]
  });

  testBoard = await Board.create({
    workspaceId: workspace._id,
    title: 'Socket Test Board',
    columnOrder: [],
    createdBy: testUser._id
  });

  testColumn = await Column.create({
    boardId: testBoard._id,
    title: 'Test Column',
    position: 0,
    cardOrder: []
  });

  testBoard.columnOrder.push(testColumn._id);
  await testBoard.save();

  testCard = await Card.create({
    columnId: testColumn._id,
    boardId: testBoard._id,
    title: 'Test Card',
    position: 0,
    version: 5,
    createdBy: testUser._id
  });

  testColumn.cardOrder.push(testCard._id);
  await testColumn.save();

  serverToken = jwt.sign(
    { userId: testUser._id, type: 'access' },
    process.env.JWT_SECRET || 'kanban_super_secret_jwt_key_2024',
    { expiresIn: '1h' }
  );
});

afterAll(async () => {
  if (clientA) clientA.disconnect();
  if (clientB) clientB.disconnect();
  await new Promise(resolve => server.close(resolve));
  await mongoose.connection.dropDatabase();
  await mongoose.connection.close();
});

const connectClient = (token) => {
  return new Promise((resolve, reject) => {
    const client = ClientIO(`http://localhost:${PORT}`, {
      auth: { token },
      transports: ['websocket']
    });
    client.on('connect', () => resolve(client));
    client.on('connect_error', reject);
  });
};

describe('Socket.io - card:rejected on version conflict', () => {
  test('emits card:rejected when clientVersion does not match server version', async () => {
    clientA = await connectClient(serverToken);

    await new Promise((resolve) => {
      clientA.emit('board:join', { boardId: testBoard._id.toString() });
      clientA.on('board:state', resolve);
    });

    const rejection = await new Promise((resolve) => {
      clientA.on('card:rejected', (data) => resolve(data));

      clientA.emit('card:move', {
        cardId: testCard._id.toString(),
        fromColumnId: testColumn._id.toString(),
        toColumnId: testColumn._id.toString(),
        newPosition: 0,
        clientVersion: 2
      });
    });

    expect(rejection).toHaveProperty('cardId', testCard._id.toString());
    expect(rejection).toHaveProperty('code', 'VERSION_MISMATCH');
    expect(rejection.serverVersion).toBe(5);
    expect(rejection.clientVersion).toBe(2);
  }, 15000);

  test('succeeds when clientVersion matches server version', async () => {
    const freshCard = await Card.findById(testCard._id);
    const currentVersion = freshCard.version;

    const result = await new Promise((resolve) => {
      const handler = (data) => {
        if (data.cardId === testCard._id.toString()) {
          resolve({ type: 'moved', data });
        }
      };
      const rejHandler = (data) => {
        if (data.cardId === testCard._id.toString()) {
          resolve({ type: 'rejected', data });
        }
      };

      clientA.on('card:moved', handler);
      clientA.on('card:rejected', rejHandler);

      clientA.emit('card:move', {
        cardId: testCard._id.toString(),
        fromColumnId: testColumn._id.toString(),
        toColumnId: testColumn._id.toString(),
        newPosition: 0,
        clientVersion: currentVersion
      });
    });

    expect(result.type).toBe('moved');
    expect(result.data).toHaveProperty('version', currentVersion + 1);
  }, 15000);

  test('emits card:rejected on card:update with stale version', async () => {
    const rejection = await new Promise((resolve) => {
      clientA.on('card:rejected', (data) => {
        if (data.cardId === testCard._id.toString()) resolve(data);
      });

      clientA.emit('card:update', {
        cardId: testCard._id.toString(),
        patch: { title: 'Stale Update' },
        clientVersion: 0
      });
    });

    expect(rejection.code).toBe('VERSION_MISMATCH');
  }, 15000);
});
