import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { io as createClient } from 'socket.io-client';
import { closeSocket, initSocket } from './socket.js';
import { signAuthToken } from '../utils/jwt.js';

const waitForEvent = (socket, eventName, timeoutMs = 3000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for event "${eventName}"`));
    }, timeoutMs);

    const handler = (payload) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(eventName, handler);
  });

const connectUser = async (port, userId) => {
  const token = signAuthToken({ id: userId, email: `${userId}@example.com` });
  const client = createClient(`http://127.0.0.1:${port}`, {
    transports: ['websocket'],
    forceNew: true,
    auth: { token },
  });

  await waitForEvent(client, 'connect');
  const usersPromise = waitForEvent(client, 'getUsers');
  client.emit('addUser', userId);
  await usersPromise;
  return client;
};

describe('Socket.IO Messenger & Call Signaling', () => {
  let httpServer;
  let port;

  before(async () => {
    process.env.JWT_KEY = process.env.JWT_KEY || 'test_jwt_secret_key';
    httpServer = createServer();
    await initSocket(httpServer);
    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        port = httpServer.address().port;
        resolve();
      });
    });
  });

  after(async () => {
    await closeSocket();
    await new Promise((resolve) => httpServer.close(() => resolve()));
  });

  it('rejects unauthenticated or invalid-token socket connections', async () => {
    const unauthClient = createClient(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });

    try {
      const err = await waitForEvent(unauthClient, 'connect_error');
      assert.match(err.message, /authentication/i);
    } finally {
      unauthClient.disconnect();
    }

    const badTokenClient = createClient(`http://127.0.0.1:${port}`, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
      auth: { token: 'invalid.jwt.token' },
    });

    try {
      const err = await waitForEvent(badTokenClient, 'connect_error');
      assert.match(err.message, /invalid|expired|authentication/i);
    } finally {
      badTokenClient.disconnect();
    }
  });

  it('delivers typing indicators bound to authenticated user identity', async () => {
    const alice = await connectUser(port, 'user-alice');
    const bob = await connectUser(port, 'user-bob');

    try {
      const typingStartPromise = waitForEvent(bob, 'typing:start');
      alice.emit('typing:start', {
        conversationId: 'conv-123',
        senderId: 'spoofed-user',
        receiverId: 'user-bob',
      });
      const startPayload = await typingStartPromise;
      assert.equal(startPayload.conversationId, 'conv-123');
      assert.equal(startPayload.senderId, 'user-alice');

      const typingStopPromise = waitForEvent(bob, 'typing:stop');
      alice.emit('typing:stop', {
        conversationId: 'conv-123',
        senderId: 'user-alice',
        receiverId: 'user-bob',
      });
      const stopPayload = await typingStopPromise;
      assert.equal(stopPayload.conversationId, 'conv-123');
      assert.equal(stopPayload.senderId, 'user-alice');
    } finally {
      alice.disconnect();
      bob.disconnect();
    }
  });

  it('emits call:unavailable when target user is offline', async () => {
    const alice = await connectUser(port, 'user-alice');

    try {
      const unavailablePromise = waitForEvent(alice, 'call:unavailable');
      alice.emit('call:initiate', {
        callId: 'call-offline-1',
        targetUserId: 'user-offline',
        caller: { _id: 'user-alice', firstname: 'Alice', lastname: 'Smith' },
        callType: 'video',
        conversationId: 'conv-1',
      });

      const payload = await unavailablePromise;
      assert.equal(payload.callId, 'call-offline-1');
      assert.equal(payload.reason, 'offline');
    } finally {
      alice.disconnect();
    }
  });

  it('relays full WebRTC call lifecycle and cleans up on abrupt disconnect', async () => {
    const alice = await connectUser(port, 'user-alice');
    const bob = await connectUser(port, 'user-bob');

    try {
      const incomingPromise = waitForEvent(bob, 'call:incoming');
      alice.emit('call:initiate', {
        callId: 'call-live-1',
        targetUserId: 'user-bob',
        caller: { _id: 'user-alice', firstname: 'Alice', lastname: 'Smith' },
        callType: 'video',
        conversationId: 'conv-1',
      });

      const incoming = await incomingPromise;
      assert.equal(incoming.callId, 'call-live-1');
      assert.equal(incoming.callType, 'video');
      assert.ok(incoming.callerSocketId);

      const acceptedPromise = waitForEvent(alice, 'call:accepted');
      bob.emit('call:accept', {
        callId: 'call-live-1',
        callerSocketId: incoming.callerSocketId,
        callerId: 'user-alice',
        targetUserId: 'user-bob',
        callType: 'video',
        callee: { _id: 'user-bob', firstname: 'Bob', lastname: 'Jones' },
      });

      const accepted = await acceptedPromise;
      assert.equal(accepted.callId, 'call-live-1');
      assert.ok(accepted.calleeSocketId);

      const offerPromise = waitForEvent(bob, 'webrtc:offer');
      alice.emit('webrtc:offer', {
        callId: 'call-live-1',
        targetSocketId: accepted.calleeSocketId,
        offer: { type: 'offer', sdp: 'mock-offer-sdp' },
      });
      const offerPayload = await offerPromise;
      assert.equal(offerPayload.offer.sdp, 'mock-offer-sdp');

      const answerPromise = waitForEvent(alice, 'webrtc:answer');
      bob.emit('webrtc:answer', {
        callId: 'call-live-1',
        targetSocketId: offerPayload.senderSocketId,
        answer: { type: 'answer', sdp: 'mock-answer-sdp' },
      });
      const answerPayload = await answerPromise;
      assert.equal(answerPayload.answer.sdp, 'mock-answer-sdp');

      const icePromise = waitForEvent(bob, 'webrtc:ice-candidate');
      alice.emit('webrtc:ice-candidate', {
        callId: 'call-live-1',
        targetSocketId: accepted.calleeSocketId,
        candidate: { candidate: 'mock-ice' },
      });
      const icePayload = await icePromise;
      assert.equal(icePayload.candidate.candidate, 'mock-ice');

      const mediaStatePromise = waitForEvent(bob, 'call:media-state');
      alice.emit('call:media-state', {
        callId: 'call-live-1',
        targetSocketId: accepted.calleeSocketId,
        audioMuted: true,
        videoOff: false,
        screenSharing: false,
      });
      const mediaPayload = await mediaStatePromise;
      assert.equal(mediaPayload.audioMuted, true);

      const endedPromise = waitForEvent(bob, 'call:ended');
      alice.disconnect();
      const endedPayload = await endedPromise;
      assert.equal(endedPayload.callId, 'call-live-1');
      assert.equal(endedPayload.reason, 'disconnect');
    } finally {
      alice.disconnect();
      bob.disconnect();
    }
  });

  it('safely ignores malformed or null signaling payloads without crashing', async () => {
    const alice = await connectUser(port, 'user-alice');

    try {
      alice.emit('typing:start', null);
      alice.emit('typing:stop', 'bad-payload');
      alice.emit('call:initiate', null);
      alice.emit('call:accept', { callId: '' });
      alice.emit('call:reject');
      alice.emit('call:cancel', 123);
      alice.emit('call:end', undefined);
      alice.emit('webrtc:offer', { callId: 'c1', offer: 'not-an-object' });
      alice.emit('webrtc:answer', null);
      alice.emit('webrtc:ice-candidate', []);
      alice.emit('call:media-state', null);

      await new Promise((resolve) => setTimeout(resolve, 60));
      assert.equal(alice.connected, true);
    } finally {
      alice.disconnect();
    }
  });
});
