import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import jwt from 'jsonwebtoken';
import {
  hasValidMediaSignature,
  isAllowedUploadFile,
  sanitizeRequest,
  securityHeaders,
} from './security.js';
import { signAuthToken, verifyAuthToken } from '../utils/jwt.js';
import UserRoute from '../Routes/UserRoute.js';
import PostRoute from '../Routes/PostRoute.js';
import ConversationRoute from '../Routes/ConversationRoute.js';
import MessageRoute from '../Routes/MessageRoute.js';
import NotificationRoute from '../Routes/NotificationRoute.js';
import UploadRoute from '../Routes/UploadRoute.js';

const USER_1_ID = '507f1f77bcf86cd799439011';
const USER_2_ID = '507f1f77bcf86cd799439012';

describe('Security Utilities (Headers, Sanitizer, JWT, Upload Signatures)', () => {
  it('strips MongoDB operator keys and prototype pollution keys recursively', () => {
    const req = {
      body: {
        email: 'a@b.com',
        $where: '1===1',
        nested: { 'user.role': 'admin', safe: 'ok', $ne: null },
      },
      query: { $gt: '0', page: '1' },
      params: { id: '123' },
    };

    sanitizeRequest(req, {}, () => {});

    assert.equal(req.body.$where, undefined);
    assert.equal(req.body.nested['user.role'], undefined);
    assert.equal(req.body.nested.$ne, undefined);
    assert.equal(req.body.nested.safe, 'ok');
    assert.equal(req.query.$gt, undefined);
    assert.equal(req.query.page, '1');
  });

  it('rejects SVG/HTML uploads and verifies real media file signatures', () => {
    assert.equal(
      isAllowedUploadFile({ mimetype: 'image/svg+xml', originalname: 'xss.svg' }),
      false
    );
    assert.equal(
      isAllowedUploadFile({ mimetype: 'text/html', originalname: 'evil.html' }),
      false
    );
    assert.equal(
      isAllowedUploadFile({ mimetype: 'image/png', originalname: 'avatar.png' }),
      true
    );

    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const fakePng = Buffer.from('<script>alert(1)</script>');
    assert.equal(hasValidMediaSignature(validPng, 'image/png'), true);
    assert.equal(hasValidMediaSignature(fakePng, 'image/png'), false);
  });

  it('signs JWT with expiration and rejects tampered or alg:none tokens', () => {
    process.env.JWT_KEY = process.env.JWT_KEY || 'test_jwt_secret_key';
    const token = signAuthToken({ email: 'alice@example.com', id: USER_1_ID });
    const decoded = verifyAuthToken(token);
    assert.equal(decoded.id, USER_1_ID);
    assert.ok(decoded.exp > decoded.iat);

    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ id: USER_1_ID })).toString('base64url');
    assert.throws(() => verifyAuthToken(`${header}.${payload}.`));
    assert.throws(() => jwt.verify(`${header}.${payload}.`, process.env.JWT_KEY, { algorithms: ['HS256'] }));
  });
});

describe('Endpoint Authentication & IDOR Authorization Enforcement', () => {
  let server;
  let baseUrl;
  let user1Header;

  before(async () => {
    process.env.JWT_KEY = process.env.JWT_KEY || 'test_jwt_secret_key';
    const token = signAuthToken({ email: 'alice@example.com', id: USER_1_ID });
    user1Header = { Authorization: `Bearer ${token}` };

    const app = express();
    app.use(securityHeaders);
    app.use(express.json());
    app.use(sanitizeRequest);
    app.use('/user', UserRoute);
    app.use('/post', PostRoute);
    app.use('/conversation', ConversationRoute);
    app.use('/message', MessageRoute);
    app.use('/notification', NotificationRoute);
    app.use('/upload', UploadRoute);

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

  it('attaches HTTP security response headers', async () => {
    const res = await fetch(`${baseUrl}/user`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  });

  it('blocks unauthenticated access (401) across protected endpoints', async () => {
    const endpoints = [
      ['GET', '/user'],
      ['GET', `/user/${USER_1_ID}`],
      ['GET', `/post/${USER_1_ID}/timeline`],
      ['GET', '/post/imagekit/auth'],
      ['GET', `/conversation/${USER_1_ID}`],
      ['GET', `/message/${USER_1_ID}`],
      ['GET', `/notification/${USER_1_ID}`],
      ['POST', '/upload'],
    ];

    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, { method });
      assert.equal(res.status, 401, `Expected 401 for ${method} ${path}`);
    }
  });

  it('prevents cross-user IDOR and impersonation (403)', async () => {
    const otherTimeline = await fetch(`${baseUrl}/post/${USER_2_ID}/timeline`, {
      headers: user1Header,
    });
    assert.equal(otherTimeline.status, 403);

    const otherConvs = await fetch(`${baseUrl}/conversation/${USER_2_ID}`, {
      headers: user1Header,
    });
    assert.equal(otherConvs.status, 403);

    const otherNotifs = await fetch(`${baseUrl}/notification/${USER_2_ID}`, {
      headers: user1Header,
    });
    assert.equal(otherNotifs.status, 403);

    const impersonatePost = await fetch(`${baseUrl}/post`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...user1Header },
      body: JSON.stringify({ userId: USER_2_ID, desc: 'Spoofed post' }),
    });
    assert.equal(impersonatePost.status, 403);

    const impersonateMsg = await fetch(`${baseUrl}/message`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...user1Header },
      body: JSON.stringify({
        conversationId: USER_2_ID,
        senderId: USER_2_ID,
        text: 'Spoofed message',
      }),
    });
    assert.equal(impersonateMsg.status, 403);
  });
});
