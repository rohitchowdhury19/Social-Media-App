import express from 'express';
import {
  createConversation,
  getUserConversations,
} from '../Controllers/ConversationController.js';
import { validateBody, validateParams } from '../Middleware/validate.js';

const router = express.Router();

const createConversationValidation = validateBody(
  {
    senderId: { type: 'objectId', required: true, label: 'Sender ID' },
    receiverId: { type: 'objectId', required: true, label: 'Receiver ID' },
  },
  {
    custom: (body) => {
      if (body.senderId === body.receiverId) {
        return 'Cannot create a conversation with yourself.';
      }
      return null;
    },
  }
);

const userIdParam = validateParams({ userId: 'objectId' });

router.post('/', createConversationValidation, createConversation);
router.get('/:userId', userIdParam, getUserConversations);

export default router;
