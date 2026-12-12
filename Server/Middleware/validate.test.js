import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import {
  isSafeMediaPath,
  isValidEmail,
  isValidObjectId,
  isValidOtp,
  pickAllowedFields,
} from './validate.js';
import authMiddleWare from './authMiddleWare.js';
import AuthRoute from '../Routes/AuthRoute.js';
import UserRoute from '../Routes/UserRoute.js';
import PostRoute from '../Routes/PostRoute.js';
import ConversationRoute from '../Routes/ConversationRoute.js';
import MessageRoute from '../Routes/MessageRoute.js';
import NotificationRoute from '../Routes/NotificationRoute.js';
import UploadRoute from '../Routes/UploadRoute.js';

const VALID_ID_1 = '507f1f77bcf86cd799439011';
const VALID_ID_2 = '507f1f77bcf86cd799439012';

describe('Validation Helpers', () => {
  it('validates 24-char hex ObjectIds strictly', () => {
    assert.equal(isValidObjectId(VALID_ID_1), true);
    assert.equal(isValidObjectId('not-an-id'), false);
    assert.equal(isValidObjectId('123456789012'), false);
    assert.equal(isValidObjectId({ $ne: null }), false);
  });

  it('validates email, OTP, and media paths safely', () => {
    assert.equal(isValidEmail('User@Example.COM '), true);
    assert.equal(isValidEmail('invalid-email'), false);
    assert.equal(isValidEmail({ $gt: '' }), false);

    assert.equal(isValidOtp('123456'), true);
    assert.equal(isValidOtp('12345'), false);
    assert.equal(isValidOtp('12345a'), false);

    assert.equal(isSafeMediaPath('https://ik.imagekit.io/demo/pic.jpg'), true);
    assert.equal(isSafeMediaPath('1700000_avatar.png'), true);
    assert.equal(isSafeMediaPath('javascript:alert(1)'), false);
    assert.equal(isSafeMediaPath('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeMediaPath('../../etc/passwd'), false);
  });

  it('picks only whitelisted fields', () => {
    const picked = pickAllowedFields(
      { firstname: 'Alice', isAdmin: true, followers: ['x'] },
      ['firstname', 'lastname']
    );
    assert.deepEqual(picked, { firstname: 'Alice' });
  });
});

describe('Backend Route Validation & Auth Middleware', () => {
  let server;
  let baseUrl;
  let authHeader;

  const postJson = async (path, body, headers = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };

  const putJson = async (path, body, headers = {}) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
    return { status: res.status, data: await res.json() };
  };

  before(async () => {
    process.env.JWT_KEY = process.env.JWT_KEY || 'test_jwt_secret_key';
    const token = jwt.sign({ id: VALID_ID_1, email: 'alice@example.com' }, process.env.JWT_KEY, {
      algorithm: 'HS256',
      expiresIn: '1h',
    });
    authHeader = { Authorization: `Bearer ${token}` };

    const app = express();
    app.use(express.json());
    app.use('/auth', AuthRoute);
    app.use('/user', UserRoute);
    app.use('/post', PostRoute);
    app.use('/conversation', ConversationRoute);
    app.use('/message', MessageRoute);
    app.use('/notification', NotificationRoute);
    app.use('/upload', UploadRoute);

    app.get('/protected-test', authMiddleWare, (req, res) => {
      res.status(200).json({ userId: req.userId });
    });

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(() => resolve()));
  });

  it('enforces authentication in authMiddleWare without hanging', async () => {
    const missing = await fetch(`${baseUrl}/protected-test`);
    assert.equal(missing.status, 401);

    const invalid = await fetch(`${baseUrl}/protected-test`, {
      headers: { Authorization: 'Bearer bad.jwt.token' },
    });
    assert.equal(invalid.status, 401);

    const ok = await fetch(`${baseUrl}/protected-test`, {
      headers: authHeader,
    });
    assert.equal(ok.status, 200);
    const okBody = await ok.json();
    assert.equal(okBody.userId, VALID_ID_1);
  });

  it('rejects invalid Auth payloads (short password, bad email, NoSQL object, invalid OTP)', async () => {
    const shortPwd = await postJson('/auth/signup/send-otp', {
      firstname: 'Alice',
      lastname: 'Smith',
      email: 'alice@example.com',
      password: '123',
    });
    assert.equal(shortPwd.status, 400);
    assert.match(shortPwd.data.message, /6 characters/i);

    const nosqlLogin = await postJson('/auth/login', {
      email: { $ne: null },
      password: 'password123',
    });
    assert.equal(nosqlLogin.status, 400);

    const badOtp = await postJson('/auth/login/verify-otp', {
      email: 'alice@example.com',
      otp: 'abc',
    });
    assert.equal(badOtp.status, 400);

    const badPurpose = await postJson('/auth/resend-otp', {
      email: 'alice@example.com',
      purpose: 'unknown',
    });
    assert.equal(badPurpose.status, 400);
  });

  it('rejects invalid ObjectId params across user, post, conversation, message, and notification routes', async () => {
    for (const path of [
      '/user/invalid-id',
      '/post/invalid-id',
      '/post/invalid-id/timeline',
      '/conversation/invalid-id',
      '/message/invalid-id',
      '/notification/invalid-id',
    ]) {
      const res = await fetch(`${baseUrl}${path}`, { headers: authHeader });
      assert.equal(res.status, 400, `Expected 400 for ${path}`);
    }
  });

  it('validates post creation and comments', async () => {
    const emptyPost = await postJson('/post', { userId: VALID_ID_1, desc: '   ' }, authHeader);
    assert.equal(emptyPost.status, 400);

    const unsafeUrlPost = await postJson(
      '/post',
      { userId: VALID_ID_1, image: 'javascript:alert(1)' },
      authHeader
    );
    assert.equal(unsafeUrlPost.status, 400);

    const badComment = await putJson(
      `/post/${VALID_ID_1}/comment`,
      { userId: VALID_ID_1, name: 'Alice', text: '   ' },
      authHeader
    );
    assert.equal(badComment.status, 400);
  });

  it('validates conversation, message, reaction, and upload payloads', async () => {
    const selfConv = await postJson(
      '/conversation',
      { senderId: VALID_ID_1, receiverId: VALID_ID_1 },
      authHeader
    );
    assert.equal(selfConv.status, 400);

    const emptyMsg = await postJson(
      '/message',
      { conversationId: VALID_ID_2, senderId: VALID_ID_1, text: '' },
      authHeader
    );
    assert.equal(emptyMsg.status, 400);

    const badCallMsg = await postJson(
      '/message',
      {
        conversationId: VALID_ID_2,
        senderId: VALID_ID_1,
        messageType: 'call',
        callInfo: { callType: 'hologram', status: 'completed', durationSeconds: 10 },
      },
      authHeader
    );
    assert.equal(badCallMsg.status, 400);

    const badReact = await putJson(
      `/message/${VALID_ID_1}/react`,
      { userId: VALID_ID_1, emoji: '' },
      authHeader
    );
    assert.equal(badReact.status, 400);

    const emptyUpload = await fetch(`${baseUrl}/upload`, {
      method: 'POST',
      headers: authHeader,
    });
    assert.equal(emptyUpload.status, 400);
  });
});
