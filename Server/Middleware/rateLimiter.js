import { getRedisClient } from '../config/redis.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('rate-limit');

const RL_PREFIX = 'funstagram:rl:';

const RATE_LIMIT_LUA = `
local current = redis.call('INCR', KEYS[1])
if current == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local pttl = redis.call('PTTL', KEYS[1])
if pttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  pttl = tonumber(ARGV[1])
end
return { current, pttl }
`;

const getClientIp = (req) => {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
};

/**
 * Create a fixed-window rate limiter backed by Redis with an automatic in-memory fallback.
 *
 * @param {object} options
 * @param {number} options.windowMs - Window duration in milliseconds
 * @param {number} options.max - Maximum requests allowed per window
 * @param {string} options.keyPrefix - Logical limiter bucket name
 * @param {string} [options.message] - Error message returned on 429
 * @param {(req: import('express').Request) => string} [options.keyGenerator]
 * @returns {import('express').RequestHandler}
 */
export const createRateLimiter = ({
  windowMs = 60 * 1000,
  max = 100,
  keyPrefix = 'api',
  message = 'Too many requests. Please try again later.',
  keyGenerator = getClientIp,
} = {}) => {
  const memoryStore = new Map();

  const consumeInMemory = (key) => {
    const now = Date.now();
    if (memoryStore.size > 1000) {
      for (const [entryKey, entry] of memoryStore.entries()) {
        if (entry.resetAt <= now) {
          memoryStore.delete(entryKey);
        }
      }
    }

    const existing = memoryStore.get(key);
    if (!existing || existing.resetAt <= now) {
      const resetAt = now + windowMs;
      memoryStore.set(key, { count: 1, resetAt });
      return { count: 1, pttl: windowMs };
    }

    existing.count += 1;
    return { count: existing.count, pttl: Math.max(0, existing.resetAt - now) };
  };

  const consumeFromRedis = async (redis, key) => {
    const result = await redis.eval(RATE_LIMIT_LUA, 1, key, String(windowMs));
    const count = Number(result?.[0] ?? 1);
    const pttl = Math.max(0, Number(result?.[1] ?? windowMs));
    return { count, pttl };
  };

  return async (req, res, next) => {
    const identifier = String(keyGenerator(req) || 'unknown');
    const key = `${RL_PREFIX}${keyPrefix}:${identifier}`;

    let count;
    let pttl;

    const redis = getRedisClient();
    if (redis) {
      try {
        ({ count, pttl } = await consumeFromRedis(redis, key));
      } catch (error) {
        logger.debug('Redis rate limit failed, using memory fallback', {
          keyPrefix,
          reason: error?.message,
        });
        ({ count, pttl } = consumeInMemory(key));
      }
    } else {
      ({ count, pttl } = consumeInMemory(key));
    }

    const remaining = Math.max(0, max - count);
    const resetEpochSeconds = Math.ceil((Date.now() + pttl) / 1000);

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(resetEpochSeconds));

    if (count > max) {
      const retryAfter = Math.max(1, Math.ceil(pttl / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      logger.warn('Rate limit exceeded', {
        keyPrefix,
        identifier,
        count,
        max,
        path: req.originalUrl,
      });
      return res.status(429).json({
        message,
        retryAfter,
      });
    }

    return next();
  };
};

export const apiLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 200,
  keyPrefix: 'api',
  message: 'Too many requests from this IP. Please slow down and try again shortly.',
});

export const otpSendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10,
  keyPrefix: 'otp-send',
  message: 'Too many OTP requests. Please wait before requesting another verification code.',
});

export const authAttemptLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20,
  keyPrefix: 'auth-attempt',
  message: 'Too many authentication attempts. Please try again later.',
});

export const uploadLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 40,
  keyPrefix: 'upload',
  keyGenerator: (req) => req.userId || getClientIp(req),
  message: 'Too many file uploads. Please wait before uploading again.',
});

export const messageLimiter = createRateLimiter({
  windowMs: 60 * 1000, // 1 minute
  max: 120,
  keyPrefix: 'message',
  keyGenerator: (req) => req.userId || getClientIp(req),
  message: 'You are sending messages too quickly. Please slow down.',
});
