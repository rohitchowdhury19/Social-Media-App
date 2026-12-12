import express from 'express';
import {
  createMessage,
  getMessages,
  markMessagesAsRead,
  reactToMessage,
} from '../Controllers/MessageController.js';
import authMiddleWare from '../Middleware/authMiddleWare.js';
import { messageLimiter } from '../Middleware/rateLimiter.js';
import { validateBody, validateParams } from '../Middleware/validate.js';

const router = express.Router();

const CALL_TYPES = ['audio', 'video'];
const CALL_STATUSES = ['completed', 'missed', 'declined', 'cancelled', 'busy'];

const createMessageValidation = validateBody(
  {
    conversationId: { type: 'objectId', required: true, label: 'Conversation ID' },
    senderId: { type: 'objectId', required: true, label: 'Sender ID' },
    text: { type: 'string', maxLength: 5000, label: 'Message text' },
    messageType: {
      type: 'string',
      enum: ['text', 'image', 'video', 'call'],
      label: 'Message type',
    },
    mediaUrl: { type: 'mediaPath', label: 'Media URL' },
    mediaFileId: { type: 'string', maxLength: 200, label: 'Media file ID' },
    callInfo: { type: 'object', label: 'Call info' },
  },
  {
    custom: (body) => {
      const msgType = body.messageType || 'text';
      if (msgType === 'call') {
        if (!body.callInfo) {
          return 'Call info is required for call messages.';
        }
        if (
          body.callInfo.callType !== undefined &&
          !CALL_TYPES.includes(body.callInfo.callType)
        ) {
          return 'Invalid call type.';
        }
        if (
          body.callInfo.status !== undefined &&
          !CALL_STATUSES.includes(body.callInfo.status)
        ) {
          return 'Invalid call status.';
        }
        if (body.callInfo.durationSeconds !== undefined) {
          const duration = Number(body.callInfo.durationSeconds);
          if (!Number.isFinite(duration) || duration < 0 || duration > 86400) {
            return 'Call durationSeconds must be between 0 and 86400.';
          }
        }
        return null;
      }

      if ((msgType === 'image' || msgType === 'video') && !body.mediaUrl) {
        return 'Media URL is required for image or video messages.';
      }

      if (!body.text && !body.mediaUrl) {
        return 'Message text or media attachment is required.';
      }
      return null;
    },
  }
);

const conversationIdParam = validateParams({ conversationId: 'objectId' });
const messageIdParam = validateParams({ messageId: 'objectId' });

const markReadValidation = validateBody({
  userId: { type: 'objectId', required: true, label: 'User ID' },
});

const reactValidation = validateBody({
  userId: { type: 'objectId', required: true, label: 'User ID' },
  emoji: { type: 'string', required: true, minLength: 1, maxLength: 16, label: 'Emoji' },
});

router.post('/', authMiddleWare, messageLimiter, createMessageValidation, createMessage);
router.get('/:conversationId', conversationIdParam, authMiddleWare, getMessages);
router.put(
  '/:conversationId/read',
  conversationIdParam,
  authMiddleWare,
  markReadValidation,
  markMessagesAsRead
);
router.put(
  '/:messageId/react',
  messageIdParam,
  authMiddleWare,
  messageLimiter,
  reactValidation,
  reactToMessage
);

export default router;
