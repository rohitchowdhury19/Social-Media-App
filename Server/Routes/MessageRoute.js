import express from 'express';
import {
  createMessage,
  getMessages,
  markMessagesAsRead,
  reactToMessage,
} from '../Controllers/MessageController.js';

const router = express.Router();

router.post('/', createMessage);
router.get('/:conversationId', getMessages);
router.put('/:conversationId/read', markMessagesAsRead);
router.put('/:messageId/react', reactToMessage);

export default router;
