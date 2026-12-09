import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createLogger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const logger = createLogger('redis');

const DEFAULT_REDIS_URL = 'redis://127.0.0.1:6379';
const readyListeners = new Set();
const trackedClients = new Set();

let primaryClient = null;
let initPromise = null;
let hasLoggedUnavailable = false;

const isRedisDisabled = () => String(process.env.REDIS_ENABLED || '').trim().toLowerCase() === 'false';

const getRedisUrl = () => (process.env.REDIS_URL || DEFAULT_REDIS_URL).trim();

const buildOptions = () => ({
  lazyConnect: true,
  enableOfflineQueue: false,
  maxRetriesPerRequest: 1,
  connectTimeout: 3000,
  retryStrategy: (times) => Math.min(times * 2000, 30000),
});

const attachClientEvents = (client, label) => {
  client.on('ready', () => {
    hasLoggedUnavailable = false;
    logger.info(`Redis client ready (${label})`);
    if (label === 'primary') {
      for (const listener of readyListeners) {
        Promise.resolve(listener(client)).catch((err) => {
          logger.warn('Redis ready listener failed', { error: err });
        });
      }
    }
  });

  client.on('error', (error) => {
    if (!hasLoggedUnavailable) {
      hasLoggedUnavailable = true;
      logger.warn('Redis unavailable, falling back to local memory', {
        label,
        reason: error?.message || error?.code || 'connection error',
      });
    } else {
      logger.debug('Redis connection error', {
        label,
        reason: error?.message || error?.code,
      });
    }
  });

  client.on('end', () => {
    logger.debug(`Redis connection closed (${label})`);
  });
};

/**
 * Initialize and connect the shared Redis client.
 * Never throws when Redis is unreachable so the server can run in fallback mode.
 * @returns {Promise<boolean>} True if Redis connected and is ready.
 */
export const initRedis = async () => {
  if (isRedisDisabled()) {
    logger.info('Redis is disabled via REDIS_ENABLED=false; using in-memory fallbacks');
    return false;
  }

  if (primaryClient && primaryClient.status === 'ready') {
    return true;
  }

  if (initPromise) {
    return initPromise;
  }

  initPromise = (async () => {
    try {
      if (!primaryClient) {
        primaryClient = new Redis(getRedisUrl(), buildOptions());
        trackedClients.add(primaryClient);
        attachClientEvents(primaryClient, 'primary');
      }

      if (primaryClient.status === 'wait') {
        await primaryClient.connect();
      }

      return primaryClient.status === 'ready';
    } catch (error) {
      if (!hasLoggedUnavailable) {
        hasLoggedUnavailable = true;
        logger.warn('Redis initial connection failed; running with in-memory fallback', {
          reason: error?.message || error?.code || 'connection failed',
        });
      }
      return false;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
};

/**
 * Return the active Redis client only when it is ready for commands.
 * @returns {import('ioredis').default | null}
 */
export const getRedisClient = () => {
  if (!primaryClient || primaryClient.status !== 'ready') {
    return null;
  }
  return primaryClient;
};

/**
 * Check whether the primary Redis connection is currently ready.
 * @returns {boolean}
 */
export const isRedisReady = () => Boolean(primaryClient && primaryClient.status === 'ready');

/**
 * Create a dedicated Redis client (e.g., for Socket.IO pub/sub) with safe error handling.
 * @param {string} [label='duplicate']
 * @returns {Promise<import('ioredis').default | null>}
 */
export const createRedisDuplicate = async (label = 'duplicate') => {
  if (isRedisDisabled() || !primaryClient) {
    return null;
  }

  const duplicate = primaryClient.duplicate(buildOptions());
  trackedClients.add(duplicate);
  attachClientEvents(duplicate, label);

  try {
    await duplicate.connect();
    return duplicate;
  } catch (error) {
    logger.warn(`Failed to connect duplicate Redis client (${label})`, {
      reason: error?.message || error?.code,
    });
    trackedClients.delete(duplicate);
    duplicate.disconnect();
    return null;
  }
};

/**
 * Register a callback invoked whenever the primary Redis client becomes ready.
 * @param {(client: import('ioredis').default) => void | Promise<void>} listener
 * @returns {() => void} Unsubscribe function
 */
export const onRedisReady = (listener) => {
  readyListeners.add(listener);
  return () => readyListeners.delete(listener);
};

/**
 * Gracefully close all tracked Redis connections.
 * @returns {Promise<void>}
 */
export const closeRedis = async () => {
  const clients = Array.from(trackedClients);
  trackedClients.clear();
  primaryClient = null;

  await Promise.allSettled(
    clients.map(async (client) => {
      try {
        if (client.status === 'ready' || client.status === 'connect') {
          await client.quit();
        } else {
          client.disconnect();
        }
      } catch {
        client.disconnect();
      }
    })
  );
};
