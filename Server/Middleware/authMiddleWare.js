import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createLogger } from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const logger = createLogger('auth-middleware');

const authMiddleWare = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.split(' ')[1]
      : authHeader;

    if (!token) {
      return res.status(401).json({ message: 'Authentication token is required.' });
    }

    const secret = process.env.JWT_KEY;
    const decoded = jwt.verify(token, secret);
    if (!decoded?.id) {
      return res.status(401).json({ message: 'Invalid authentication token.' });
    }

    logger.debug('Authenticated request', { userId: decoded.id });

    req.userId = decoded.id;
    if (!req.body || typeof req.body !== 'object') {
      req.body = {};
    }
    req.body._id = decoded.id;

    return next();
  } catch (error) {
    logger.warn('JWT verification failed', { reason: error?.message });
    return res.status(401).json({ message: 'Invalid or expired authentication token.' });
  }
};

export default authMiddleWare;
