import express from 'express';
import mongoose from 'mongoose';
import bodyParser from 'body-parser';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import AuthRoute from './Routes/AuthRoute.js';
import UserRoute from './Routes/UserRoute.js';
import PostRoute from './Routes/PostRoute.js';
import UploadRoute from './Routes/UploadRoute.js';
import NotificationRoute from './Routes/NotificationRoute.js';
import ConversationRoute from './Routes/ConversationRoute.js';
import MessageRoute from './Routes/MessageRoute.js';
import { closeSocket, initSocket } from './Socket/socket.js';
import requestLogger from './Middleware/requestLogger.js';
import { apiLimiter } from './Middleware/rateLimiter.js';
import {
  getAllowedOrigins,
  sanitizeRequest,
  securityHeaders,
} from './Middleware/security.js';
import { closeRedis, initRedis, isRedisReady } from './config/redis.js';
import { createLogger } from './utils/logger.js';

dotenv.config();

const logger = createLogger('server');

// Routes
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
const server = createServer(app);

// Baseline HTTP security headers
app.use(securityHeaders);

// Restrictive CORS origin policy
const allowedOrigins = getAllowedOrigins();
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      const err = new Error('Origin not allowed by CORS policy.');
      err.statusCode = 403;
      return callback(err);
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })
);

// Static files with dotfile denial and nosniff headers
const staticOptions = {
  dotfiles: 'deny',
  index: false,
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  },
};
app.use(express.static('public', staticOptions));
app.use('/images', express.static('public/images', staticOptions));

// Request parsing & NoSQL/prototype sanitization
app.use(bodyParser.json({ limit: '2mb', extended: true }));
app.use(bodyParser.urlencoded({ limit: '2mb', extended: true }));
app.use(sanitizeRequest);
app.use(requestLogger);

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    redis: isRedisReady() ? 'connected' : 'fallback',
  });
});

app.use(apiLimiter);

// uses of routes
app.use('/auth', AuthRoute);
app.use('/user', UserRoute);
app.use('/post', PostRoute);
app.use('/upload', UploadRoute);
app.use('/notification', NotificationRoute);
app.use('/conversation', ConversationRoute);
app.use('/message', MessageRoute);

// Central request/upload/security error handler
app.use((err, req, res, next) => {
  if (!err) return next();

  if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return res.status(400).json({ message: 'Malformed JSON request body.' });
  }

  if (err.name === 'MulterError') {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Uploaded file exceeds the maximum allowed size.'
        : err.message || 'Invalid file upload.';
    return res.status(400).json({ message });
  }

  if (err.statusCode && err.statusCode >= 400 && err.statusCode < 500) {
    return res.status(err.statusCode).json({ message: err.message });
  }

  logger.error('Unhandled request error', { error: err });
  return res.status(500).json({ message: 'Internal server error.' });
});

const startServer = async () => {
  try {
    await mongoose.connect(process.env.MONGO_DB, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    logger.info('Connected to MongoDB');

    const redisConnected = await initRedis();
    if (!redisConnected) {
      logger.info('Starting server with in-memory fallback (Redis not connected)');
    }

    await initSocket(server);

    const port = process.env.PORT || 4000;
    server.listen(port, () => logger.info(`Server listening on port ${port}`));
  } catch (error) {
    logger.error('Failed to connect to MongoDB', { error });
  }
};

const shutdown = async (signal) => {
  logger.info(`Received ${signal}; shutting down gracefully`);
  await closeSocket();
  await closeRedis();
  await mongoose.connection.close().catch(() => {});
  server.close(() => process.exit(0));
};

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void startServer();
