import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import jwt from 'jsonwebtoken';
import { loginUser, resetPassword } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import User from '../models/User.js';

const originalFindById = User.findById;
const originalFindOne = User.findOne;
const originalJwtSecret = process.env.JWT_SECRET;
const testJwtSecret = 'token-revocation-test-secret';

function createResponse() {
  return {
    statusCode: null,
    body: null,
    status(statusCode) {
      this.statusCode = statusCode;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

afterEach(() => {
  User.findById = originalFindById;
  User.findOne = originalFindOne;
  if (originalJwtSecret === undefined) {
    delete process.env.JWT_SECRET;
  } else {
    process.env.JWT_SECRET = originalJwtSecret;
  }
});

test('new login tokens include the current token version', async () => {
  process.env.JWT_SECRET = testJwtSecret;
  const user = {
    _id: 'user-id',
    name: 'Demo User',
    email: 'demo@example.com',
    role: 'user',
    tokenVersion: 3,
    matchPassword: async () => true,
  };
  User.findOne = () => ({ select: async () => user });
  const response = createResponse();

  await loginUser({ body: { email: user.email, password: 'password' } }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(jwt.verify(response.body.data.token, testJwtSecret).tokenVersion, 3);
});

test('password reset increments token version and clears the reset token', async () => {
  const user = {
    tokenVersion: 3,
    passwordResetTokenHash: 'stored-hash',
    passwordResetExpires: new Date(Date.now() + 60_000),
    save: async () => {},
  };
  User.findOne = () => ({ select: async () => user });
  const response = createResponse();

  await resetPassword({
    body: { token: 'a'.repeat(64), password: 'new-password' },
  }, response);

  assert.equal(response.statusCode, 200);
  assert.equal(user.tokenVersion, 4);
  assert.equal(user.password, 'new-password');
  assert.equal(user.passwordResetTokenHash, undefined);
  assert.equal(user.passwordResetExpires, undefined);
});

test('authentication rejects legacy tokens after the user token version changes', async () => {
  process.env.JWT_SECRET = testJwtSecret;
  User.findById = () => ({
    select: async () => ({ _id: 'user-id', tokenVersion: 1 }),
  });
  const token = jwt.sign({ id: 'user-id' }, testJwtSecret);
  const response = createResponse();
  let nextCalled = false;

  await protect(
    { headers: { authorization: `Bearer ${token}` } },
    response,
    () => { nextCalled = true; }
  );

  assert.equal(response.statusCode, 401);
  assert.equal(nextCalled, false);
});

test('legacy tokens remain valid for users whose token version is still zero', async () => {
  process.env.JWT_SECRET = testJwtSecret;
  User.findById = () => ({
    select: async () => ({ _id: 'user-id', tokenVersion: 0 }),
  });
  const token = jwt.sign({ id: 'user-id' }, testJwtSecret);
  const response = createResponse();
  let nextCalled = false;

  await protect(
    { headers: { authorization: `Bearer ${token}` } },
    response,
    () => { nextCalled = true; }
  );

  assert.equal(response.statusCode, null);
  assert.equal(nextCalled, true);
});
