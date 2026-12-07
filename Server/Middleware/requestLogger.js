import crypto from 'crypto';
import { createLogger } from '../utils/logger.js';

const httpLogger = createLogger('http');

const requestLogger = (req, res, next) => {
  const requestId = req.headers['x-request-id'] || crypto.randomBytes(6).toString('hex');
  const startTime = process.hrtime.bigint();

  res.setHeader('x-request-id', requestId);

  res.on('finish', () => {
    const durationMs = Number(((Number(process.hrtime.bigint() - startTime)) / 1e6).toFixed(1));
    const meta = {
      requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
    };

    const summary = `${req.method} ${req.originalUrl} ${res.statusCode} (${durationMs}ms)`;
    if (res.statusCode >= 500) {
      httpLogger.error(summary, meta);
    } else if (res.statusCode >= 400) {
      httpLogger.warn(summary, meta);
    } else {
      httpLogger.info(summary, meta);
    }
  });

  next();
};

export default requestLogger;
