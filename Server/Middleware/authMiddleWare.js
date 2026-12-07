import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { createLogger } from '../utils/logger.js';

dotenv.config();

const secret = process.env.JWT_KEY;
const logger = createLogger('auth-middleware');

const authMiddleWare = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader?.startsWith('Bearer ') ? authHeader.split(' ')[1] : authHeader?.split(' ')[1];
        if (token) {
            const decoded = jwt.verify(token, secret);
            logger.debug('Authenticated request', { userId: decoded?.id });

            req.body._id = decoded?.id;
        }

        next();
    } catch (error) {
        logger.warn('JWT verification failed', { error });
    }
}


export default authMiddleWare;