import crypto from 'crypto';
import { Server } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import {
  createRedisDuplicate,
  getRedisClient,
  isRedisReady,
  onRedisReady,
} from '../config/redis.js';
import { createLogger } from '../utils/logger.js';
import { getAllowedOrigins } from '../Middleware/security.js';
import { verifyAuthToken } from '../utils/jwt.js';

const logger = createLogger('socket');

const INSTANCE_ID = crypto.randomUUID();
const PRESENCE_KEY = `funstagram:socket:presence:${INSTANCE_ID}`;
const PRESENCE_PATTERN = 'funstagram:socket:presence:*';
const PRESENCE_TTL_SECONDS = 90;
const HEARTBEAT_INTERVAL_MS = 30000;

let io = null;
let adapterAttached = false;
let adapterAttaching = false;
let heartbeatTimer = null;
let unsubscribeRedisReady = null;

// Tracks local socket.id -> userId for fast disconnect cleanup and fallback mode
const onlineSockets = new Map();

// Tracks local socket.id -> active/pending call session for disconnect cleanup
const socketCalls = new Map();

const userRoom = (userId) => `user:${userId}`;

const isPlainObject = (value) =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const asNonEmptyString = (value, maxLength = 200) => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return trimmed.length > 0 && trimmed.length <= maxLength ? trimmed : '';
};

const syncLocalPresenceToRedis = async (redis) => {
  if (!redis || onlineSockets.size === 0) return;
  try {
    const entries = {};
    for (const [socketId, userId] of onlineSockets.entries()) {
      entries[socketId] = userId;
    }
    await redis.hset(PRESENCE_KEY, entries);
    await redis.expire(PRESENCE_KEY, PRESENCE_TTL_SECONDS);
  } catch (error) {
    logger.debug('Failed to sync local socket presence to Redis', { reason: error?.message });
  }
};

const refreshPresenceTtl = async () => {
  const redis = getRedisClient();
  if (!redis || onlineSockets.size === 0) return;
  try {
    await redis.expire(PRESENCE_KEY, PRESENCE_TTL_SECONDS);
  } catch (error) {
    logger.debug('Failed to refresh socket presence TTL', { reason: error?.message });
  }
};

const attachRedisAdapter = async () => {
  if (!io || adapterAttached || adapterAttaching || !isRedisReady()) {
    return;
  }

  adapterAttaching = true;
  try {
    const [pubClient, subClient] = await Promise.all([
      createRedisDuplicate('socket-pub'),
      createRedisDuplicate('socket-sub'),
    ]);

    if (!pubClient || !subClient) {
      await Promise.allSettled([
        pubClient ? pubClient.quit().catch(() => pubClient.disconnect()) : Promise.resolve(),
        subClient ? subClient.quit().catch(() => subClient.disconnect()) : Promise.resolve(),
      ]);
      return;
    }

    io.adapter(createAdapter(pubClient, subClient));
    adapterAttached = true;
    logger.info('Socket.IO Redis adapter attached', { instanceId: INSTANCE_ID });

    const redis = getRedisClient();
    await syncLocalPresenceToRedis(redis);
  } catch (error) {
    logger.warn('Failed to attach Socket.IO Redis adapter; using local adapter', {
      reason: error?.message,
    });
  } finally {
    adapterAttaching = false;
  }
};

const getOnlineUserIds = async () => {
  const redis = getRedisClient();
  if (!redis) {
    return Array.from(new Set(onlineSockets.values()));
  }

  try {
    const userSet = new Set(onlineSockets.values());
    let cursor = '0';

    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', PRESENCE_PATTERN, 'COUNT', 50);
      cursor = nextCursor;

      if (keys.length > 0) {
        const valuesList = await Promise.all(keys.map((key) => redis.hvals(key)));
        for (const values of valuesList) {
          for (const userId of values) {
            if (userId) {
              userSet.add(userId);
            }
          }
        }
      }
    } while (cursor !== '0');

    return Array.from(userSet);
  } catch (error) {
    logger.debug('Failed to read online users from Redis; using local map', {
      reason: error?.message,
    });
    return Array.from(new Set(onlineSockets.values()));
  }
};

