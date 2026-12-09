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

const userRoom = (userId) => `user:${userId}`;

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

export const initSocket = async (server) => {
  const clientUrl = (process.env.CLIENT_URL || 'http://localhost:3000').replace(/\/+$/, '');
  const allowedOrigins = Array.from(
    new Set([clientUrl, 'http://localhost', 'http://localhost:3000'])
  );

  io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'PUT'],
    },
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
    logger.debug('Socket connected', { socketId: socket.id });

    socket.on('addUser', async (userId) => {
      const normalizedUserId = userId ? String(userId) : '';
      if (!normalizedUserId) return;

      const previousUserId = onlineSockets.get(socket.id);
      if (previousUserId && previousUserId !== normalizedUserId) {
        socket.leave(userRoom(previousUserId));
      }

      onlineSockets.set(socket.id, normalizedUserId);
      socket.join(userRoom(normalizedUserId));

      const redis = getRedisClient();
      if (redis) {
        try {
          await redis.hset(PRESENCE_KEY, socket.id, normalizedUserId);
          await redis.expire(PRESENCE_KEY, PRESENCE_TTL_SECONDS);
        } catch (error) {
          logger.debug('Failed to store socket presence in Redis', { reason: error?.message });
        }
      }

      const onlineUsers = await getOnlineUserIds();
      logger.debug('User online', {
        userId: normalizedUserId,
        onlineCount: onlineUsers.length,
      });
      io.emit('getUsers', onlineUsers);
    });

    socket.on('disconnect', async () => {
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
  adapterAttached = false;

  if (io) {
    await new Promise((resolve) => {
      io.close(() => resolve());
    });
    io = null;
  }
};
