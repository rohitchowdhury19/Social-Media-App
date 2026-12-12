import { createLogger } from '../utils/logger.js';
import { verifyAuthToken } from '../utils/jwt.js';

const logger = createLogger('auth-middleware');

const authMiddleWare = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : authHeader?.trim();

    if (!token) {
      return res.status(401).json({ message: 'Authentication token is required.' });
    }

    const decoded = verifyAuthToken(token);
    if (!decoded?.id) {
      return res.status(401).json({ message: 'Invalid authentication token.' });
    }

    logger.debug('Authenticated request', { userId: decoded.id });

    req.userId = String(decoded.id);
    if (!req.body || typeof req.body !== 'object') {
      req.body = {};
    }
    req.body._id = String(decoded.id);

    return next();
  } catch (error) {
    logger.warn('JWT verification failed', { reason: error?.message });
    return res.status(401).json({ message: 'Invalid or expired authentication token.' });
  }
};

export default authMiddleWare;