const isUserOnline = async (userId) => {
  const target = userId ? String(userId) : '';
  if (!target) return false;
  for (const uid of onlineSockets.values()) {
    if (uid === target) return true;
  }
  const onlineUsers = await getOnlineUserIds();
  return onlineUsers.includes(target);
};

export const initSocket = async (server) => {
  const allowedOrigins = getAllowedOrigins();

  io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'PUT'],
      credentials: true,
    },
  });

  // Authenticate every Socket.IO handshake using JWT
  io.use((socket, next) => {
    try {
      const authHeader = socket.handshake.headers?.authorization;
      const rawToken =
        socket.handshake.auth?.token ||
        (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : authHeader?.trim());

      if (!rawToken) {
        return next(new Error('Authentication token is required.'));
      }

      const decoded = verifyAuthToken(rawToken);
      if (!decoded?.id) {
        return next(new Error('Invalid authentication token.'));
      }

      socket.data.userId = String(decoded.id);
      return next();
    } catch (error) {
      logger.warn('Socket authentication failed', {
        socketId: socket.id,
        reason: error?.message,
      });
      return next(new Error('Invalid or expired authentication token.'));
    }
  });

  await attachRedisAdapter();

  if (!unsubscribeRedisReady) {
    unsubscribeRedisReady = onRedisReady(() => attachRedisAdapter());
  }

  if (!heartbeatTimer) {
    heartbeatTimer = setInterval(() => {
      void refreshPresenceTtl();
    }, HEARTBEAT_INTERVAL_MS);
    if (typeof heartbeatTimer.unref === 'function') {
      heartbeatTimer.unref();
    }
  }

  io.on('connection', (socket) => {
    const authUserId = socket.data?.userId;
    logger.debug('Socket connected', { socketId: socket.id, userId: authUserId });

    const registerSocketUser = async () => {
      if (!authUserId) return;

      const previousUserId = onlineSockets.get(socket.id);
      if (previousUserId && previousUserId !== authUserId) {
        socket.leave(userRoom(previousUserId));
      }

      onlineSockets.set(socket.id, authUserId);
      socket.join(userRoom(authUserId));

      const redis = getRedisClient();
      if (redis) {
        try {
          await redis.hset(PRESENCE_KEY, socket.id, authUserId);
          await redis.expire(PRESENCE_KEY, PRESENCE_TTL_SECONDS);
        } catch (error) {
          logger.debug('Failed to store socket presence in Redis', { reason: error?.message });
        }
      }

      const onlineUsers = await getOnlineUserIds();
      logger.debug('User online', {
        userId: authUserId,
        onlineCount: onlineUsers.length,
      });
      io.emit('getUsers', onlineUsers);
    };

    void registerSocketUser();

    socket.on('addUser', async () => {
      await registerSocketUser();
    });

    // Typing indicators (senderId bound to verified socket user)
    socket.on('typing:start', (payload) => {
      if (!isPlainObject(payload) || !authUserId) return;
      const conversationId = asNonEmptyString(payload.conversationId, 128);
      const receiverId = asNonEmptyString(payload.receiverId, 128);
      if (!conversationId || !receiverId || authUserId === receiverId) return;
      emitToUser(receiverId, 'typing:start', { conversationId, senderId: authUserId });
    });

    socket.on('typing:stop', (payload) => {
      if (!isPlainObject(payload) || !authUserId) return;
      const conversationId = asNonEmptyString(payload.conversationId, 128);
      const receiverId = asNonEmptyString(payload.receiverId, 128);
      if (!conversationId || !receiverId || authUserId === receiverId) return;
      emitToUser(receiverId, 'typing:stop', { conversationId, senderId: authUserId });
    });

    // Audio & Video Call Signaling
    socket.on('call:initiate', async (payload) => {
      if (!isPlainObject(payload) || !authUserId) return;
      const callId = asNonEmptyString(payload.callId, 160);
      const targetId = asNonEmptyString(payload.targetUserId, 128);
      if (!callId || !targetId || authUserId === targetId) return;

      const callType = payload.callType === 'video' ? 'video' : 'audio';
      const conversationId = asNonEmptyString(payload.conversationId, 128) || null;
      const caller = isPlainObject(payload.caller)
        ? { ...payload.caller, _id: authUserId }
        : { _id: authUserId };

      const online = await isUserOnline(targetId);
      if (!online) {
        socket.emit('call:unavailable', {
          callId,
          targetUserId: targetId,
          reason: 'offline',
        });
        return;
      }

      socketCalls.set(socket.id, {
        callId,
        role: 'caller',
        peerUserId: targetId,
        peerSocketId: null,
        conversationId,
        callType,
      });

      emitToUser(targetId, 'call:incoming', {
        callId,
        caller,
        callerSocketId: socket.id,
        targetUserId: targetId,
        callType,
        conversationId,
      });
    });

    socket.on('call:accept', (payload) => {
      if (!isPlainObject(payload) || !authUserId) return;
      const callId = asNonEmptyString(payload.callId, 160);
      const callerSocketId = asNonEmptyString(payload.callerSocketId, 128);
      if (!callId || !callerSocketId) return;

      const callerId = asNonEmptyString(payload.callerId, 128);
      const callType = payload.callType === 'video' ? 'video' : 'audio';
      const callee = isPlainObject(payload.callee)
        ? { ...payload.callee, _id: authUserId }
        : { _id: authUserId };

      socketCalls.set(socket.id, {
        callId,
        role: 'callee',
        peerUserId: callerId,
        peerSocketId: callerSocketId,
        callType,
      });

      const callerEntry = socketCalls.get(callerSocketId);
      if (callerEntry && callerEntry.callId === callId) {
        callerEntry.peerSocketId = socket.id;
      }

      io.to(callerSocketId).emit('call:accepted', {
        callId,
        calleeSocketId: socket.id,
        callee,
      });

      socket.to(userRoom(authUserId)).emit('call:handled-elsewhere', { callId });
    });

    socket.on('call:reject', (payload) => {
      if (!isPlainObject(payload) || !authUserId) return;
      const callId = asNonEmptyString(payload.callId, 160);
      const callerSocketId = asNonEmptyString(payload.callerSocketId, 128);
      if (!callId || !callerSocketId) return;

      const reason = payload.reason === 'busy' ? 'busy' : 'declined';

      const callerEntry = socketCalls.get(callerSocketId);
      if (callerEntry && callerEntry.callId === callId) {
        socketCalls.delete(callerSocketId);
      }

      io.to(callerSocketId).emit('call:rejected', {
        callId,
        reason,
      });

      if (reason !== 'busy') {
        socket.to(userRoom(authUserId)).emit('call:handled-elsewhere', { callId });
      }
    });

    socket.on('call:cancel', (payload) => {
      if (!isPlainObject(payload)) return;
      const callId = asNonEmptyString(payload.callId, 160);
      const targetUserId = asNonEmptyString(payload.targetUserId, 128);
      if (!callId || !targetUserId) return;

      const reason = asNonEmptyString(payload.reason, 40) || 'cancelled';
      socketCalls.delete(socket.id);
      emitToUser(targetUserId, 'call:cancelled', {
        callId,
        reason,
      });
    });

    socket.on('call:end', (payload) => {
      if (!isPlainObject(payload)) return;
      const callId = asNonEmptyString(payload.callId, 160);
      if (!callId) return;

      const peerSocketId = asNonEmptyString(payload.peerSocketId, 128);
      const peerUserId = asNonEmptyString(payload.peerUserId, 128);

      socketCalls.delete(socket.id);

      if (peerSocketId) {
        const peerEntry = socketCalls.get(peerSocketId);
        if (peerEntry && peerEntry.callId === callId) {
          socketCalls.delete(peerSocketId);
        }
        io.to(peerSocketId).emit('call:ended', { callId, reason: 'ended' });
      } else if (peerUserId) {
        emitToUser(peerUserId, 'call:ended', { callId, reason: 'ended' });
      }
    });

    // WebRTC SDP & ICE Relay
    socket.on('webrtc:offer', (payload) => {
      if (!isPlainObject(payload)) return;
      const callId = asNonEmptyString(payload.callId, 160);
      if (!callId || !isPlainObject(payload.offer)) return;

      const targetSocketId = asNonEmptyString(payload.targetSocketId, 128);
      const targetUserId = asNonEmptyString(payload.targetUserId, 128);
      const relayPayload = { callId, senderSocketId: socket.id, offer: payload.offer };

      if (targetSocketId) {
        io.to(targetSocketId).emit('webrtc:offer', relayPayload);
      } else if (targetUserId) {
        emitToUser(targetUserId, 'webrtc:offer', relayPayload);
      }
    });

    socket.on('webrtc:answer', (payload) => {
      if (!isPlainObject(payload)) return;
      const callId = asNonEmptyString(payload.callId, 160);
      const targetSocketId = asNonEmptyString(payload.targetSocketId, 128);
      if (!callId || !targetSocketId || !isPlainObject(payload.answer)) return;

      io.to(targetSocketId).emit('webrtc:answer', {
        callId,
        senderSocketId: socket.id,
        answer: payload.answer,
      });
    });

    socket.on('webrtc:ice-candidate', (payload) => {
      if (!isPlainObject(payload)) return;
      const callId = asNonEmptyString(payload.callId, 160);
      const targetSocketId = asNonEmptyString(payload.targetSocketId, 128);
      if (!callId || !targetSocketId || !isPlainObject(payload.candidate)) return;

      io.to(targetSocketId).emit('webrtc:ice-candidate', {
        callId,
        senderSocketId: socket.id,
        candidate: payload.candidate,
      });
    });

    socket.on('call:media-state', (payload) => {
      if (!isPlainObject(payload)) return;
      const callId = asNonEmptyString(payload.callId, 160);
      const targetSocketId = asNonEmptyString(payload.targetSocketId, 128);
      if (!callId || !targetSocketId) return;

      io.to(targetSocketId).emit('call:media-state', {
        callId,
        audioMuted: Boolean(payload.audioMuted),
        videoOff: Boolean(payload.videoOff),
        screenSharing: Boolean(payload.screenSharing),
      });
    });

    socket.on('disconnect', async () => {
      const activeCall = socketCalls.get(socket.id);
      if (activeCall) {
        socketCalls.delete(socket.id);
        if (activeCall.peerSocketId) {
          const peerEntry = socketCalls.get(activeCall.peerSocketId);
          if (peerEntry && peerEntry.callId === activeCall.callId) {
            socketCalls.delete(activeCall.peerSocketId);
          }
          io.to(activeCall.peerSocketId).emit('call:ended', {
            callId: activeCall.callId,
            reason: 'disconnect',
          });
        } else if (activeCall.role === 'caller' && activeCall.peerUserId) {
          emitToUser(activeCall.peerUserId, 'call:cancelled', {
            callId: activeCall.callId,
            reason: 'disconnect',
          });
        }
      }

      const disconnectedUserId = onlineSockets.get(socket.id);
      onlineSockets.delete(socket.id);

      const redis = getRedisClient();
      if (redis) {
        try {
          await redis.hdel(PRESENCE_KEY, socket.id);
        } catch (error) {
          logger.debug('Failed to remove socket presence from Redis', { reason: error?.message });
        }
      }

      const onlineUsers = await getOnlineUserIds();
      if (disconnectedUserId) {
        logger.debug('User offline', {
          userId: disconnectedUserId,
          onlineCount: onlineUsers.length,
        });
      }
      io.emit('getUsers', onlineUsers);
    });
  });

  return io;
};

export const emitToUser = (userId, eventName, payload) => {
  const targetUserId = userId?.toString();
  if (io && targetUserId) {
    io.to(userRoom(targetUserId)).emit(eventName, payload);
  }
};

export const closeSocket = async () => {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }

  if (unsubscribeRedisReady) {
    unsubscribeRedisReady();
    unsubscribeRedisReady = null;
  }

  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.del(PRESENCE_KEY);
    } catch (error) {
      logger.debug('Failed to clean up socket presence key on shutdown', {
        reason: error?.message,
      });
    }
  }

  onlineSockets.clear();
  socketCalls.clear();
  adapterAttached = false;

  if (io) {
    await new Promise((resolve) => {
      io.close(() => resolve());
    });
    io = null;
  }
};
