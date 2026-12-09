import { getRedisClient } from '../config/redis.js';
import { createLogger } from './logger.js';

const logger = createLogger('cache');

const KEY_PREFIX = 'funstagram:cache:';

export const CACHE_TTL = {
  USER: 300, // 5 minutes
  ALL_USERS: 120, // 2 minutes
  POST: 300, // 5 minutes
  TIMELINE: 60, // 1 minute
};

export const cacheKeys = {
  user: (userId) => `${KEY_PREFIX}user:${userId}`,
  allUsers: () => `${KEY_PREFIX}users:all`,
  post: (postId) => `${KEY_PREFIX}post:${postId}`,
  timeline: (userId) => `${KEY_PREFIX}timeline:${userId}`,
  timelinePattern: () => `${KEY_PREFIX}timeline:*`,
};

/**
 * Retrieve and parse a JSON value from Redis cache.
 * Returns null on cache miss, Redis unavailability, or error.
 * @param {string} key
 * @returns {Promise<any | null>}
 */
export const getCache = async (key) => {
  const redis = getRedisClient();
  if (!redis) return null;

  try {
    const raw = await redis.get(key);
    if (raw === null) return null;
    return JSON.parse(raw);
  } catch (error) {
    logger.debug('Cache read failed', { key, reason: error?.message });
    return null;
  }
};

/**
 * Store a JSON-serializable value in Redis with an expiration TTL (in seconds).
 * @param {string} key
 * @param {any} value
 * @param {number} [ttlSeconds=60]
 * @returns {Promise<boolean>}
 */
export const setCache = async (key, value, ttlSeconds = 60) => {
  const redis = getRedisClient();
  if (!redis || value === undefined) return false;

  try {
    const serialized = JSON.stringify(value);
    await redis.set(key, serialized, 'EX', Math.max(1, Math.floor(ttlSeconds)));
    return true;
  } catch (error) {
    logger.debug('Cache write failed', { key, reason: error?.message });
    return false;
  }
};

/**
 * Delete one or more cache keys from Redis.
 * @param {...string} keys
 * @returns {Promise<void>}
 */
export const delCache = async (...keys) => {
  const redis = getRedisClient();
  const validKeys = keys.filter(Boolean);
  if (!redis || validKeys.length === 0) return;

  try {
    await redis.del(...validKeys);
  } catch (error) {
    logger.debug('Cache delete failed', { keys: validKeys, reason: error?.message });
  }
};

/**
 * Delete all keys matching a glob pattern using non-blocking SCAN.
 * @param {string} pattern
 * @returns {Promise<void>}
 */
export const delCachePattern = async (pattern) => {
  const redis = getRedisClient();
  if (!redis || !pattern) return;

  try {
    let cursor = '0';
    do {
      const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
      cursor = nextCursor;
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== '0');
  } catch (error) {
    logger.debug('Cache pattern delete failed', { pattern, reason: error?.message });
  }
};

/**
 * Read-through cache helper: returns cached data when available,
 * otherwise executes fetcher(), caches non-null results, and returns the result.
 * @template T
 * @param {string} key
 * @param {number} ttlSeconds
 * @param {() => Promise<T>} fetcher
 * @returns {Promise<T>}
 */
export const getOrSetCache = async (key, ttlSeconds, fetcher) => {
  const cached = await getCache(key);
  if (cached !== null) {
    return cached;
  }

  const fresh = await fetcher();
  if (fresh !== null && fresh !== undefined) {
    await setCache(key, fresh, ttlSeconds);
  }
  return fresh;
};
